<?php
// Z7 Studio · aviso de pagamento das fotos a mais (InfinitePay) e a volta do cliente para a página das fotos.
// Igual ao pago.php: nada é aceito sem conferir direto com a InfinitePay (payment_check). Pago: as fotos do pedido
// ficam liberadas na hora e entram no registro da entrega (valor, forma e data). Foto impressa: loja-comum.php.
// (27/12/2026) Cada pagamento vale para um pedido só, e só quando cobre o valor dele. O que não bater vai para a lista
// do app com "conferir", e os donos são avisados.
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
$recebido = z7_recebido($r);
$forma = ($r['capture_method'] ?? '') === 'pix' ? 'pix' : 'cartao';

// de qual pedido é? O que já ficou com este pagamento; o do nosso número; ou o do "p" do endereço (quando a InfinitePay
// troca o número pelo dela). Sem nenhum deles (link de antes de 27/12/2026), o pedido em aberto do mesmo valor
$alvo = strpos($nsu, "$c-") === 0 ? $nsu : $pega('p');
$achar = function ($certo) use ($c, $e) {
  foreach ($e['pedidos'] ?? [] as $p) if ($certo($p)) return ['digital', $p];
  foreach (zl_todos($c) as $p) if ($certo($p)) return ['impressao', $p];
  return null;
};
$achou = $achar(fn($p) => ($p['transacao'] ?? '') === $transacao)
  ?: $achar(fn($p) => $alvo !== '' && $p['nsu'] === $alvo)
  ?: ($alvo === '' ? $achar(fn($p) => empty($p['pagoEm']) && (int) $p['valor'] === $recebido) : null);
[$tipo, $pedido] = $achou ?: ['', null];
$repetido = $pedido && !empty($pedido['pagoEm']) && ($pedido['transacao'] ?? '') !== $transacao; // o pedido já foi pago antes
if (!$pedido || $repetido || $recebido < (int) $pedido['valor']) {
  if (z7_usar_transacao($transacao, 'conferir:' . $c))
    z7_pagamento_guardar($transacao, ['codigo' => $c, 'order_nsu' => $nsu, 'tipo' => 'fotos', 'conferir' => !$pedido ? 'sem-pedido' : ($repetido ? 'repetido' : 'valor'), 'valor' => $pago, 'forma' => $forma, 'quem' => (string) ($e['cliente'] ?? ($pedido['cliente'] ?? ''))]);
  z7_resposta(200, ['pago' => false]);
}
if (!z7_usar_transacao($transacao, 'fotos:' . $pedido['nsu'])) z7_resposta(200, ['pago' => false]);

// é pedido da loja de fotos impressas? Entra na fila do app e não mexe nas fotos para baixar
if ($tipo === 'impressao') {
  zl_pagar($pedido['nsu'], $transacao, $pago, $forma);
  z7_resposta(200, ['pago' => true, 'impressao' => true]);
}
if (!$e) z7_resposta(200, ['pago' => false]);

ze_mudar($c, function ($x) use ($pedido, $transacao, $pago, $forma) {
  foreach ($x['pedidos'] ?? [] as $i => $p) {
    if (($p['nsu'] ?? '') !== $pedido['nsu'] || !empty($p['pagoEm'])) continue; // outro pedido, ou já registrado
    $x['pedidos'][$i] = array_merge($p, ['pagoEm' => date('c'), 'transacao' => $transacao, 'forma' => $forma, 'valorPago' => $pago]);
    $x['compradas'] = array_values(array_unique(array_merge($x['compradas'] ?? [], $p['ids'])));
    // comprou mais depois de já ter baixado: o prazo volta a contar para ele baixar as novas
    $algum = array_filter($x['pessoas'] ?? [], 'ze_pronto');
    if (!empty($x['baixouTudoEm']) || !empty($x['recebidoEm']) || $algum) {
      ze_reabrir($x);
      $x['expira'] = max($x['expira'], ze_mais_dias($x['depois'] ?? 3));
    }
    break;
  }
  return $x;
});
z7_resposta(200, ['pago' => true]);
