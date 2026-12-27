<?php
// Z7 Studio · entrega das fotos pelo site: o lado do cliente (a página z7studio.com.br/fotos/?c=<código>).
// POST c, s (senha de 4 números)                  → as fotos, as regras e o que ele já escolheu/comprou/baixou
// POST acao=escolher c, p (passe), ids             → guarda as fotos grátis (as primeiras, até o limite)
// POST acao=comprar  c, p, ids, forma (pix|cartao) → o link de pagamento das fotos a mais (InfinitePay)
// POST acao=imprimir c, p, itens (JSON), forma     → o link de pagamento das fotos impressas (loja, só ensaio)
// POST acao=recebi   c, p                          → "Recebi minhas fotos" (o prazo vira os dias depois de baixar)
// GET  c, p, f (id), v (t|v|o)[, dl=1]             → a foto (t = miniatura, v = para ver, o = em alta: só as liberadas)
// GET  c, p, zip=1                                 → as fotos liberadas em alta num ZIP (sem compactar: sai na hora)
// q = mae | pai diz de quem é o link (sem q = o aluno): o app mostra quem abriu e quem baixou
// Senha errada 8 vezes em 15 minutos: espera 15 minutos (ninguém acha a senha tentando).
require_once __DIR__ . '/comum.php';
require_once __DIR__ . '/entrega-comum.php';
require_once __DIR__ . '/loja-comum.php';
header('X-Robots-Tag: noindex, nofollow');

$c = (string) ($_REQUEST['c'] ?? '');
$e = ze_codigo_ok($c) ? ze_ler($c) : null;
if (!$e || ze_vencida($e)) z7_resposta(404, ['erro' => 'Este link não está mais no ar. Fale com o estúdio pelo WhatsApp.']);
$dir = ze_pasta($c);
$q = ze_quem($e, (string) ($_REQUEST['q'] ?? '')); // de quem é este link (aluno, mae ou pai)
$ids_post = function () use (&$e) {
  $todas = array_flip(array_map(fn($f) => $f['id'], $e['fotos'] ?? []));
  $ids = array_values(array_unique(array_filter(explode(',', preg_replace('/[^a-f0-9,]/', '', (string) ($_POST['ids'] ?? ''))))));
  return array_values(array_filter($ids, fn($id) => isset($todas[$id])));
};
// para onde o pagamento volta e quem recebe o aviso dele
$volta = 'https://z7studio.com.br/fotos/?c=' . $c . ($q === 'mae' || $q === 'pai' ? '&q=' . $q : '') . '&pago=1';
$aviso = 'https://z7studio.com.br/previas-api/fotos-pago.php?c=' . $c;
// o que a página precisa saber
$estado = function ($e) use ($q, $dir) {
  $p = $q === '' ? $e : $e['pessoas'][$q] ?? $e;
  $nome = trim((string) ($e['cliente'] ?? '')); // o nome completo cadastrado, para o estúdio saber de quem é a entrega
  $lib = ze_liberadas($e);
  $bonito = fn($n) => mb_convert_case(mb_strtolower($n), MB_CASE_TITLE);
  $outro = $q === 'mae' || $q === 'pai';
  $loja = zl_aberta($e);
  return [
    'loja' => $loja ? zl_precos() : null, // tamanho => centavos; null = sem loja (formatura, ou nenhum preço colocado)
    'nome' => $bonito($outro ? trim((string) ($p['nome'] ?? '')) : $nome),
    'de' => $outro ? $bonito($nome) : '', // a mãe e o pai veem de quem são as fotos
    'outros' => count(ze_esperados($e)) > 1,
    'tipo' => (string) ($e['tipo'] ?? ''),
    'expira' => $e['expira'],
    'passe' => ze_passe($e),
    'incluidas' => ze_livre($e) ? -1 : (int) ($e['incluidas'] ?? 0),
    'preco' => (int) ($e['preco'] ?? 0),
    'depois' => (int) ($e['depois'] ?? 3),
    'escolher' => ze_falta_escolher($e),
    'liberadas' => $lib,
    'baixadas' => array_keys($p['baixadas'] ?? []),
    'recebido' => !empty($p['recebidoEm']),
    'avaliacao' => (string) ($e['avaliacao'] ?? ''),
    'fotos' => array_map(fn($f) => ['id' => $f['id'], 'nome' => $f['nome'], 'bytes' => $f['bytes']] + ($loja ? ['m' => zl_medida($dir, $f)] : []), $e['fotos'] ?? []),
    'bytes' => ze_bytes($e, $lib),
  ];
};

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
  $acao = (string) ($_POST['acao'] ?? '');
  if ($acao === '') {
    $agora = time();
    $recentes = array_values(array_filter($e['tentativas'] ?? [], fn($t) => $t > $agora - 900));
    if (count($recentes) >= 8) z7_resposta(429, ['erro' => 'Muitas tentativas. Espere 15 minutos e tente de novo.']);
    $s = preg_replace('/\D/', '', (string) ($_POST['s'] ?? ''));
    if (!hash_equals((string) $e['senha'], $s)) {
      ze_mudar($c, function ($j) use ($recentes, $agora) {
        $j['tentativas'] = array_merge($recentes, [$agora]);
        return $j;
      });
      z7_resposta(403, ['erro' => 'Senha errada. Confira a senha que mandamos no WhatsApp.']);
    }
    $e = ze_mudar($c, function ($j) use ($q) {
      $j['acessos'] = (int) ($j['acessos'] ?? 0) + 1;
      $j['ultimoAcesso'] = date('c');
      if ($q !== '' && isset($j['pessoas'][$q])) {
        $j['pessoas'][$q]['acessos'] = (int) ($j['pessoas'][$q]['acessos'] ?? 0) + 1;
        $j['pessoas'][$q]['ultimoAcesso'] = date('c');
      }
      $j['tentativas'] = [];
      return $j;
    });
    z7_resposta(200, $estado($e));
  }
  if (!hash_equals(ze_passe($e), (string) ($_POST['p'] ?? ''))) z7_resposta(403, ['erro' => 'Digite a senha de novo.']);

  if ($acao === 'escolher') {
    if (!ze_falta_escolher($e)) z7_resposta(409, ['erro' => 'Você já escolheu suas fotos.']);
    $ids = $ids_post();
    $n = (int) $e['incluidas'];
    if (!$ids) z7_resposta(400, ['erro' => 'Escolha pelo menos uma foto.']);
    $gratis = array_slice($ids, 0, $n);
    $e = ze_mudar($c, function ($j) use ($gratis) {
      $j['escolhidas'] = $gratis;
      $j['escolheuEm'] = date('c');
      return $j;
    });
    z7_resposta(200, $estado($e) + ['extras' => array_values(array_slice($ids, $n))]);
  }

  if ($acao === 'comprar') {
    require_once __DIR__ . '/pagamento-comum.php';
    if ((int) ($e['preco'] ?? 0) < 100) z7_resposta(409, ['erro' => 'Estas fotos não estão à venda. Fale com o estúdio pelo WhatsApp.']);
    if (ze_falta_escolher($e)) z7_resposta(409, ['erro' => 'Escolha primeiro as fotos que já estão incluídas.']);
    $ids = array_values(array_diff($ids_post(), ze_liberadas($e)));
    if (!$ids) z7_resposta(400, ['erro' => 'Escolha as fotos que quer comprar.']);
    $forma = ($_POST['forma'] ?? '') === 'cartao' ? 'cartao' : 'pix';
    $valor = count($ids) * (int) $e['preco'];
    $nsu = z7_nsu_novo($c, 'f' . ($forma === 'pix' ? 'px' : ''));
    $desc = count($ids) . ' foto' . (count($ids) > 1 ? 's' : '') . ' a mais · ' . ($e['cliente'] ?? '');
    $url = z7_link_infinite($nsu, $valor, $desc, $forma, "$volta&p=$nsu", "$aviso&p=$nsu");
    if ($url === '') z7_resposta(502, ['erro' => 'Não consegui abrir o pagamento agora. Tente de novo em instantes ou chame a gente no WhatsApp.']);
    ze_mudar($c, function ($j) use ($nsu, $ids, $valor, $forma) {
      $j['pedidos'][] = ['nsu' => $nsu, 'ids' => $ids, 'valor' => $valor, 'forma' => $forma, 'criado' => date('c')];
      return $j;
    });
    z7_resposta(200, ['url' => $url]);
  }

  // loja de fotos impressas: confere tudo de novo aqui (foto, tamanho, nitidez e preço) e abre o pagamento
  if ($acao === 'imprimir') {
    require_once __DIR__ . '/pagamento-comum.php';
    if (!zl_aberta($e)) z7_resposta(409, ['erro' => 'A impressão não está disponível agora. Fale com o estúdio pelo WhatsApp.']);
    if (ze_falta_escolher($e)) z7_resposta(409, ['erro' => 'Escolha primeiro as fotos que já estão incluídas.']);
    if (count(array_filter(zl_todos($c), fn($p) => empty($p['pagoEm']))) >= 20)
      z7_resposta(429, ['erro' => 'Há muitos pedidos sem pagamento. Fale com o estúdio pelo WhatsApp.']);
    $itens = zl_conferir($e, json_decode((string) ($_POST['itens'] ?? ''), true));
    if (is_string($itens)) z7_resposta(409, ['erro' => $itens]);
    $forma = ($_POST['forma'] ?? '') === 'cartao' ? 'cartao' : 'pix';
    $nsu = $c . '-i' . ($forma === 'pix' ? 'px' : '') . base_convert((string) time(), 10, 36) . bin2hex(random_bytes(2));
    $p = zl_criar($e, $q, $itens, $forma, $nsu);
    if (!$p) z7_resposta(500, ['erro' => 'O site não conseguiu guardar o pedido. Tente de novo em instantes.']);
    $n = array_sum(array_column($itens, 'qtd'));
    $desc = $n . ' foto' . ($n > 1 ? 's impressas' : ' impressa') . ' · ' . ($e['cliente'] ?? '');
    $url = z7_link_infinite($nsu, $p['valor'], $desc, $forma, "$volta&p=$nsu", "$aviso&p=$nsu");
    if ($url === '') {
      zl_apagar_fotos($p);
      @unlink(zl_pasta() . "/$nsu.json");
      z7_resposta(502, ['erro' => 'Não consegui abrir o pagamento agora. Tente de novo em instantes ou chame a gente no WhatsApp.']);
    }
    z7_resposta(200, ['url' => $url]);
  }

  if ($acao === 'recebi') {
    $e = ze_mudar($c, function ($j) use ($q) {
      if ($q !== '' && isset($j['pessoas'][$q])) {
        if (empty($j['pessoas'][$q]['recebidoEm'])) $j['pessoas'][$q]['recebidoEm'] = date('c');
        ze_conferir_baixou($j); // o prazo só encurta quando todos já tiverem baixado
      } elseif (empty($j['recebidoEm'])) {
        $j['recebidoEm'] = date('c');
        $j['expira'] = min($j['expira'], ze_mais_dias($j['depois'] ?? 3));
      }
      return $j;
    });
    z7_resposta(200, $estado($e));
  }
  z7_resposta(400, ['erro' => 'Ação desconhecida.']);
}

if (!hash_equals(ze_passe($e), (string) ($_GET['p'] ?? ''))) z7_resposta(403, ['erro' => 'Digite a senha de novo.']);
@set_time_limit(0);
while (ob_get_level()) ob_end_clean();
$liberadas = array_flip(ze_liberadas($e));

// as fotos liberadas num ZIP "guardado" (sem compactar: JPG não diminui, e assim o download começa na hora)
if (isset($_GET['zip'])) {
  $lista = [];
  $usados = [];
  foreach ($e['fotos'] ?? [] as $f) {
    if (!isset($liberadas[$f['id']])) continue;
    $p = "$dir/o/{$f['id']}." . ($f['ext'] ?? 'jpg');
    if (!is_file($p)) continue;
    $n = $f['nome'];
    $k = 2;
    while (isset($usados[strtolower($n)])) {
      $n = preg_replace('/(\.[^.]*)?$/', " ($k)$1", $f['nome'], 1);
      $k++;
    }
    $usados[strtolower($n)] = 1;
    $lista[] = ['id' => $f['id'], 'p' => $p, 'n' => $n, 'tam' => filesize($p), 'crc' => hexdec(hash_file('crc32b', $p))];
  }
  if (!$lista) z7_resposta(404, ['erro' => 'Nenhuma foto liberada para baixar.']);
  $total = 22;
  foreach ($lista as $x) $total += 30 + 46 + 2 * strlen($x['n']) + $x['tam'];
  ze_mudar($c, function ($j) use ($lista, $q) {
    ze_marcar_baixadas($j, array_column($lista, 'id'), $q);
    return $j;
  });
  $quando = getdate();
  $hora = ($quando['hours'] << 11) | ($quando['minutes'] << 5) | intdiv($quando['seconds'], 2);
  $data = (($quando['year'] - 1980) << 9) | ($quando['mon'] << 5) | $quando['mday'];
  header('Content-Type: application/zip');
  header('Content-Disposition: attachment; filename="Fotos Z7 Studio.zip"');
  header('Content-Length: ' . $total);
  header('Cache-Control: no-store');
  $pos = 0;
  $central = '';
  foreach ($lista as $x) {
    $cab = pack('VvvvvvVVVvv', 0x04034b50, 20, 0x0800, 0, $hora, $data, $x['crc'], $x['tam'], $x['tam'], strlen($x['n']), 0) . $x['n'];
    echo $cab;
    readfile($x['p']);
    flush();
    $central .= pack('VvvvvvvVVVvvvvvVV', 0x02014b50, 20, 20, 0x0800, 0, $hora, $data, $x['crc'], $x['tam'], $x['tam'], strlen($x['n']), 0, 0, 0, 0, 0, $pos) . $x['n'];
    $pos += strlen($cab) + $x['tam'];
  }
  echo $central;
  echo pack('VvvvvVVv', 0x06054b50, 0, 0, count($lista), count($lista), strlen($central), $pos, 0);
  exit;
}

$id = preg_replace('/[^a-f0-9]/', '', (string) ($_GET['f'] ?? ''));
$foto = null;
foreach ($e['fotos'] ?? [] as $f) if ($f['id'] === $id) $foto = $f;
if (!$foto) z7_resposta(404, ['erro' => 'Foto não encontrada.']);
$v = in_array($_GET['v'] ?? '', ['t', 'v', 'o'], true) ? $_GET['v'] : 't';
if ($v === 'o' && !isset($liberadas[$id])) z7_resposta(402, ['erro' => 'Esta foto ainda não foi liberada.']);
$ext = $v === 'o' ? ($foto['ext'] ?? 'jpg') : 'jpg';
$p = "$dir/$v/$id.$ext";
if (!is_file($p)) z7_resposta(404, ['erro' => 'Foto não encontrada.']);
if ($v === 'o')
  ze_mudar($c, function ($j) use ($id, $q) {
    ze_marcar_baixadas($j, [$id], $q);
    return $j;
  });
header('Content-Type: ' . ($ext === 'png' ? 'image/png' : 'image/jpeg'));
header('Content-Length: ' . filesize($p));
header('Cache-Control: private, max-age=86400');
if (isset($_GET['dl'])) header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($foto['nome']));
readfile($p);
