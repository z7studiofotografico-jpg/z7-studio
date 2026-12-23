<?php
// Z7 Studio · aviso de pagamento das fotos a mais (InfinitePay) e a volta do cliente para a página das fotos.
// Igual ao pago.php: nada é aceito sem conferir direto com a InfinitePay (payment_check). Pago: as fotos do pedido
// ficam liberadas na hora e entram no registro da entrega (valor, forma e data). Foto impressa: loja-comum.php.
require_once __DIR__ . '/pagamento-comum.php';
require_once __DIR__ . '/entrega-comum.php';
require_once __DIR__ . '/loja-comum.php';
$j = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($j)) $j = [];
$pega = function ($k, $alt = null) use ($j) {
  $v = $j[$k] ?? ($_POST[$k] ?? ($_GET[$k] ?? ''));
  if ($v === '' && $alt) $v = $j[$alt] ?? ($_POST[$alt] ?? ($_GET[$alt] ?? ''));
  return preg_replace('/[^A-Za-z0-9._-]/', '', (string) $v);
};
$nsu = $pega('order_nsu');
$transacao = $pega('transaction_nsu');
$slug = $pega('slug', 'invoice_slug');
$c = strtolower($pega('c'));
if (preg_match('/^([a-z0-9]{12})-[fi]/', $nsu, $m)) $c = $m[1];
$e = ze_codigo_ok($c) ? ze_ler($c) : null;
if ((!$e && !($c && zl_todos($c))) || !$transacao) z7_resposta(400, ['erro' => 'Dados incompletos.']);

[$st, $r] = z7_json_post(Z7_API_INFINITE . '/payment_check', [
  'handle' => Z7_INFINITE_TAG,
  'order_nsu' => $nsu,
  'transaction_nsu' => $transacao,
  'slug' => $slug,
]);
if ($st !== 200 || empty($r['success']) || empty($r['paid'])) z7_resposta(200, ['pago' => false]);
$pago = (int) ($r['paid_amount'] ?? ($r['amount'] ?? 0));
$forma = ($r['capture_method'] ?? '') === 'pix' ? 'pix' : 'cartao';

// é pedido da loja de fotos impressas? Entra na fila do app e não mexe nas fotos para baixar
$digital = array_filter($e['pedidos'] ?? [], fn($p) => ($p['nsu'] ?? '') === $nsu || ($p['transacao'] ?? '') === $transacao);
$loja = $digital ? null : zl_do_pagamento($c, $nsu, $transacao, (int) ($r['amount'] ?? $pago));
if ($loja) {
  zl_pagar($loja['nsu'], $transacao, $pago, $forma);
  z7_resposta(200, ['pago' => true, 'impressao' => true]);
}
if (!$e) z7_resposta(200, ['pago' => false]);

ze_mudar($c, function ($x) use ($nsu, $transacao, $pago, $forma) {
  foreach ($x['pedidos'] ?? [] as $p) if (($p['transacao'] ?? '') === $transacao) return $x; // já registrado
  // o pedido pelo número; se a InfinitePay trocou o número pelo dela, o pedido em aberto mais novo com o mesmo valor
  $achou = null;
  foreach ($x['pedidos'] ?? [] as $i => $p) if (($p['nsu'] ?? '') === $nsu && empty($p['pagoEm'])) $achou = $i;
  if ($achou === null)
    foreach ($x['pedidos'] ?? [] as $i => $p) if (empty($p['pagoEm']) && (int) $p['valor'] <= $pago) $achou = $i;
  if ($achou === null) return $x;
  $x['pedidos'][$achou]['pagoEm'] = date('c');
  $x['pedidos'][$achou]['transacao'] = $transacao;
  $x['pedidos'][$achou]['forma'] = $forma;
  $x['pedidos'][$achou]['valorPago'] = $pago;
  $x['compradas'] = array_values(array_unique(array_merge($x['compradas'] ?? [], $x['pedidos'][$achou]['ids'])));
  // comprou mais depois de já ter baixado: o prazo volta a contar para ele baixar as novas
  $algum = array_filter($x['pessoas'] ?? [], 'ze_pronto');
  if (!empty($x['baixouTudoEm']) || !empty($x['recebidoEm']) || $algum) {
    ze_reabrir($x);
    $x['expira'] = max($x['expira'], ze_mais_dias($x['depois'] ?? 3));
  }
  return $x;
});
z7_resposta(200, ['pago' => true]);
