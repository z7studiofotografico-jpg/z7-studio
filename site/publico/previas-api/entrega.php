<?php
// Z7 Studio · entrega das fotos pelo site: o lado do app (só o administrador).
// POST acao=criar   ref, cliente, tel, tipo, avaliacao, incluidas, preco (centavos), dias, depois → a entrega nova
// (criar também aceita pessoas = JSON {aluno, mae, pai: {nome, tel}})
// POST acao=enviado codigo, q (aluno|mae|pai), pessoas → mandou o link para essa pessoa (grava também nomes e telefones)
// POST acao=foto    codigo + arquivo (em alta, JPG/PNG até 60 MB), ver (JPG 1600 px), mini (JPG pequeno)
// POST acao=ver     codigo                         → fotos, regras, prazo e o relatório (escolheu, comprou, baixou)
// POST acao=regras  codigo, incluidas, preco, dias, depois → muda as regras
// POST acao=tirar   codigo, id                     → tira uma foto
// POST acao=renovar codigo                         → o prazo volta a contar a partir de hoje
// POST acao=destravar codigo                       → o cliente pode escolher as fotos grátis de novo
// POST acao=entregue | naoEntregue codigo          → o admin marca (ou desfaz) que já entregou; o link continua valendo
// POST acao=apagar  codigo                         → apaga as fotos (o relatório fica)
// POST acao=historico codigo                       → o relatório, mesmo depois de apagada
// POST acao=lista                                  → o que mudou desde a última vez que o app olhou + quem lembrar hoje
// POST acao=visto   codigo, versao                 → o app já guardou essa versão do relatório
// POST acao=precos  precos (JSON tamanho => centavos) → os preços da loja de fotos impressas
// POST acao=impressos                              → os pedidos da loja pagos e ainda não entregues
// POST acao=impressoFoto nsu, foto                 → a foto em alta de um pedido
// POST acao=impressoEntregue nsu                   → entregue: sai da lista e a cópia da foto é apagada
// POST acao=todas   [dias]                         → todas as entregas dos últimos dias (Central de Entregas)
require __DIR__ . '/comum.php';
require __DIR__ . '/entrega-comum.php';
require __DIR__ . '/loja-comum.php';
z7_cors();
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') z7_resposta(405, ['erro' => 'Use POST.']);
z7_exigir('admin');
ze_proteger();
ze_limpar();

$acao = (string) ($_POST['acao'] ?? '');
$codigo = (string) ($_POST['codigo'] ?? '');
$txt = fn($k, $max) => mb_substr(trim(strip_tags((string) ($_POST[$k] ?? ''))), 0, $max);
$hist = fn($c) => ze_codigo_ok($c) ? json_decode((string) @file_get_contents(ze_raiz() . "/_historico/$c.json"), true) : null;

if ($acao === 'criar') {
  do {
    $codigo = ze_novo_codigo();
  } while (is_dir(ze_pasta($codigo)) || is_file(ze_raiz() . "/_historico/$codigo.json"));
  $dir = ze_pasta($codigo);
  foreach (['', '/o', '/v', '/t'] as $s) mkdir($dir . $s, 0755, true);
  $av = $txt('avaliacao', 300);
  $e = array_merge(['incluidas' => -1, 'preco' => 0, 'dias' => 15, 'depois' => 3], ze_regras_post(), [
    'codigo' => $codigo,
    'senha' => sprintf('%04d', random_int(0, 9999)),
    'ref' => preg_replace('/[^A-Za-z0-9_\/-]/', '', (string) ($_POST['ref'] ?? '')),
    'cliente' => $txt('cliente', 80),
    'tel' => preg_replace('/\D/', '', (string) ($_POST['tel'] ?? '')),
    'tipo' => $txt('tipo', 40),
    'avaliacao' => preg_match('#^https://#', $av) ? $av : '',
    'criada' => date('c'),
    'fotos' => [],
    'acessos' => 0,
    'tentativas' => [],
    'versao' => 1,
  ]);
  $e['expira'] = ze_mais_dias($e['dias']);
  ze_por_pessoas($e, json_decode((string) ($_POST['pessoas'] ?? ''), true));
  ze_gravar_json($dir . '/entrega.json', $e);
  ze_registrar($e);
  z7_resposta(200, ze_resumo($e));
}

if ($acao === 'lista') {
  // o relatório de cada entrega que mudou desde que o app guardou (assim o app só grava o que mudou)
  $mudou = [];
  $lembrar = [];
  foreach (glob(ze_raiz() . '/_historico/*.json') ?: [] as $f) {
    $h = json_decode((string) file_get_contents($f), true);
    if (!is_array($h) || empty($h['codigo'])) continue;
    $visto = (int) @file_get_contents(substr($f, 0, -5) . '.app');
    if ((int) ($h['versao'] ?? 0) > $visto) $mudou[] = $h;
    // lembrar: ainda no site, não baixou nem disse que recebeu, e sai em até 3 dias
    if (empty($h['apagadaEm']) && empty($h['baixouTudoEm']) && empty($h['recebidoEm']) && empty($h['entregueEm']) && $h['expira'] <= ze_mais_dias(3) && $h['expira'] >= ze_hoje())
      $lembrar[] = ['codigo' => $h['codigo'], 'ref' => $h['ref'], 'cliente' => $h['cliente'], 'tel' => $h['tel'], 'tipo' => $h['tipo'], 'expira' => $h['expira'], 'acessos' => $h['acessos']];
  }
  z7_resposta(200, ['mudou' => $mudou, 'lembrar' => $lembrar]);
}
// todas as entregas (as no site e as que já saíram), para a Central de Entregas do app; as mais novas primeiro
if ($acao === 'todas') {
  $desde = date('Y-m-d', strtotime('-' . max(30, min(730, (int) ($_POST['dias'] ?? 180))) . ' days'));
  $out = [];
  foreach (glob(ze_raiz() . '/_historico/*.json') ?: [] as $f) {
    $h = json_decode((string) file_get_contents($f), true);
    if (is_array($h) && !empty($h['codigo']) && substr((string) ($h['criada'] ?? ''), 0, 10) >= $desde) $out[] = $h;
  }
  usort($out, fn($a, $b) => strcmp((string) $b['criada'], (string) $a['criada']));
  z7_resposta(200, ['entregas' => $out, 'hoje' => ze_hoje()]);
}
if ($acao === 'visto') {
  if (!ze_codigo_ok($codigo)) z7_resposta(400, ['erro' => 'Código inválido.']);
  file_put_contents(ze_raiz() . "/_historico/$codigo.app", (string) (int) ($_POST['versao'] ?? 0));
  z7_resposta(200, ['ok' => true]);
}
if ($acao === 'historico') {
  $h = $hist($codigo);
  if (!$h) z7_resposta(404, ['erro' => 'Não achei o registro dessa entrega.']);
  z7_resposta(200, $h);
}

if ($acao === 'precos') {
  $p = json_decode((string) ($_POST['precos'] ?? ''), true);
  if (!is_array($p)) z7_resposta(400, ['erro' => 'Preços inválidos.']);
  z7_resposta(200, ['precos' => (object) zl_guardar_precos($p)]);
}
if ($acao === 'impressos') {
  zl_limpar();
  z7_resposta(200, ['pedidos' => array_values(array_filter(zl_todos(), fn($p) => !empty($p['pagoEm']) && empty($p['entregueEm'])))]);
}
if ($acao === 'impressoFoto' || $acao === 'impressoEntregue') {
  $p = zl_ler((string) ($_POST['nsu'] ?? ''));
  if (!$p || empty($p['pagoEm'])) z7_resposta(404, ['erro' => 'Não achei esse pedido da loja.']);
  if ($acao === 'impressoEntregue') {
    zl_mudar($p['nsu'], fn($j) => ['entregueEm' => $j['entregueEm'] ?? date('c')] + $j);
    zl_apagar_fotos($p);
    z7_resposta(200, ['ok' => true]);
  }
  foreach ($p['itens'] as $i) {
    $f = zl_pasta() . "/{$p['nsu']}_{$i['foto']}.{$i['ext']}";
    if ($i['foto'] !== (string) ($_POST['foto'] ?? '') || !is_file($f)) continue;
    header('Content-Type: ' . ($i['ext'] === 'png' ? 'image/png' : 'image/jpeg'));
    header('Content-Length: ' . filesize($f));
    header('Cache-Control: no-store');
    readfile($f);
    exit;
  }
  z7_resposta(404, ['erro' => 'A foto deste pedido não está mais no site.']);
}

$e = ze_ler($codigo);
if (!$e) z7_resposta(404, ['erro' => 'Essa entrega não está mais no site (o prazo acabou ou foi apagada).', 'relatorio' => $hist($codigo)]);
$dir = ze_pasta($codigo);

if ($acao === 'foto') {
  $f = $_FILES['arquivo'] ?? null;
  $v = $_FILES['ver'] ?? null;
  $t = $_FILES['mini'] ?? null;
  foreach ([$f, $v, $t] as $x) if (!$x || ($x['error'] ?? 1) !== UPLOAD_ERR_OK) z7_resposta(400, ['erro' => 'A foto não chegou inteira. Tente de novo.']);
  if ($f['size'] > 60 * 1024 * 1024) z7_resposta(413, ['erro' => 'Foto grande demais (até 60 MB).']);
  if ($v['size'] > 4 * 1024 * 1024 || $t['size'] > 1024 * 1024) z7_resposta(413, ['erro' => 'Cópia de ver grande demais.']);
  $info = @getimagesize($f['tmp_name']);
  if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG], true)) z7_resposta(415, ['erro' => 'Só JPG ou PNG.']);
  foreach ([$v, $t] as $x) {
    $i = @getimagesize($x['tmp_name']);
    if (!$i || $i[2] !== IMAGETYPE_JPEG) z7_resposta(415, ['erro' => 'Cópia de ver inválida.']);
  }
  $ext = $info[2] === IMAGETYPE_PNG ? 'png' : 'jpg';
  $id = bin2hex(random_bytes(5));
  if (
    !move_uploaded_file($f['tmp_name'], "$dir/o/$id.$ext") ||
    !move_uploaded_file($v['tmp_name'], "$dir/v/$id.jpg") ||
    !move_uploaded_file($t['tmp_name'], "$dir/t/$id.jpg")
  )
    z7_resposta(500, ['erro' => 'O site não conseguiu guardar a foto. Tente de novo.']);
  $nome = ze_nome_arquivo($_POST['nome'] ?? $f['name'] ?? 'foto.' . $ext);
  $e = ze_mudar($codigo, function ($j) use ($id, $ext, $nome, $f) {
    $j['fotos'][] = ['id' => $id, 'ext' => $ext, 'nome' => $nome, 'bytes' => (int) $f['size'], 'em' => date('c')];
    return $j;
  });
  z7_resposta(200, ze_resumo($e));
}

if ($acao === 'ver') z7_resposta(200, ze_resumo($e));

if ($acao === 'enviado') {
  $q = (string) ($_POST['q'] ?? '');
  $novas = json_decode((string) ($_POST['pessoas'] ?? ''), true);
  $e = ze_mudar($codigo, function ($j) use ($q, $novas) {
    ze_por_pessoas($j, $novas);
    if (!isset($j['pessoas'][$q])) return $j;
    $p = &$j['pessoas'][$q];
    $p[empty($p['enviadoEm']) ? 'enviadoEm' : 'lembradoEm'] = date('c');
    // os outros já tinham baixado e agora entrou mais alguém: volta o prazo normal para dar tempo
    if (!ze_pronto($p) && (!empty($j['baixouTudoEm']) || !empty($j['recebidoEm']))) {
      $j['baixouTudoEm'] = '';
      $j['recebidoEm'] = '';
      $j['expira'] = max($j['expira'], ze_mais_dias($j['dias'] ?? 15, substr($j['criada'], 0, 10)), ze_mais_dias($j['depois'] ?? 3));
    }
    return $j;
  });
  z7_resposta(200, ze_resumo($e));
}

if ($acao === 'regras') {
  $r = ze_regras_post();
  $e = ze_mudar($codigo, function ($j) use ($r) {
    $j = array_merge($j, $r);
    // o prazo de quem ainda não baixou: a partir do dia em que foi liberada
    if (isset($r['dias']) && empty($j['baixouTudoEm'])) $j['expira'] = max(ze_hoje(), ze_mais_dias($r['dias'], substr($j['criada'], 0, 10)));
    return $j;
  });
  z7_resposta(200, ze_resumo($e));
}

if ($acao === 'tirar') {
  $id = preg_replace('/[^a-f0-9]/', '', (string) ($_POST['id'] ?? ''));
  $e = ze_mudar($codigo, function ($j) use ($id, $dir) {
    $j['fotos'] = array_values(array_filter($j['fotos'] ?? [], function ($x) use ($id, $dir) {
      if ($x['id'] !== $id) return true;
      @unlink("$dir/o/$id." . ($x['ext'] ?? 'jpg'));
      @unlink("$dir/v/$id.jpg");
      @unlink("$dir/t/$id.jpg");
      return false;
    }));
    $j['escolhidas'] = array_values(array_diff($j['escolhidas'] ?? [], [$id]));
    return $j;
  });
  z7_resposta(200, ze_resumo($e));
}

if ($acao === 'renovar') {
  $e = ze_mudar($codigo, function ($j) {
    $j['expira'] = ze_mais_dias(empty($j['baixouTudoEm']) ? $j['dias'] ?? 15 : $j['depois'] ?? 3);
    return $j;
  });
  z7_resposta(200, ze_resumo($e));
}

if ($acao === 'entregue' || $acao === 'naoEntregue') {
  $e = ze_mudar($codigo, fn($j) => ['entregueEm' => $acao === 'entregue' ? date('c') : ''] + $j);
  z7_resposta(200, ze_resumo($e));
}

if ($acao === 'destravar') {
  $e = ze_mudar($codigo, function ($j) {
    $j['escolheuEm'] = '';
    $j['escolhidas'] = [];
    ze_reabrir($j);
    return $j;
  });
  z7_resposta(200, ze_resumo($e));
}

if ($acao === 'apagar') {
  ze_apagar($codigo, 'admin');
  z7_resposta(200, ['ok' => true]);
}

z7_resposta(400, ['erro' => 'Ação desconhecida.']);
