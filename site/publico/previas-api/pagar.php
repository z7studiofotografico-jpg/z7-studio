<?php
// Z7 Studio · cria o link de pagamento do kit (InfinitePay) para a página da prévia.
// POST c=<código do link da prévia>&forma=pix|cartao[&kit=paspatur|pr|completo] → { url } (a tela de pagamento)
// O valor vem do próprio link da prévia (o mesmo que a família vê), nunca do navegador.
// (15/12/2026) PR e Paspatur numa venda só: o link do PR (kit "kits") tem as 3 opções, e a família escolhe o kit na
// página. O kit escolhido fica anotado no pedido, para o app marcar no aluno.
require __DIR__ . '/pagamento-comum.php';
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') z7_resposta(405, ['erro' => 'Use POST.']);
$codigo = strtolower(preg_replace('/[^a-z0-9]/i', '', (string) ($_POST['c'] ?? '')));
$forma = ($_POST['forma'] ?? '') === 'cartao' ? 'cartao' : 'pix';
$d = z7_link_previa($codigo);
if (!$d) z7_resposta(404, ['erro' => 'Não achamos estas fotos. Chame a gente no WhatsApp.']);
if (!empty($d['ate']) && strtotime($d['ate']) < time()) z7_resposta(410, ['erro' => 'Este link expirou. Chame a gente no WhatsApp.']);
$escolha = '';
if (($d['kit'] ?? '') === 'kits') {
  $SUF = ['paspatur' => 'Pas', 'pr' => 'PR', 'completo' => 'Comp'];
  $escolha = (string) ($_POST['kit'] ?? '');
  if (!isset($SUF[$escolha])) $escolha = 'pr';
  $pix = z7_centavos($d['preco' . $SUF[$escolha]] ?? '');
  $cartao = z7_centavos($d['cartao' . $SUF[$escolha]] ?? '') ?: $pix;
  $nomeCartao = (string) ($d['cartao' . $SUF[$escolha]] ?? '');
  $kit = ['paspatur' => 'Paspatur', 'pr' => 'Kit PR', 'completo' => 'Kit Completo'][$escolha];
} else {
  $pix = z7_centavos($d['preco'] ?? '');
  $cartao = z7_centavos($d['cartao'] ?? '') ?: $pix;
  $nomeCartao = (string) ($d['cartao'] ?? '');
  $kit = ($d['kit'] ?? '') === 'paspatur' ? 'Kit Paspatur' : 'Kit Quadro';
}
if ($pix < 100) z7_resposta(409, ['erro' => 'O valor deste kit ainda não foi informado. Chame a gente no WhatsApp.']);

$desc = mb_substr($kit . ' · ' . ($d['nome'] ?? '') . ' · ' . ($d['escola'] ?? ''), 0, 120);
// (26/11/2026) o link do botão do Pix leva "px" no número do pedido: se alguém pagar no cartão por ele (a tela da
// InfinitePay não deixa desligar o cartão), o app marca a venda "a conferir" para o Adriano ver
$nsu = z7_nsu_novo($codigo, $forma === 'pix' ? 'px' : '');
// (27/12/2026) o pedido fica anotado com o kit e o valor: na hora de dar baixa vale o que está anotado
if (z7_pedidos_do_dia($codigo) >= 40) z7_resposta(429, ['erro' => 'Muitas tentativas de pagamento hoje. Chame a gente no WhatsApp.']);
if (!z7_pedido_guardar($nsu, ['tipo' => 'kit', 'codigo' => $codigo, 'kit' => $escolha, 'valor' => $forma === 'pix' ? $pix : $cartao]))
  z7_resposta(500, ['erro' => 'Não consegui abrir o pagamento agora. Tente de novo em instantes ou chame a gente no WhatsApp.']);
$volta = 'https://z7studio.com.br/previa/?c=' . $codigo . '&pago=1&p=' . $nsu;
// o aviso da InfinitePay já leva o código da prévia no endereço: mesmo se a família fechar a tela antes de voltar
// para a página, o site sabe de qual aluno é o pagamento
$aviso = 'https://z7studio.com.br/previas-api/pago.php?c=' . $codigo . '&p=' . $nsu;
$base = ['handle' => Z7_INFINITE_TAG, 'order_nsu' => $nsu, 'redirect_url' => $volta, 'webhook_url' => $aviso];

// parcelas sem juros que você escolheu no app para este colégio ("até 5x sem juros" no texto do cartão):
// dessas para cima, os juros ficam por conta de quem paga
$semJuros = preg_match('/(\d{1,2})\s*x\s*sem juros/i', $nomeCartao, $pm) ? max(1, min(12, (int) $pm[1])) : 1;
$r = null;
// com a chave da API: um link só, no valor do cartão, com o desconto do Pix e as parcelas sem juros do app
if (defined('Z7_INFINITE_KEY')) {
  // sem o passo "Entrega" (o kit é retirado ou combinado pelo WhatsApp): a família só põe o contato e paga
  $opcoes = ['assured_installments' => $semJuros, 'require_delivery_address' => false];
  // um pagamento só por link, que vale até o fim do dia seguinte (cada toque em Pagar cria um link novo)
  $opcoes['single_payment'] = true;
  $opcoes['valid_until'] = date('Y-m-d\\T23:59:59-03:00', time() + 86400);
  // o link do Pix: o Pix é a única forma que dá para ligar/desligar; o cartão continua na tela (ver o "px" acima)
  if ($forma === 'pix') $opcoes['payment_methods_enabled'] = ['pix'];
  // (26/11/2026) a família tocou em "Pagar no Pix": o link já sai no valor do Pix (antes saía no valor do cartão,
  // com o desconto só dentro da tela da InfinitePay, e a família via R$ 377 em vez de R$ 350)
  [$st, $r] = z7_json_post(Z7_API_INFINITE . '/links', $base + [
    'items' => [['quantity' => 1, 'price' => $forma === 'pix' ? $pix : $cartao, 'description' => $desc]],
    'options' => $opcoes,
  ], true);
  if ($st >= 300 || empty($r['url'])) $r = null; // se recusar, faz o link simples abaixo
}
// sem a chave: o link no valor da forma escolhida
if (!$r) {
  [$st, $r] = z7_json_post(Z7_API_INFINITE . '/links', $base + [
    'items' => [['quantity' => 1, 'price' => $forma === 'cartao' ? $cartao : $pix, 'description' => $desc]],
  ]);
}
if (empty($r['url'])) z7_resposta(502, ['erro' => 'Não consegui abrir o pagamento agora. Tente de novo em instantes ou chame a gente no WhatsApp.']);
z7_resposta(200, ['url' => $r['url']]);
