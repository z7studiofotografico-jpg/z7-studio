<?php
// Z7 Studio · o que o site grava no banco do app em nome de quem não tem login (27/12/2026): o lead do formulário do
// site e as medidas da beca. Só o site grava (com um acesso próprio, "site-z7", que só cria essas duas coisas) e com
// limite de envios. A chave desse acesso (Z7_SITE_ACESSO, no segredo.php) é criada pelo subir-site.mjs a cada envio.
// Não depende do comum.php: o WordPress também usa este arquivo (wp-content/mu-plugins/z7-funil-seguro.php).
if (is_file(__DIR__ . '/segredo.php')) require_once __DIR__ . '/segredo.php';
defined('Z7S_BANCO') || define('Z7S_BANCO', 'https://firestore.googleapis.com/v1/projects/z7-funil-e-repasse/databases/(default)/documents');
defined('Z7S_ACESSO') || define('Z7S_ACESSO', 'https://securetoken.googleapis.com/v1/token');
const Z7S_CHAVE = 'AIzaSyAoUcT2xsFR0BMBr7jKAzXPlgjogx2VSHU'; // a mesma da página da prévia (pública)
// envios aceitos: por aparelho em 1 hora, por aluguel no dia e no total do dia
const Z7S_LIMITES = [
  'lead' => ['hora' => 10, 'total' => 100],
  'medidas' => ['hora' => 60, 'alvo' => 150, 'total' => 400],
];

function z7s_pasta() {
  $p = __DIR__ . '/.z7site';
  if (!is_dir($p)) @mkdir($p, 0700, true);
  if (!is_file($p . '/.htaccess')) @file_put_contents($p . '/.htaccess', "Require all denied\n");
  return $p;
}
function z7s_pronto() {
  return defined('Z7_SITE_ACESSO') && Z7_SITE_ACESSO !== '';
}

// true = pode enviar (e já conta este envio). Não guarda o endereço da pessoa, só um código que muda todo dia
function z7s_dentro_do_limite($tipo, $alvo = '') {
  $lim = Z7S_LIMITES[$tipo];
  $fp = @fopen(z7s_pasta() . "/envios-$tipo.json", 'c+');
  if (!$fp) return false;
  flock($fp, LOCK_EX);
  $dia = gmdate('Y-m-d', time() - 3 * 3600); // dia de Brasília
  $j = json_decode((string) stream_get_contents($fp), true);
  if (!is_array($j) || ($j['dia'] ?? '') !== $dia) $j = ['dia' => $dia, 'sal' => bin2hex(random_bytes(8)), 'total' => 0, 'quem' => [], 'alvo' => []];
  $quem = substr(hash('sha256', $j['sal'] . ($_SERVER['REMOTE_ADDR'] ?? '')), 0, 16);
  $horas = array_values(array_filter($j['quem'][$quem] ?? [], fn($t) => $t > time() - 3600));
  $ok = $j['total'] < $lim['total'] && count($horas) < $lim['hora'] && ($alvo === '' || ($j['alvo'][$alvo] ?? 0) < $lim['alvo']);
  if ($ok) {
    $j['total']++;
    $j['quem'][$quem] = array_merge($horas, [time()]);
    if ($alvo !== '') $j['alvo'][$alvo] = ($j['alvo'][$alvo] ?? 0) + 1;
    rewind($fp);
    ftruncate($fp, 0);
    fwrite($fp, json_encode($j));
    fflush($fp);
  }
  flock($fp, LOCK_UN);
  fclose($fp);
  return $ok;
}

function z7s_post($url, $corpo, $cab) {
  $c = curl_init($url);
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_POST => true, CURLOPT_HTTPHEADER => $cab, CURLOPT_POSTFIELDS => $corpo]);
  $r = curl_exec($c);
  $st = curl_getinfo($c, CURLINFO_HTTP_CODE);
  curl_close($c);
  return [$st, (string) $r];
}
// o crachá do site (vale 1 hora; guarda por 50 minutos). '' = não conseguiu
function z7s_cracha() {
  $f = z7s_pasta() . '/cracha.json';
  $de = hash('sha256', Z7_SITE_ACESSO); // chave nova: não usa o crachá da antiga
  $j = json_decode((string) @file_get_contents($f), true);
  if (is_array($j) && ($j['de'] ?? '') === $de && ($j['ate'] ?? 0) > time()) return $j['cracha'];
  [$st, $r] = z7s_post(Z7S_ACESSO . '?key=' . Z7S_CHAVE, http_build_query(['grant_type' => 'refresh_token', 'refresh_token' => Z7_SITE_ACESSO]), ['Content-Type: application/x-www-form-urlencoded']);
  $t = $st === 200 ? (string) ((json_decode($r, true) ?: [])['id_token'] ?? '') : '';
  if ($t === '') return '';
  @file_put_contents($f, json_encode(['cracha' => $t, 'de' => $de, 'ate' => time() + 3000]), LOCK_EX);
  @chmod($f, 0600);
  return $t;
}
// cria um cadastro novo. $campos no formato do banco; $hora = o campo que recebe a hora do banco. Devolve [código, texto]
function z7s_criar($colecao, $campos, $hora = '') {
  $t = z7s_cracha();
  if ($t === '') return [503, ''];
  $letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  $id = '';
  for ($i = 0; $i < 20; $i++) $id .= $letras[random_int(0, 61)];
  $w = ['update' => ['name' => preg_replace('#^https?://[^/]+(/[^/]+\.php)?/v1/#', '', Z7S_BANCO) . "/$colecao/$id", 'fields' => $campos], 'currentDocument' => ['exists' => false]];
  if ($hora !== '') $w['updateTransforms'] = [['fieldPath' => $hora, 'setToServerValue' => 'REQUEST_TIME']];
  return z7s_post(Z7S_BANCO . ':commit', json_encode(['writes' => [$w]], JSON_UNESCAPED_UNICODE), ['Content-Type: application/json', 'Authorization: Bearer ' . $t]);
}
