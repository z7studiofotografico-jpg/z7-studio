<?php
// Teste dos pagamentos do kit e das fotos (rode: php tests/site-pagamento.php). Falha = sai com erro.
// Sobe a API de verdade num servidor local, com a InfinitePay, o banco e o login de mentira.
$S = __DIR__ . '/../site/publico/previas-api';
$d = sys_get_temp_dir() . '/z7-pag-' . getmypid();
mkdir("$d/previas-api", 0700, true);
foreach (glob("$S/*.php") as $f) copy($f, "$d/previas-api/" . basename($f));
$porta = 9400 + getmypid() % 180;
$base = "http://127.0.0.1:$porta";
file_put_contents("$d/previas-api/segredo.php", "<?php\ndefine('Z7_API_INFINITE', '$base/infinite.php');\n");
$c = file_get_contents("$S/comum.php");
file_put_contents("$d/previas-api/comum.php", str_replace("function z7_exigir(\$nivel) {", "function z7_exigir(\$nivel) {\n  if ((\$_SERVER['HTTP_AUTHORIZATION'] ?? '') === 'Bearer admin') return;", $c));
$c = file_get_contents("$S/pagamento-comum.php");
file_put_contents("$d/previas-api/pagamento-comum.php", str_replace('https://firestore.googleapis.com/v1', "$base/banco.php", $c));
// o link da prévia "kitaluno01" tem as 3 opções; os outros não existem
file_put_contents("$d/banco.php", '<?php
if (!preg_match("#/previasSite/kitaluno\d\d#", $_SERVER["REQUEST_URI"])) { http_response_code(404); exit("{}"); }
$s = fn($v) => ["stringValue" => $v];
echo json_encode(["fields" => ["nome" => $s("Aluno Exemplo"), "escola" => $s("Colégio Exemplo"), "kit" => $s("kits"), "precoPas" => $s("R$ 50,00"), "precoPR" => $s("R$ 350,00"), "precoComp" => $s("R$ 500,00")]]);');
// a InfinitePay de mentira: só confirma o que está em pagos.json (transação => [número do pedido, valor, valor pago])
file_put_contents("$d/infinite.php", '<?php
$j = json_decode(file_get_contents("php://input"), true);
if ($_SERVER["PATH_INFO"] === "/links") { file_put_contents(__DIR__ . "/link.json", json_encode($j)); exit(json_encode(["url" => "https://pagar.exemplo"])); }
$p = (json_decode((string) @file_get_contents(__DIR__ . "/pagos.json"), true) ?: [])[strtolower($j["transaction_nsu"])] ?? null;
echo json_encode($p && $p[0] === $j["order_nsu"] ? ["success" => true, "paid" => true, "amount" => $p[1], "paid_amount" => $p[2] ?? $p[1], "capture_method" => "pix"] : ["success" => true, "paid" => false]);');
$srv = proc_open([PHP_BINARY, '-S', "127.0.0.1:$porta", '-t', $d], [1 => ['file', '/dev/null', 'w'], 2 => ['file', "$d/erros.txt", 'w']], $tubos, null, ['PHP_CLI_SERVER_WORKERS' => '6'] + getenv());
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $porta); $i++) usleep(100000);
$post = function ($arq, $campos) use ($base) {
  $c = curl_init("$base/previas-api/$arq");
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_POSTFIELDS => $campos, CURLOPT_HTTPHEADER => ['Authorization: Bearer admin']]);
  $r = json_decode((string) curl_exec($c), true);
  return [curl_getinfo($c, CURLINFO_HTTP_CODE), $r];
};
$link = fn() => json_decode(file_get_contents("$d/link.json"), true);
$pagos = [];
$pagar = function ($t, $nsu, $valor, $pago = null) use (&$pagos, $d) {
  $pagos[strtolower($t)] = [$nsu, $valor, $pago ?? $valor];
  file_put_contents("$d/pagos.json", json_encode($pagos));
};
$lista = function () use ($d) {
  $r = [];
  foreach (glob("$d/previas/pagamentos/*.json") as $f) { $j = json_decode(file_get_contents($f), true); $r[$j['transaction_nsu']] = $j; }
  return $r;
};
$kit = function ($c, $k) use ($post, $link) { $post('pagar.php', ['c' => $c, 'forma' => 'pix', 'kit' => $k]); return $link()['order_nsu']; };
$erros = 0;
$ok = function ($certo, $nome) use (&$erros) { echo ($certo ? '  ✓ ' : '  ✗ ') . $nome . "\n"; if (!$certo) $erros++; };

$n = $kit('kitaluno01', 'completo');
$l = $link();
$ok(strpos($l['webhook_url'], "p=$n") && strpos($l['redirect_url'], "p=$n") && $l['items'][0]['price'] === 50000, 'link do kit sai com o preço do banco e o número do pedido');
$pagar('aaaa-1', $n, 50000);
$r = $post('pago.php', ['c' => 'kitaluno01', 'order_nsu' => $n, 'transaction_nsu' => 'aaaa-1', 'slug' => 's']);
$x = $lista()['aaaa-1'] ?? [];
$ok($r[1] === ['pago' => true] && $x['codigo'] === 'kitaluno01' && $x['kit'] === 'completo' && $x['conferir'] === '' && $x['tipo'] === 'kit', 'pagamento certo dá baixa, com o kit do pedido');
$ok($post('pago.php', ['c' => 'kitaluno01', 'order_nsu' => $n, 'transaction_nsu' => 'aaaa-1'])[1]['pago'] === true && count($lista()) === 1, 'aviso repetido do mesmo pagamento não conta duas vezes');

$n2 = $kit('kitaluno02', 'completo');
foreach (['aaaa-1', 'AAAA-1', 'aaaa1'] as $t) $post('pago.php', ['c' => 'kitaluno02', 'p' => $n2, 'order_nsu' => $n, 'transaction_nsu' => $t]);
$ok(count($lista()) === 1, 'o mesmo comprovante não paga o kit de outro aluno');

$n3 = $kit('kitaluno03', 'paspatur');
$pagar('bbbb-1', $n3, 5000);
$post('pago.php', ['c' => 'kitaluno03', 'k' => 'completo', 'order_nsu' => $n3, 'transaction_nsu' => 'bbbb-1']);
$ok($lista()['bbbb-1']['kit'] === 'paspatur', 'pagou o kit barato: trocar o kit no endereço não muda nada');

$pagar('cccc-1', 'kitaluno04-zzzz9', 100);
$post('pago.php', ['c' => 'kitaluno04', 'k' => 'completo', 'order_nsu' => 'kitaluno04-zzzz9', 'transaction_nsu' => 'cccc-1']);
$ok($lista()['cccc-1']['conferir'] === 'sem-pedido', 'pagamento de um link que o site não criou vai para conferir');
$n5 = $kit('kitaluno05', 'pr');
$pagar('dddd-1', $n5, 100);
$post('pago.php', ['c' => 'kitaluno05', 'order_nsu' => $n5, 'transaction_nsu' => 'dddd-1']);
$ok($lista()['dddd-1']['conferir'] === 'valor' && $lista()['dddd-1']['pedido'] === 35000, 'valor menor que o do pedido vai para conferir');

$n6 = $kit('kitaluno06', 'pr');
$pagar('eeee-1', 'da-infinite-123', 35000, 39900);
$post('pago.php', ['c' => 'kitaluno06', 'p' => $n6, 'order_nsu' => 'da-infinite-123', 'transaction_nsu' => 'eeee-1']);
$x = $lista()['eeee-1'];
$ok($x['conferir'] === '' && $x['codigo'] === 'kitaluno06' && $x['order_nsu'] === $n6 && $x['valor'] === 39900, 'a InfinitePay trocou o número e cobrou juros: acha o pedido pelo endereço');
$ok($post('pago.php', ['c' => 'kitaluno06', 'p' => $n6, 'order_nsu' => $n6, 'transaction_nsu' => 'nunca'])[1]['pago'] === false, 'pagamento que a InfinitePay não confirma é recusado');

$post('cobrar.php', ['c' => 'parcela00001', 'valor' => 12345, 'desc' => 'x']);
$n7 = $link()['order_nsu'];
$pagar('ffff-1', $n7, 12345);
$post('pago.php', ['c' => 'parcela00001', 'order_nsu' => $n7, 'transaction_nsu' => 'ffff-1']);
$x = $lista()['ffff-1'];
$ok($x['tipo'] === 'cobranca' && $x['conferir'] === '' && $x['valor'] === 12345, 'link de cobrança da equipe dá baixa');

// um pagamento de antes da regra (arquivo antigo, sem anotação)
file_put_contents("$d/previas/pagamentos/velho-1.json.feito", json_encode(['codigo' => 'kitaluno01']));
$pagar('velho-1', 'x-velho', 50000);
$ok($post('pago.php', ['c' => 'kitaluno02', 'p' => $n2, 'order_nsu' => 'x-velho', 'transaction_nsu' => 'velho-1'])[1]['pago'] === false, 'comprovante antigo, já usado, também não serve de novo');

// ——— fotos a mais ———
$entrega = function ($c, $pedidos, $mais = []) use ($d) {
  @mkdir("$d/entregas/$c", 0700, true);
  file_put_contents("$d/entregas/$c/entrega.json", json_encode(['codigo' => $c, 'senha' => '1234', 'cliente' => 'Cliente Exemplo', 'expira' => '2099-01-01', 'incluidas' => 0, 'preco' => 1000, 'fotos' => [['id' => 'a1', 'nome' => '1.jpg', 'bytes' => 1], ['id' => 'b2', 'nome' => '2.jpg', 'bytes' => 1]], 'pedidos' => $pedidos] + $mais));
};
$ler = fn($c) => json_decode(file_get_contents("$d/entregas/$c/entrega.json"), true);
$entrega('fotos0000001', [['nsu' => 'fotos0000001-f1', 'ids' => ['a1'], 'valor' => 1000]]);
$entrega('fotos0000002', [['nsu' => 'fotos0000002-f1', 'ids' => ['a1', 'b2'], 'valor' => 2000], ['nsu' => 'fotos0000002-f2', 'ids' => ['a1'], 'valor' => 1000]]);
$post('fotos-pago.php', ['c' => 'fotos0000001', 'order_nsu' => $n, 'transaction_nsu' => 'aaaa-1', 'p' => 'fotos0000001-f1']);
$ok(empty($ler('fotos0000001')['compradas']), 'o comprovante do kit não libera fotos a mais');
$pagar('gggg-1', 'fotos0000001-f1', 1000);
$r = $post('fotos-pago.php', ['order_nsu' => 'fotos0000001-f1', 'transaction_nsu' => 'gggg-1']);
$ok($r[1]['pago'] === true && $ler('fotos0000001')['compradas'] === ['a1'], 'foto a mais paga é liberada');
$post('fotos-pago.php', ['c' => 'fotos0000002', 'p' => 'fotos0000002-f2', 'order_nsu' => 'fotos0000001-f1', 'transaction_nsu' => 'gggg-1']);
$pagar('hhhh-1', 'num-infinite', 1000);
$post('fotos-pago.php', ['c' => 'fotos0000002', 'p' => 'fotos0000002-f1', 'order_nsu' => 'num-infinite', 'transaction_nsu' => 'hhhh-1']);
$ok(empty($ler('fotos0000002')['compradas']), 'comprovante de outra entrega, ou menor que o pedido, não libera fotos');
$ok($lista()['hhhh-1']['conferir'] === 'valor' && $lista()['hhhh-1']['tipo'] === 'fotos', 'e o pagamento menor vai para conferir');
$post('pago.php', ['c' => 'kitaluno02', 'p' => $n2, 'order_nsu' => 'fotos0000001-f1', 'transaction_nsu' => 'gggg-1']);
$ok(!isset($lista()['gggg-1']), 'o comprovante das fotos não paga um kit');
$pagar('iiii-1', 'num-infinite-2', 2000);
$m = curl_multi_init();
$cs = [];
foreach (['fotos0000002-f1', 'fotos0000002-f1', 'fotos0000002-f2', 'fotos0000002-f2'] as $p) {
  $q = curl_init("$base/previas-api/fotos-pago.php");
  curl_setopt_array($q, [CURLOPT_RETURNTRANSFER => true, CURLOPT_POSTFIELDS => ['c' => 'fotos0000002', 'p' => $p, 'order_nsu' => 'num-infinite-2', 'transaction_nsu' => 'iiii-1']]);
  curl_multi_add_handle($m, $q);
  $cs[] = $q;
}
do { curl_multi_exec($m, $vivos); curl_multi_select($m); } while ($vivos);
$ok(count(array_filter($ler('fotos0000002')['pedidos'], fn($p) => !empty($p['pagoEm']))) === 1, 'quatro avisos ao mesmo tempo: o pagamento vale para um pedido só');
$limite = 0;
for ($i = 0; $i < 42; $i++) $limite = $post('pagar.php', ['c' => 'kitaluno09', 'forma' => 'pix', 'kit' => 'pr'])[0];
$ok($limite === 429, 'botão de pagar tem limite por aluno no dia');

proc_terminate($srv);
$e = (string) file_get_contents("$d/erros.txt");
$ok(!preg_match('/PHP (Warning|Fatal|Notice|Deprecated)/', $e), 'nenhum aviso de erro do PHP');
if ($erros) echo implode("\n", array_slice(preg_grep('/PHP /', explode("\n", $e)), 0, 8)) . "\n";
exec('rm -rf ' . escapeshellarg($d));
echo $erros ? "$erros falha(s)\n" : "Tudo certo\n";
exit($erros ? 1 : 0);
