<?php
// Teste do aviso do Banco Inter (rode: php tests/site-inter-aviso.php). Falha = sai com erro.
// Sobe o inter-aviso.php de verdade num servidor local, com o Inter e o GitHub de mentira (nada sai para a internet).
$API = __DIR__ . '/../site/publico/previas-api';
$d = sys_get_temp_dir() . '/z7-aviso-' . getmypid();
mkdir("$d/z/cob", 0700, true);
copy("$API/inter-aviso.php", "$d/inter-aviso.php");
copy("$API/inter-aviso-regras.php", "$d/inter-aviso-regras.php");
file_put_contents("$d/comum.php", '<?php
function z7_resposta($c, $x) { http_response_code($c); echo json_encode($x); exit; }');
file_put_contents("$d/inter-comum.php", '<?php
const Z7_INTER_CLIENT_SECRET = "segredo-de-teste";
function z7i_pronto() { return true; }
function z7i_pasta() { return __DIR__ . "/z"; }
function z7i_token($e) { return "t"; }
function z7i_curl($m, $caminho, $c = null, $t = null) {
  file_put_contents(__DIR__ . "/pedidos.txt", $caminho . "\n", FILE_APPEND);
  $b = json_decode(file_get_contents(__DIR__ . "/banco.json"), true);
  if (!empty($b["fora"])) return [500, null, ""];
  if (strpos($caminho, "/pix/") === 0) return [200, ["cobs" => array_map(fn($x) => ["txid" => $x], $b["pix"])], ""];
  return [200, ["cobrancas" => array_map(fn($x) => ["cobranca" => ["seuNumero" => $x]], $b["boletos"])], ""];
}');
file_put_contents("$d/robo-comum.php", '<?php
function z7_acordar_robo($a) {
  if (is_file(__DIR__ . "/github-fora")) return false;
  file_put_contents(__DIR__ . "/robo.txt", $a . "\n", FILE_APPEND);
  return true;
}');
$porta = 8900 + getmypid() % 900;
$srv = proc_open([PHP_BINARY, '-S', "127.0.0.1:$porta", '-t', $d], [1 => ['file', '/dev/null', 'w'], 2 => ['file', "$d/erros.txt", 'w']], $tubos);
usleep(700000);
$banco = fn($b) => file_put_contents("$d/banco.json", json_encode($b + ['boletos' => [], 'pix' => []]));
$robo = fn() => is_file("$d/robo.txt") ? count(file("$d/robo.txt")) : 0;
$senha = substr(hash_hmac('sha256', 'z7-aviso-inter', 'segredo-de-teste'), 0, 40);
$chama = function ($corpo, $k = null, $metodo = 'POST') use ($porta, $senha) {
  $o = ['http' => ['method' => $metodo, 'content' => json_encode($corpo), 'ignore_errors' => true, 'header' => 'Content-Type: application/json']];
  file_get_contents("http://127.0.0.1:$porta/inter-aviso.php?k=" . ($k ?? $senha), false, stream_context_create($o));
  return (int) explode(' ', $http_response_header[0])[1];
};
$erros = 0;
$ok = function ($nome, $certo) use (&$erros) {
  echo ($certo ? '✓ ' : '✗ ') . $nome . "\n";
  if (!$certo) $erros++;
};
$TX = 'z7' . str_repeat('ab', 14);
$bol = fn($sn, $s = 'RECEBIDO') => [['seuNumero' => $sn, 'situacao' => $s]];

$banco(['boletos' => ['Z7AAA', 'OUTRO1']]);
$ok('sem a senha do endereço: recusa e não chama o robô', $chama($bol('Z7AAA'), 'x') === 404 && $robo() === 0);
$ok('abrir o endereço só confirma que está no ar', $chama(null, null, 'GET') === 200 && $robo() === 0);
$ok('boleto pago: chama o robô uma vez', $chama($bol('Z7AAA')) === 200 && $robo() === 1);
$ok('o mesmo aviso de novo: não chama outra vez', $chama($bol('Z7AAA')) === 200 && $robo() === 1);
$ok('aviso de boleto gerado (não pago): não chama', $chama($bol('Z7BBB', 'A_RECEBER')) === 200 && $robo() === 1);
$ok('aviso falso (o Inter não confirma): não chama e pede para repetir', $chama($bol('Z7FALSO')) === 503 && $robo() === 1);
$criado = time() - 40 * 86400;
file_put_contents("$d/z/cob/a.json", json_encode(['tipo' => 'pix', 'ref' => $TX, 't' => $criado]));
$banco(['boletos' => ['Z7AAA'], 'pix' => [$TX, 'z7deoutro']]);
$ok('Pix pago (o Inter põe /pix no fim do endereço): chama', $chama([['txid' => $TX]], $senha . '/pix') === 200 && $robo() === 2);
$ok('procura desde o dia em que o Pix mais antigo foi criado', strpos(file_get_contents("$d/pedidos.txt"), 'inicio=' . gmdate('Y-m-d', $criado - 3600)) !== false);
touch("$d/github-fora");
$banco(['boletos' => ['Z7AAA', 'Z7CCC']]);
unlink("$d/z/cob/a.json");
$ok('GitHub fora do ar: pede para o Inter repetir', $chama($bol('Z7CCC')) === 503 && $robo() === 2);
unlink("$d/github-fora");
$ok('na repetição, chama', $chama($bol('Z7CCC')) === 200 && $robo() === 3);
$banco(['fora' => true]);
$ok('Inter fora do ar: pede para repetir', $chama($bol('Z7DDD')) === 503 && $robo() === 3);
$ok('nenhum erro do PHP', !preg_match('/PHP (Warning|Fatal|Deprecated|Notice|Parse)/', file_get_contents("$d/erros.txt")));
proc_terminate($srv);
exec('rm -rf ' . escapeshellarg($d));
exit($erros ? 1 : 0);
