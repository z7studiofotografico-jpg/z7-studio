<?php
// Z7 Studio · pagamento do kit pela página da prévia (InfinitePay, Checkout Integrado). 17/11/2026.
// pagar.php cria o link de pagamento; pago.php recebe o aviso da InfinitePay (e a volta da pessoa) e confere o
// pagamento direto com a InfinitePay antes de guardar; pagamentos.php entrega ao app (admin) os pagamentos
// confirmados, e o app marca o aluno como Pago.
require_once __DIR__ . '/comum.php';
if (is_file(__DIR__ . '/segredo.php')) require_once __DIR__ . '/segredo.php'; // Z7_INFINITE_KEY (opcional)

const Z7_INFINITE_TAG = 'z7studiofotografico';
defined('Z7_API_INFINITE') || define('Z7_API_INFINITE', 'https://api.checkout.infinitepay.io'); // o teste usa uma de mentira
const Z7_CHAVE_PUBLICA = 'AIzaSyAoUcT2xsFR0BMBr7jKAzXPlgjogx2VSHU'; // a mesma da página da prévia (pública)

function z7_json_post($url, $dados, $comChave = false) {
  $h = ['Content-Type: application/json', 'Accept: application/json'];
  if ($comChave && defined('Z7_INFINITE_KEY')) $h[] = 'X-Api-Key: ' . Z7_INFINITE_KEY;
  $c = curl_init($url);
  curl_setopt_array($c, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 20,
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => $h,
    CURLOPT_POSTFIELDS => json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
  ]);
  $r = curl_exec($c);
  $st = curl_getinfo($c, CURLINFO_HTTP_CODE);
  curl_close($c);
  return [$st, json_decode((string) $r, true)];
}

// o link da prévia (previasSite/<código>), lido do Firestore como a página lê: nome, escola, kit, preço
function z7_link_previa($codigo) {
  if (!preg_match('/^[a-z0-9]{10,16}$/', $codigo)) return null;
  $url = 'https://firestore.googleapis.com/v1/projects/' . Z7_PROJETO . '/databases/(default)/documents/previasSite/' . $codigo . '?key=' . Z7_CHAVE_PUBLICA;
  $c = curl_init($url);
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15]);
  $r = curl_exec($c);
  $st = curl_getinfo($c, CURLINFO_HTTP_CODE);
  curl_close($c);
  if ($st !== 200) return null;
  $f = (json_decode((string) $r, true) ?: [])['fields'] ?? [];
  $d = [];
  foreach ($f as $k => $v) $d[$k] = $v['stringValue'] ?? ($v['integerValue'] ?? null);
  return $d;
}

// "R$ 1.350,50 no cartão · até 10x" → 135050 (centavos); o primeiro valor em reais do texto
function z7_centavos($txt) {
  if (!preg_match('/R\$\s*([\d.]+(?:,\d{1,2})?)/u', (string) $txt, $m)) return 0;
  $v = str_replace(['.', ','], ['', '.'], $m[1]);
  return (int) round(((float) $v) * 100);
}

// pasta dos pagamentos confirmados (não abre pelo navegador)
function z7_pasta_pagamentos() {
  $p = dirname(__DIR__) . '/previas/pagamentos';
  if (!is_dir($p)) mkdir($p, 0755, true);
  if (!is_file($p . '/.htaccess')) file_put_contents($p . '/.htaccess', "Require all denied\n");
  return $p;
}

// o link de pagamento da página das fotos (fotos a mais e fotos impressas). $valor em centavos. '' = não abriu
function z7_link_infinite($nsu, $valor, $desc, $forma, $volta, $aviso) {
  $base = [
    'handle' => Z7_INFINITE_TAG,
    'order_nsu' => $nsu,
    'redirect_url' => $volta,
    'webhook_url' => $aviso,
    'items' => [['quantity' => 1, 'price' => $valor, 'description' => mb_substr($desc, 0, 120)]],
  ];
  $r = null;
  if (defined('Z7_INFINITE_KEY')) {
    $op = ['require_delivery_address' => false, 'single_payment' => true, 'valid_until' => date('Y-m-d\\T23:59:59-03:00', time() + 86400)];
    if ($forma === 'pix') $op['payment_methods_enabled'] = ['pix'];
    [$st, $r] = z7_json_post(Z7_API_INFINITE . '/links', $base + ['options' => $op], true);
    if ($st >= 300 || empty($r['url'])) $r = null;
  }
  if (!$r) [$st, $r] = z7_json_post(Z7_API_INFINITE . '/links', $base);
  return (string) ($r['url'] ?? '');
}

// ——— (27/12/2026) cada pagamento vale para um pedido só ———
// Todo link de pagamento que o site cria fica anotado em previas/pagamentos/pedidos/<número>.json, com o código, o kit
// e o valor. Quando o dinheiro chega, o que vale é o que está anotado aqui, e não o que veio no endereço.
function z7_nsu_ok($nsu) {
  return is_string($nsu) && preg_match('/^[a-z0-9]{10,16}-[a-z0-9]{4,30}$/', $nsu) === 1;
}
function z7_nsu_novo($codigo, $marca) {
  return $codigo . '-' . $marca . base_convert((string) time(), 10, 36) . bin2hex(random_bytes(2));
}
function z7_pasta_pedidos() {
  $p = z7_pasta_pagamentos() . '/pedidos';
  if (!is_dir($p)) mkdir($p, 0755, true);
  return $p;
}
// false = não deu para anotar (aí o link não pode sair)
function z7_pedido_guardar($nsu, $d) {
  return @file_put_contents(z7_pasta_pedidos() . "/$nsu.json", json_encode($d + ['nsu' => $nsu, 'criado' => gmdate('c')], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX) !== false;
}
function z7_pedido_ler($nsu) {
  if (!z7_nsu_ok($nsu)) return null;
  $j = json_decode((string) @file_get_contents(z7_pasta_pedidos() . "/$nsu.json"), true);
  return is_array($j) ? $j : null;
}
// quantos links este código já criou nas últimas 24 horas (o botão de pagar é aberto a qualquer pessoa com o link)
function z7_pedidos_do_dia($codigo) {
  $n = 0;
  foreach (glob(z7_pasta_pedidos() . "/$codigo-*.json") ?: [] as $f) if (filemtime($f) > time() - 86400) $n++;
  return $n;
}
// o valor recebido em centavos: o do link, ou o pago quando é maior (juros do parcelamento)
function z7_recebido($r) {
  return max((int) ($r['amount'] ?? 0), (int) ($r['paid_amount'] ?? 0));
}
function z7_transacao_chave($t) {
  return substr(strtolower(preg_replace('/[^A-Za-z0-9]/', '', (string) $t)), 0, 60);
}
// os pagamentos de antes desta regra: para quem cada um já valeu ('' = nunca foi usado)
function z7_transacao_antiga($chave) {
  foreach (glob(z7_pasta_pagamentos() . '/*.json*') ?: [] as $f)
    if (z7_transacao_chave(preg_replace('/\.json.*$/', '', basename($f))) === $chave)
      return 'app:' . ((json_decode((string) file_get_contents($f), true) ?: [])['codigo'] ?? '?');
  $e = dirname(__DIR__) . '/entregas';
  foreach (array_merge(glob("$e/*/entrega.json") ?: [], glob("$e/_historico/*.json") ?: [], glob("$e/_impressos/*.json") ?: []) as $f) {
    $j = json_decode((string) file_get_contents($f), true) ?: [];
    foreach (array_merge($j['pedidos'] ?? [], [$j]) as $p)
      if (is_array($p) && z7_transacao_chave($p['transacao'] ?? '') === $chave) return 'fotos:' . ($p['nsu'] ?? '?');
  }
  return '';
}
// prende o pagamento a um destino. true = é deste destino (agora ou de antes); false = já valeu para outro
function z7_usar_transacao($transacao, $destino) {
  $chave = z7_transacao_chave($transacao);
  if ($chave === '') return false;
  $p = z7_pasta_pagamentos() . '/usados';
  if (!is_dir($p)) mkdir($p, 0755, true);
  $fp = fopen("$p/$chave.txt", 'c+');
  if (!$fp) return false;
  flock($fp, LOCK_EX);
  $dono = trim((string) stream_get_contents($fp));
  if ($dono === '') {
    $dono = z7_transacao_antiga($chave) ?: $destino;
    rewind($fp);
    fwrite($fp, $dono);
    fflush($fp);
  }
  flock($fp, LOCK_UN);
  fclose($fp);
  return $dono === $destino;
}
// guarda o pagamento para o app e o robô (previas/pagamentos/<transação>.json). true = é novo
function z7_pagamento_guardar($transacao, $d) {
  $transacao = substr(preg_replace('/[^A-Za-z0-9-]/', '', $transacao), 0, 60);
  $arq = z7_pasta_pagamentos() . '/' . $transacao . '.json';
  // compara sem ligar para maiúscula ou hífen: escrito de outro jeito, continua sendo o mesmo pagamento
  foreach (glob(z7_pasta_pagamentos() . '/*.json*') ?: [] as $f)
    if (z7_transacao_chave(preg_replace('/\.json.*$/', '', basename($f))) === z7_transacao_chave($transacao)) return false;
  file_put_contents($arq, json_encode($d + ['transaction_nsu' => $transacao, 'em' => gmdate('c')], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), LOCK_EX);
  return true;
}
