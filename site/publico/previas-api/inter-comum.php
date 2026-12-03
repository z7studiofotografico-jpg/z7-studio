<?php
// Z7 Studio · partes comuns do Banco Inter (inter.php e pague.php): certificado, token e chamadas à API.
if (is_file(__DIR__ . '/segredo.php')) require_once __DIR__ . '/segredo.php';

const Z7I_HOST = 'https://cdpj.partners.bancointer.com.br';
const Z7I_COLS = ['repasse', 'paspatur', 'formaturaAlunos', 'formandos', 'leads', 'becas'];

function z7i_pasta() {
  $p = __DIR__ . '/.z7inter';
  if (!is_dir($p)) mkdir($p, 0700, true);
  if (!is_file($p . '/.htaccess')) file_put_contents($p . '/.htaccess', "Require all denied\n");
  if (!is_dir($p . '/cob')) mkdir($p . '/cob', 0700, true);
  return $p;
}
function z7i_pronto() {
  $p = z7i_pasta();
  return defined('Z7_INTER_CLIENT_ID') && defined('Z7_INTER_CLIENT_SECRET') && is_file("$p/cert.pem") && is_file("$p/key.pem");
}

function z7i_curl($metodo, $caminho, $corpo = null, $token = null, $form = false) {
  $p = z7i_pasta();
  $h = ['Accept: application/json'];
  if ($token) $h[] = 'Authorization: Bearer ' . $token;
  if ($token && defined('Z7_INTER_CONTA') && Z7_INTER_CONTA) $h[] = 'x-conta-corrente: ' . Z7_INTER_CONTA;
  $c = curl_init(Z7I_HOST . $caminho);
  $op = [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 25,
    CURLOPT_CUSTOMREQUEST => $metodo,
    CURLOPT_SSLCERT => "$p/cert.pem",
    CURLOPT_SSLKEY => "$p/key.pem",
  ];
  if ($corpo !== null) {
    if ($form) {
      $h[] = 'Content-Type: application/x-www-form-urlencoded';
      $op[CURLOPT_POSTFIELDS] = http_build_query($corpo);
    } else {
      $h[] = 'Content-Type: application/json';
      $op[CURLOPT_POSTFIELDS] = json_encode($corpo, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
  }
  $op[CURLOPT_HTTPHEADER] = $h;
  curl_setopt_array($c, $op);
  $r = curl_exec($c);
  $st = curl_getinfo($c, CURLINFO_HTTP_CODE);
  $er = curl_error($c);
  curl_close($c);
  return [$st, json_decode((string) $r, true), $er ?: substr((string) $r, 0, 300)];
}

// token por escopo (vale 1 hora; guarda por 50 minutos)
function z7i_token($escopo) {
  $f = z7i_pasta() . '/token-' . md5($escopo) . '.json';
  $t = is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
  if ($t && ($t['ate'] ?? 0) > time()) return $t['token'];
  [$st, $r, $er] = z7i_curl('POST', '/oauth/v2/token', [
    'grant_type' => 'client_credentials',
    'client_id' => Z7_INTER_CLIENT_ID,
    'client_secret' => Z7_INTER_CLIENT_SECRET,
    'scope' => $escopo,
  ], null, true);
  if ($st !== 200 || empty($r['access_token'])) {
    $msg = strpos($escopo, 'cob.') !== false
      ? 'O Inter não liberou o Pix. Marque a permissão "API Pix" na integração do Inter.'
      : 'O Inter não aceitou o acesso agora. Tente de novo em instantes.';
    z7_resposta(502, ['erro' => $msg, 'detalhe' => $st . ' ' . $er]);
  }
  file_put_contents($f, json_encode(['token' => $r['access_token'], 'ate' => time() + 3000]));
  return $r['access_token'];
}

function z7i_texto($s, $max) {
  $s = (string) $s;
  if (class_exists('Normalizer')) $s = preg_replace('/\p{Mn}+/u', '', Normalizer::normalize($s, Normalizer::FORM_D));
  $s = preg_replace('/[^A-Za-z0-9 .,\-\/]/', ' ', $s);
  return substr(trim(preg_replace('/\s+/', ' ', $s)), 0, $max);
}
function z7i_digitos($s) { return preg_replace('/\D/', '', (string) $s); }

// a cobrança guardada (uma por aluno + tipo + valor + parcela)
function z7i_arquivo($chave) { return z7i_pasta() . '/cob/' . $chave . '.json'; }
function z7i_ler($chave) {
  $f = z7i_arquivo($chave);
  return is_file($f) ? json_decode((string) file_get_contents($f), true) : null;
}
function z7i_gravar($chave, $d) { file_put_contents(z7i_arquivo($chave), json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)); }

