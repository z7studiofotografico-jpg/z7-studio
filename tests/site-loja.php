<?php
// Teste da loja de fotos impressas (rode: php tests/site-loja.php). Falha = sai com erro.
// Sobe a página de fotos e a API de verdade num servidor local, com a InfinitePay e o login de mentira.
// ABERTO=1 deixa o servidor no ar para abrir no navegador (mostra o endereço, o código e a senha).
$S = __DIR__ . '/../site/publico';
$d = sys_get_temp_dir() . '/z7-loja-' . getmypid();
foreach (["$d/previas-api", "$d/fotos"] as $p) mkdir($p, 0700, true);
foreach (glob("$S/previas-api/*.php") as $f) copy($f, "$d/previas-api/" . basename($f));
foreach (glob("$S/fotos/*") as $f) copy($f, "$d/fotos/" . basename($f));
$porta = (int) (getenv('PORTA') ?: 9800 + getmypid() % 180);
$base = "http://127.0.0.1:$porta";
file_put_contents("$d/previas-api/segredo.php", "<?php\ndefine('Z7_API_INFINITE', '$base/infinite.php');\n");
// login de mentira: só o crachá "admin" entra
$comum = file_get_contents("$S/previas-api/comum.php");
file_put_contents("$d/previas-api/comum.php", str_replace("function z7_exigir(\$nivel) {", "function z7_exigir(\$nivel) {\n  if ((\$_SERVER['HTTP_AUTHORIZATION'] ?? '') === 'Bearer admin') return;", $comum));
file_put_contents("$d/infinite.php", '<?php
$j = json_decode(file_get_contents("php://input"), true);
header("Content-Type: application/json");
if ($_SERVER["PATH_INFO"] === "/links") {
  file_put_contents(__DIR__ . "/link.json", json_encode($j));
  if (is_file(__DIR__ . "/fora")) { http_response_code(500); exit("{}"); }
  $nossa = str_replace("https://z7studio.com.br", "http://" . $_SERVER["HTTP_HOST"], $j["redirect_url"]);
  exit(json_encode(["url" => $nossa . "&order_nsu=" . $j["order_nsu"] . "&transaction_nsu=T" . $j["order_nsu"] . "&slug=s"]));
}
$p = json_decode((string) @file_get_contents(__DIR__ . "/pagos.json"), true) ?: [];
$t = $j["transaction_nsu"];
if (is_file(__DIR__ . "/paga-tudo")) $p[$t] = json_decode(file_get_contents(__DIR__ . "/link.json"), true)["items"][0]["price"];
echo json_encode(isset($p[$t]) ? ["success" => true, "paid" => true, "amount" => $p[$t], "paid_amount" => $p[$t], "capture_method" => "pix"] : ["success" => true, "paid" => false]);');
$srv = proc_open([PHP_BINARY, '-d', 'upload_max_filesize=60M', '-d', 'post_max_size=70M', '-S', "127.0.0.1:$porta", '-t', $d], [1 => ['file', '/dev/null', 'w'], 2 => ['file', "$d/erros.txt", 'w']], $tubos, null, ['PHP_CLI_SERVER_WORKERS' => '4'] + getenv());
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $porta); $i++) usleep(100000);

$post = function ($arq, $campos, $admin = false, $cru = false) use ($base) {
  $c = curl_init("$base/previas-api/$arq.php");
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_POSTFIELDS => $campos, CURLOPT_HTTPHEADER => $admin ? ['Authorization: Bearer admin'] : []]);
  $r = curl_exec($c);
  $st = curl_getinfo($c, CURLINFO_HTTP_CODE);
  return [$st, $cru ? $r : json_decode($r, true)];
};
$app = fn($campos) => $post('entrega', $campos, true)[1];
$erros = 0;
$ok = function ($certo, $nome) use (&$erros) {
  echo $certo ? "  ✓ $nome\n" : "  ✗ $nome\n";
  if (!$certo) $erros++;
};
$foto = function ($w, $h) use ($d) {
  $im = imagecreatetruecolor($w, $h);
  imagefill($im, 0, 0, imagecolorallocate($im, 90, 120, 160));
  imagejpeg($im, "$d/tmp-$w-$h.jpg", 60);
  return "$d/tmp-$w-$h.jpg";
};
$entrega = function ($ref, $regras, $fotos) use ($app, $foto) {
  $e = $app(['acao' => 'criar', 'ref' => $ref, 'cliente' => 'Cliente Exemplo - Ensaio', 'tel' => '21900000000', 'tipo' => 'do ensaio'] + $regras);
  foreach ($fotos as $n => [$w, $h]) {
    if (is_string($w)) [$o, $v] = [$w, $h];
    else [$o, $v] = [$foto($w, $h), $foto((int) ($w / 5), (int) ($h / 5))];
    $e = $app(['acao' => 'foto', 'codigo' => $e['codigo'], 'nome' => 'foto ' . ($n + 1) . '.jpg', 'arquivo' => new CURLFile($o), 'ver' => new CURLFile($v), 'mini' => new CURLFile($v)]);
  }
  return $e;
};
$entrar = fn($e) => $post('fotos', ['c' => $e['codigo'], 's' => $e['senha']])[1];

if (getenv('ABERTO')) {
  $app(['acao' => 'precos', 'precos' => '{"rolo40x60":5500,"rolo50x70":8200,"rolo60x90":12200}']);
  $l = array_map(function ($f) use ($d) {
    imagejpeg(imagescale(imagecreatefromjpeg($f), 1100), $v = "$d/ver-" . basename($f), 85);
    return [$f, $v];
  }, array_slice(glob((getenv('AMOSTRAS') ?: '.') . '/*.jpg'), 0, 4));
  if ($l) $l = array_merge($l, $l);
  touch("$d/paga-tudo");
  foreach (['ensaios/teste', 'repasse/teste'] as $ref) {
    $e = $entrega($ref, ['incluidas' => -1], $l ?: [[4000, 6000], [6000, 4000]]);
    echo "$base/fotos/?c={$e['codigo']} {$e['senha']}\n";
  }
  while (proc_get_status($srv)['running']) sleep(1);
  exit;
}

$e = $entrega('ensaios/abc', ['incluidas' => 2, 'preco' => 1000], [[4000, 6000], [6000, 4000], [800, 1200]]);
$cli = ['c' => $e['codigo']];
$ids = array_column($e['fotos'], 'id');
$ok($entrar($e)['loja'] === null, 'sem preço colocado, a loja não aparece');
[$st] = $post('entrega', ['acao' => 'precos', 'precos' => '{"rolo40x60":1}']);
$ok($st === 401, 'os preços só mudam com o login do administrador');
$app(['acao' => 'precos', 'precos' => '{"rolo40x60":5500,"rolo60x90":12200,"rolo30x40":900,"outro":100}']);
$x = $entrar($e);
$ok($x['loja'] === ['rolo40x60' => 5500, 'rolo60x90' => 12200], 'só aparecem os tamanhos da loja que têm preço (30×40 fica de fora)');
$ok($x['fotos'][0]['m'] === [4000, 6000], 'a página sabe o tamanho real da foto, para conferir a nitidez');
$cli['p'] = $x['passe'];
$f = $entrega('repasse/abc', ['incluidas' => -1], [[4000, 6000]]);
$xf = $entrar($f);
$ok($xf['loja'] === null && !isset($xf['fotos'][0]['m']), 'a família da formatura não recebe a loja nem os preços');
$item = ['foto' => $ids[0], 'tam' => 'rolo40x60', 'x' => 0, 'y' => 0, 'w' => 1, 'h' => 1, 'qtd' => 2, 'preco' => 1, 'borda' => 'sem', 'texto' => ' Ana <b>2026</b> '];
$pedir = fn($itens, $mais = []) => $post('fotos', $mais + $cli + ['acao' => 'imprimir', 'itens' => json_encode($itens), 'forma' => 'pix']);
[$st] = $post('fotos', ['acao' => 'imprimir', 'c' => $f['codigo'], 'p' => $xf['passe'], 'itens' => json_encode([['foto' => $f['fotos'][0]['id']] + $item])]);
$ok($st === 409, 'nem mandando direto a formatura consegue comprar');
$ok($pedir([$item])[0] === 409, 'antes de escolher as fotos incluídas não imprime');
$post('fotos', $cli + ['acao' => 'escolher', 'ids' => "$ids[0],$ids[2]"]);
$ok($pedir([$item], ['p' => 'errado'])[0] === 403, 'sem a senha não compra');
$ok($pedir([['foto' => $ids[1]] + $item])[0] === 409, 'foto não liberada não imprime');
$ok($pedir([['foto' => $ids[2]] + $item])[0] === 409, 'foto pequena demais para o tamanho é recusada');
$ok($pedir([['w' => 0.2, 'h' => 0.2] + $item])[0] === 409, 'aproximar demais também é recusado');
$ok($pedir([['tam' => 'rolo50x70'] + $item])[0] === 409 && $pedir([])[0] === 409, 'tamanho sem preço e sacola vazia são recusados');
touch("$d/fora");
$ok($pedir([$item])[0] === 502 && !glob("$d/entregas/_impressos/*"), 'pagamento fora do ar: avisa e não deixa pedido pela metade');
unlink("$d/fora");
[$st, $r] = $pedir([$item, ['tam' => 'rolo60x90', 'qtd' => 1] + $item]);
$link = json_decode(file_get_contents("$d/link.json"), true);
$ok($st === 200 && $link['items'][0]['price'] === 2 * 5500 + 12200, 'quem faz a conta é o site, não o celular');
$ok($app(['acao' => 'impressos'])['pedidos'] === [], 'sem pagar não entra na fila');
$nsu = $link['order_nsu'];
$pagou = fn($n, $t) => $post('fotos-pago', ['c' => $e['codigo'], 'order_nsu' => $n, 'transaction_nsu' => $t])[1];
$ok($pagou($nsu, 'T1') === ['pago' => false], 'o aviso é conferido com a InfinitePay');
file_put_contents("$d/pagos.json", json_encode(['T1' => 23200, 'T2' => 5500, 'T3' => 1000]));
$ok($pagou($nsu, 'T1') === ['pago' => true, 'impressao' => true] && $pagou($nsu, 'T1')['pago'], 'pago; o aviso repetido não atrapalha');
$l = $app(['acao' => 'impressos'])['pedidos'];
$ok(count($l) === 1 && $l[0]['valorPago'] === 23200 && $l[0]['tel'] === '21900000000' && $l[0]['ref'] === 'ensaios/abc', 'o pedido pago aparece para o app uma vez só');
$ok($l[0]['itens'][0]['borda'] === 'sem' && $l[0]['itens'][1]['borda'] === 'branca' && $l[0]['itens'][0]['texto'] === 'Ana 2026', 'o 60 sai sempre com borda branca; o texto vem limpo');
$ok(count($entrar($e)['liberadas']) === 2, 'comprar impressão não libera foto para baixar');
// a InfinitePay às vezes devolve o número dela: acha pelo valor exato, sem confundir com as fotos para baixar
$pedir([['qtd' => 1] + $item]);
$post('fotos', $cli + ['acao' => 'comprar', 'ids' => $ids[1], 'forma' => 'pix']);
$ok($pagou('numero-deles', 'T3') === ['pago' => true] && count($entrar($e)['liberadas']) === 3, 'a foto a mais continua sendo liberada');
$ok(($pagou('numero-deles', 'T2')['impressao'] ?? false) && count($app(['acao' => 'impressos'])['pedidos']) === 2, 'a impressão entra na fila mesmo com o número trocado');
// as fotos saem do site, o pedido fica
$app(['acao' => 'apagar', 'codigo' => $e['codigo']]);
$alta = $post('entrega', ['acao' => 'impressoFoto', 'nsu' => $nsu, 'foto' => $ids[0]], true, true);
$ok($alta[0] === 200 && getimagesizefromstring($alta[1])[0] === 4000, 'a foto em alta do pedido continua, mesmo depois que a entrega acaba');
$ok($post('entrega', ['acao' => 'impressoFoto', 'nsu' => $nsu, 'foto' => $ids[0]])[0] === 401, 'e só o administrador baixa');
$app(['acao' => 'impressoEntregue', 'nsu' => $nsu]);
$ok(count($app(['acao' => 'impressos'])['pedidos']) === 1 && !glob("$d/entregas/_impressos/{$nsu}_*"), 'entregue: sai da lista e a cópia da foto é apagada');
// "Já entregue" (Central de Entregas): sai do aviso de lembrar, o link do cliente continua e dá para desfazer
$z = $entrega('ensaios/mao', ['dias' => 2], [[600, 800]]);
$lembra = fn() => in_array($z['codigo'], array_column($app(['acao' => 'lista'])['lembrar'], 'codigo'), true);
$antes = $lembra();
$m = $app(['acao' => 'entregue', 'codigo' => $z['codigo']]);
$ok($antes && !$lembra() && $m['relatorio']['entregueEm'] && $m['expira'] === $z['expira'], 'já entregue: sai do lembrar e o prazo não muda');
$ok(count($entrar($z)['liberadas'] ?? []) === 1, 'o cliente ainda entra e baixa');
$ok($app(['acao' => 'naoEntregue', 'codigo' => $z['codigo']])['relatorio']['entregueEm'] === '' && $lembra(), 'desfazer volta para a espera');
$ok($post('entrega', ['acao' => 'entregue', 'codigo' => $z['codigo']])[0] === 401, 'só o administrador marca');
$ruins = preg_grep('/PHP (Warning|Notice|Fatal|Deprecated)/', file("$d/erros.txt"));
$ok(!$ruins, 'sem avisos do PHP ' . implode('', array_slice($ruins, 0, 3)));
proc_terminate($srv);
echo $erros ? "\n$erros falha(s)\n" : "\nTudo certo ✅\n";
exit($erros ? 1 : 0);
