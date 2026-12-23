<?php
// Z7 Studio · ligar o WhatsApp Business de alguém da equipe ao app (28/11/2026, "Coexistência").
// O app abre a janela da Meta; no fim, a Meta devolve um código (code), a conta (waba) e o número (numero).
// Aqui, com o segredo do app (só o site tem): troca o código por uma chave da empresa, inscreve o app nos avisos da
// conta (as conversas passam a chegar no whatsapp.php) e pede à Meta o histórico (até 6 meses) e os contatos.
// A chave não fica guardada. Quem é dono do número vai para a fila (o robô grava em config/whatsapp).
require __DIR__ . '/comum.php';
if (is_file(__DIR__ . '/segredo.php')) require_once __DIR__ . '/segredo.php';
z7_cors();
z7_exigir('equipe');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') z7_resposta(405, ['erro' => 'Use POST.']);
if (!defined('Z7_WA_APP_SECRET')) z7_resposta(500, ['erro' => 'Falta o segredo do app da Meta no site (WA_APP_SECRET no GitHub).']);
$so = fn($s) => preg_replace('/\D/', '', (string) $s);
$code = preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($_POST['code'] ?? ''));
$app = $so($_POST['app'] ?? '');
$waba = $so($_POST['waba'] ?? '');
$numero = $so($_POST['numero'] ?? '');
if (!$code || !$app) z7_resposta(400, ['erro' => 'Faltou o código da Meta.']);
const G = 'https://graph.facebook.com/v25.0/';

function z7_graph($metodo, $url, $token = '', $dados = null) {
  $c = curl_init($url);
  $h = $token ? ['Authorization: Bearer ' . $token] : [];
  if ($dados !== null) $h[] = 'Content-Type: application/json';
  curl_setopt_array($c, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 25,
    CURLOPT_CUSTOMREQUEST => $metodo,
    CURLOPT_HTTPHEADER => $h,
  ]);
  if ($dados !== null) curl_setopt($c, CURLOPT_POSTFIELDS, json_encode($dados));
  $r = curl_exec($c);
  $st = curl_getinfo($c, CURLINFO_HTTP_CODE);
  curl_close($c);
  return [$st, json_decode((string) $r, true) ?: []];
}
// 1) o código vira a chave da empresa
[$st, $j] = z7_graph('GET', G . 'oauth/access_token?' . http_build_query([
  'client_id' => $app,
  'client_secret' => Z7_WA_APP_SECRET,
  'code' => $code,
]));
$token = $j['access_token'] ?? '';
if ($st !== 200 || !$token) z7_resposta(502, ['erro' => 'A Meta não aceitou o código: ' . (($j['error']['message'] ?? '') ?: $st)]);
$feito = [];
// sem a conta ou o número (no celular a janela da Meta às vezes não avisa): descobre pela própria chave
if (!$waba) {
  [$st, $d] = z7_graph('GET', G . 'debug_token?' . http_build_query(['input_token' => $token, 'access_token' => $app . '|' . Z7_WA_APP_SECRET]));
  foreach (($d['data']['granular_scopes'] ?? []) as $g)
    if (($g['scope'] ?? '') === 'whatsapp_business_management' && !empty($g['target_ids'])) $waba = $so($g['target_ids'][0]);
  $feito['waba_descoberta'] = (bool) $waba;
}
if ($waba && !$numero) {
  [$st, $d] = z7_graph('GET', G . $waba . '/phone_numbers?fields=id,display_phone_number', $token);
  $numero = $so($d['data'][0]['id'] ?? '');
  $feito['numero_descoberto'] = (bool) $numero;
}
if (!$waba) z7_resposta(502, ['erro' => 'A Meta não informou qual WhatsApp foi ligado. Tente de novo e escolha o seu número até o fim.']);
// 2) os avisos da conta (mensagens, cópias do celular, histórico, conexão) passam a chegar no whatsapp.php
if ($waba) {
  [$st] = z7_graph('POST', G . $waba . '/subscribed_apps', $token);
  $feito['avisos'] = $st === 200;
}
// 3) histórico das conversas e contatos do WhatsApp Business (só nas primeiras 24 h depois de conectar)
if ($numero) {
  // (22/12/2026) logo depois de ligar, a Meta às vezes ainda não aceita o pedido: tenta até 3 vezes e guarda a resposta
  // (antes a falha passava em silêncio e o histórico não vinha). Cada pedido só vale uma vez por ligação.
  @set_time_limit(180);
  $pedidos = [];
  foreach (['smb_app_state_sync', 'history'] as $tipo) {
    foreach ([0, 3, 6] as $n => $espera) {
      if ($espera) sleep($espera);
      [$st, $r] = z7_graph('POST', G . $numero . '/smb_app_data', $token, ['messaging_product' => 'whatsapp', 'sync_type' => $tipo]);
      if ($st === 200) break;
    }
    $feito[$tipo] = $st === 200;
    $pedidos[$tipo] = [
      'ok' => $st === 200,
      'vezes' => $n + 1,
      'http' => $st,
      'erro' => trim(($r['error']['code'] ?? '') . ' ' . ($r['error']['error_subcode'] ?? '')),
      'pedido' => (string) ($r['request_id'] ?? ''), // o número para reclamar com a Meta se o histórico não chegar
    ];
  }
  $feito['historico_erro'] = $pedidos['history']['ok'] ? '' : ($pedidos['history']['erro'] ?: (string) $pedidos['history']['http']);
  // o número de telefone (para ligar ao dono no app)
  [$st, $n] = z7_graph('GET', G . $numero . '?fields=display_phone_number,verified_name', $token);
  $tel = $so($n['display_phone_number'] ?? '');
  // vai para a fila como um aviso do próprio app (o robô grava quem é o dono em config/whatsapp)
  $dir = dirname(__DIR__) . '/previas/wa/fila';
  if (!is_dir($dir)) @mkdir($dir, 0750, true);
  // a pasta não abre pela internet
  $ht = dirname($dir) . '/.htaccess';
  if (!is_file($ht)) @file_put_contents($ht, "Require all denied\nOptions -Indexes\n");
  $linha = json_encode(['z7_conectado' => [
    'tel' => $tel,
    'waba' => $waba, // a conta na Meta: o aviso de queda vem com ela, sem o telefone
    'email' => strtolower(trim((string) ($_POST['email'] ?? ''))),
    'nome' => mb_substr((string) ($_POST['nome'] ?? ''), 0, 80),
    'em' => gmdate('c'),
    'pedidos' => $pedidos,
  ]], JSON_UNESCAPED_UNICODE);
  file_put_contents($dir . '/' . gmdate('Ymd-H') . '.jsonl', $linha . "\n", FILE_APPEND | LOCK_EX);
  $feito['tel'] = $tel;
}
z7_resposta(200, ['ok' => true, 'feito' => $feito]);
