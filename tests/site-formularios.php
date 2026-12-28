<?php
// Teste dos formulários sem login (rode: php tests/site-formularios.php): o contato do site e as medidas da beca.
// Servidor local com o banco e a chave de mentira. BANCO=http://127.0.0.1:8080 usa o emulador do Firebase no lugar.
$S = __DIR__ . '/../site/publico';
$d = sys_get_temp_dir() . '/z7-form-' . getmypid();
mkdir("$d/previas-api", 0700, true);
foreach (['comum.php', 'site-comum.php', 'medidas.php'] as $f) copy("$S/previas-api/$f", "$d/previas-api/$f");
copy("$S/wp-content/mu-plugins/z7-funil-seguro.php", "$d/plugin.php");
$porta = 9000 + getmypid() % 180;
$base = "http://127.0.0.1:$porta";
$b64 = fn($x) => rtrim(strtr(base64_encode(json_encode($x)), '+/', '-_'), '=');
$emulador = getenv('BANCO');
$banco = ($emulador ?: "$base/banco.php") . '/v1/projects/z7-funil-e-repasse/databases/(default)/documents';
$segredo = "<?php\ndefine('Z7S_BANCO', '$banco');\ndefine('Z7S_ACESSO', '$base/acesso.php');\n";
file_put_contents("$d/previas-api/segredo.php", $segredo);
// crachá de mentira, do jeito que o emulador aceita (sem assinatura)
$cracha = $b64(['alg' => 'none', 'typ' => 'JWT']) . '.' . $b64(['sub' => 'site-z7', 'user_id' => 'site-z7', 'aud' => 'z7-funil-e-repasse', 'iss' => 'https://securetoken.google.com/z7-funil-e-repasse', 'iat' => time(), 'exp' => time() + 3600, 'firebase' => ['sign_in_provider' => 'custom']]) . '.';
file_put_contents("$d/acesso.php", '<?php file_put_contents(__DIR__ . "/acessos.txt", "x", FILE_APPEND); if ($_POST["refresh_token"] !== "chave-do-site") { http_response_code(400); exit("{}"); } echo json_encode(["id_token" => "' . $cracha . '"]);');
file_put_contents("$d/banco.php", '<?php
$t = $_SERVER["HTTP_AUTHORIZATION"] ?? "";
if ($t !== "Bearer ' . $cracha . '") { http_response_code(403); exit("{}"); }
if (is_file(__DIR__ . "/regras-antigas")) { http_response_code(403); exit("{}"); }
file_put_contents(__DIR__ . "/gravados.txt", file_get_contents("php://input") . "\n", FILE_APPEND | LOCK_EX);
echo "{}";');
// o WordPress de mentira: só o filtro que o plugin usa
file_put_contents("$d/wp.php", '<?php
define("ABSPATH", __DIR__ . "/");
class WP_Error { public $code; function __construct($c, $m) { $this->code = $c; } }
function add_filter($n, $f) { $GLOBALS["f"] = $f; }
require __DIR__ . "/plugin.php";
$r = $GLOBALS["f"](false, ["method" => "POST", "body" => $_POST["body"]], $_POST["url"]);
echo json_encode($r === false ? "passou" : ($r instanceof WP_Error ? $r->code : $r["response"]["code"]));');
$srv = proc_open([PHP_BINARY, '-S', "127.0.0.1:$porta", '-t', $d], [1 => ['file', '/dev/null', 'w'], 2 => ['file', "$d/erros.txt", 'w']], $tubos, null, ['PHP_CLI_SERVER_WORKERS' => '4'] + getenv());
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $porta); $i++) usleep(100000);
$post = function ($arq, $campos) use ($base) {
  $c = curl_init("$base/$arq");
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_POSTFIELDS => $campos, CURLOPT_HTTPHEADER => ['Origin: https://app.z7studio.com.br'], CURLOPT_HEADERFUNCTION => function ($_, $l) { $GLOBALS['cab'] = ($GLOBALS['cab'] ?? '') . $l; return strlen($l); }]);
  $r = json_decode((string) curl_exec($c), true);
  return [curl_getinfo($c, CURLINFO_HTTP_CODE), $r];
};
$gravados = fn() => array_map(fn($l) => json_decode($l, true)['writes'][0], file("$d/gravados.txt", FILE_IGNORE_NEW_LINES) ?: []);
$erros = 0;
$ok = function ($certo, $nome) use (&$erros) { echo ($certo ? '  ✓ ' : '  ✗ ') . $nome . "\n"; if (!$certo) $erros++; };
require __DIR__ . '/../site/funil-do-site.php';
$url = 'https://firestore.googleapis.com/v1/projects/z7-funil-e-repasse/databases/(default)/documents/leads?key=x';
$lead = json_encode(z7_campos_firestore(z7_lead_do_formulario(['nome' => 'Cliente Exemplo', 'telefone' => '21 90000-0000'], 'Contato', '2026-12-27', '2026-12-27T12:00:00.000Z')));
$med = ['aluguelId' => 'alug1', 'nome' => ' Formando  Exemplo ', 'tipo' => 'adulto', 'manga' => '60', 'comp' => '140', 'larg' => '0', 'tamanho' => 'M'];

$ok($post('wp.php', ['url' => $url, 'body' => $lead])[1] === 'passou', 'sem o acesso do site: o envio segue como antes');
$ok($post('previas-api/medidas.php', $med)[0] === 503, 'sem o acesso do site: as medidas avisam que está fora do ar');
file_put_contents("$d/previas-api/segredo.php", $segredo . "const Z7_SITE_ACESSO = 'chave-do-site';\n");

$ok($post('wp.php', ['url' => $url, 'body' => $lead])[1] === 200, 'o contato do site é gravado com o acesso do site');
if (!$emulador) {
  touch("$d/regras-antigas");
  $ok($post('wp.php', ['url' => $url, 'body' => $lead])[1] === 'passou', 'as regras de antes recusam o acesso do site: o contato segue como antes');
  unlink("$d/regras-antigas");
}
$ok($post('wp.php', ['url' => 'https://outro.exemplo/x', 'body' => ''])[1] === 'passou', 'os outros envios do WordPress não são tocados');
$GLOBALS['cab'] = '';
$ok($post('previas-api/medidas.php', $med) === [200, ['ok' => true]] && strpos($GLOBALS['cab'], 'Access-Control-Allow-Origin: https://app.z7studio.com.br'), 'as medidas são gravadas, e a página do app pode chamar');
if (!$emulador) {
  [$l, $m] = $gravados();
  $ok(count($l['update']['fields']) === 15 && strpos($l['update']['name'], 'projects/z7-funil-e-repasse/databases/(default)/documents/leads/') === 0, 'o contato vai com os 15 campos, no lugar certo');
  $ok($m['update']['fields']['nome']['stringValue'] === 'Formando Exemplo' && $m['updateTransforms'][0]['fieldPath'] === 'em', 'as medidas vão limpas e com a hora do banco');
  $ok(file_get_contents("$d/acessos.txt") === 'x', 'o crachá do site é reaproveitado');
} else $ok($post('previas-api/medidas.php', ['aluguelId' => 'naoexiste'] + $med)[0] === 404, 'aluguel que não existe: o banco recusa');
foreach ([['nome' => ''], ['manga' => '999'], ['tipo' => 'x'], ['aluguelId' => '../a'], ['comp' => 'abc']] as $x) $r[] = $post('previas-api/medidas.php', $x + $med)[0];
$ok(array_unique($r) === [400], 'medidas erradas são recusadas');
for ($i = 0; $i < 12; $i++) $u = $post('wp.php', ['url' => $url, 'body' => $lead])[1];
$ok($u === 'z7_limite', 'contato: depois de 10 em 1 hora do mesmo aparelho, para');
for ($i = 0; $i < 62; $i++) $u = $post('previas-api/medidas.php', $med)[0];
$ok($u === 429, 'medidas: depois de 60 em 1 hora do mesmo aparelho, para');
if (!$emulador) $ok(count($gravados()) === 69, 'o que passou do limite não chega ao banco');
$ok(!str_contains(file_get_contents("$d/previas-api/.z7site/envios-lead.json"), '127.0.0.1'), 'o endereço da pessoa não fica guardado');

proc_terminate($srv);
$e = (string) file_get_contents("$d/erros.txt");
$ok(!preg_match('/PHP (Warning|Fatal|Notice|Deprecated)/', $e), 'nenhum aviso de erro do PHP');
if ($erros) echo implode("\n", array_slice(preg_grep('/PHP (W|F|N|D)/', explode("\n", $e)), 0, 8)) . "\n";
exec('rm -rf ' . escapeshellarg($d));
echo $erros ? "$erros falha(s)\n" : "Tudo certo\n";
exit($erros ? 1 : 0);
