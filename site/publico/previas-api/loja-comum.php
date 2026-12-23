<?php
// Z7 Studio · loja de fotos impressas (23/12/2026). Fica dentro da página de fotos do cliente de ensaio, com senha.
// Só abre para entrega de ensaio (ref "ensaios/…"): a família da formatura não vê a loja nem o preço de foto avulsa.
// Os preços vêm do app ("Tamanhos e preços") e ficam em entregas/.loja.json; quem faz a conta do pedido é o site, nunca
// o celular do cliente. Cada pedido é um arquivo em entregas/_impressos/, com uma cópia das fotos em alta (assim o
// pedido continua inteiro depois que o prazo das fotos acaba). A pasta entregas é fechada pelo .htaccess.
require_once __DIR__ . '/entrega-comum.php';

// tamanho => [largura, altura] em mm, em pé (os mesmos de fotos/arte.js; um teste confere)
const ZL_TAMANHOS = [
  'rolo40x60' => [400, 600],
  'rolo50x60' => [500, 600],
  'rolo50x70' => [500, 700],
  'rolo60x80' => [600, 800],
  'rolo60x90' => [600, 900],
  'rolo60x120' => [600, 1200],
];
const ZL_NITIDEZ_MINIMA = 25; // pontos por cm (a página avisa um pouco antes, em 28)

function zl_pasta() {
  $p = ze_raiz() . '/_impressos';
  if (!is_dir($p)) {
    ze_proteger();
    mkdir($p, 0755, true);
  }
  return $p;
}
function zl_precos() {
  $j = json_decode((string) @file_get_contents(ze_raiz() . '/.loja.json'), true);
  $r = [];
  foreach (ZL_TAMANHOS as $id => $_) if ((int) ($j[$id] ?? 0) >= 100) $r[$id] = (int) $j[$id];
  return $r;
}
function zl_guardar_precos($novos) {
  $r = [];
  foreach (ZL_TAMANHOS as $id => $_) {
    $v = max(0, min(1000000, (int) ($novos[$id] ?? 0)));
    if ($v >= 100) $r[$id] = $v;
  }
  ze_proteger();
  ze_gravar_json(ze_raiz() . '/.loja.json', $r);
  return $r;
}
function zl_aberta($e) {
  return strpos((string) ($e['ref'] ?? ''), 'ensaios/') === 0 && (bool) zl_precos();
}
function zl_nsu_ok($nsu) {
  return is_string($nsu) && preg_match('/^[a-z0-9]{12}-i(px)?[a-z0-9]{5,14}$/', $nsu) === 1;
}
function zl_ler($nsu) {
  if (!zl_nsu_ok($nsu)) return null;
  $j = json_decode((string) @file_get_contents(zl_pasta() . "/$nsu.json"), true);
  return is_array($j) ? $j : null;
}
// muda o pedido com trava (o aviso da InfinitePay e a volta do cliente chegam juntos)
function zl_mudar($nsu, callable $mudar) {
  if (!zl_ler($nsu)) return null;
  $fp = fopen(zl_pasta() . "/$nsu.json", 'r+');
  if (!$fp) return null;
  flock($fp, LOCK_EX);
  $j = $mudar(json_decode((string) stream_get_contents($fp), true) ?: []);
  $txt = json_encode($j, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  rewind($fp);
  ftruncate($fp, 0);
  fwrite($fp, $txt);
  fflush($fp);
  flock($fp, LOCK_UN);
  fclose($fp);
  return $j;
}
// todos os pedidos (ou só os de uma entrega), os mais novos primeiro
function zl_todos($c = '*') {
  $r = [];
  foreach (glob(zl_pasta() . "/$c-i*.json") ?: [] as $f) {
    $j = json_decode((string) file_get_contents($f), true);
    if (is_array($j) && !empty($j['nsu'])) $r[] = $j;
  }
  usort($r, fn($a, $b) => strcmp((string) $b['criado'], (string) $a['criado']));
  return $r;
}
function zl_apagar_fotos($p) {
  foreach (glob(zl_pasta() . '/' . $p['nsu'] . '_*') ?: [] as $f) @unlink($f);
}
// pedido que ninguém pagou em 10 dias sai do site
function zl_limpar() {
  foreach (zl_todos() as $p) {
    if (!empty($p['pagoEm']) || strtotime((string) $p['criado']) > time() - 10 * 86400) continue;
    zl_apagar_fotos($p);
    @unlink(zl_pasta() . '/' . $p['nsu'] . '.json');
  }
}
// largura e altura da foto em alta, do jeito que ela aparece (a cópia de ver já está virada para o lado certo)
function zl_medida($dir, $f) {
  $o = @getimagesize("$dir/o/{$f['id']}." . ($f['ext'] ?? 'jpg'));
  $v = @getimagesize("$dir/v/{$f['id']}.jpg");
  if (!$o) return [0, 0];
  return $v && $v[0] > $v[1] !== $o[0] > $o[1] ? [$o[1], $o[0]] : [$o[0], $o[1]];
}
// confere o que o celular mandou e devolve os itens limpos, com o preço do site. Erro = texto para o cliente.
function zl_conferir($e, $itens) {
  $precos = zl_precos();
  $lib = array_flip(ze_liberadas($e));
  $fotos = [];
  foreach ($e['fotos'] ?? [] as $f) $fotos[$f['id']] = $f;
  if (!is_array($itens) || !$itens || count($itens) > 20) return 'Coloque de 1 a 20 fotos na sacola.';
  $r = [];
  foreach ($itens as $i) {
    $id = is_array($i) ? (string) ($i['foto'] ?? '') : '';
    $tam = is_array($i) ? (string) ($i['tam'] ?? '') : '';
    if (!isset($fotos[$id], $lib[$id])) return 'Uma foto da sacola não está mais no site. Tire e escolha de novo.';
    if (!isset($precos[$tam])) return 'Um tamanho da sacola não está mais à venda. Tire e escolha de novo.';
    $n = [];
    foreach (['x', 'y', 'w', 'h'] as $k) $n[$k] = round(max(0, min(1, (float) ($i[$k] ?? 0))), 5);
    if ($n['w'] < 0.05 || $n['h'] < 0.05 || $n['x'] + $n['w'] > 1.001 || $n['y'] + $n['h'] > 1.001) return 'Monte a foto de novo, por favor.';
    $deitada = !empty($i['deitada']);
    $larg = zl_medida(ze_pasta($e['codigo']), $fotos[$id])[0];
    if (($n['w'] * $larg) / (ZL_TAMANHOS[$tam][$deitada ? 1 : 0] / 10) < ZL_NITIDEZ_MINIMA)
      return 'Uma das fotos perde a nitidez nesse tamanho. Aproxime menos ou escolha um tamanho menor.';
    $borda = in_array($i['borda'] ?? '', ['sem', 'branca', 'preta'], true) ? $i['borda'] : 'branca';
    $r[] = $n + [
      'foto' => $id,
      'nome' => $fotos[$id]['nome'],
      'ext' => $fotos[$id]['ext'] ?? 'jpg',
      'tam' => $tam,
      'deitada' => $deitada,
      'borda' => ZL_TAMANHOS[$tam][0] >= 600 ? 'branca' : $borda,
      'pb' => !empty($i['pb']),
      'texto' => mb_substr(trim(preg_replace('/\s+/u', ' ', strip_tags((string) ($i['texto'] ?? '')))), 0, 40),
      'qtd' => max(1, min(20, (int) ($i['qtd'] ?? 1))),
      'preco' => $precos[$tam],
    ];
  }
  return $r;
}
// guarda o pedido antes de pagar, com a cópia das fotos (atalho no mesmo disco: não ocupa espaço de novo)
function zl_criar($e, $q, $itens, $forma, $nsu) {
  $dir = ze_pasta($e['codigo']);
  foreach ($itens as $i) {
    $de = "$dir/o/{$i['foto']}.{$i['ext']}";
    $para = zl_pasta() . "/{$nsu}_{$i['foto']}.{$i['ext']}";
    if (!is_file($para) && !@link($de, $para) && !@copy($de, $para)) return null;
  }
  $quem = $q !== '' ? $e['pessoas'][$q] ?? [] : [];
  $p = [
    'nsu' => $nsu,
    'codigo' => $e['codigo'],
    'ref' => $e['ref'] ?? '',
    'cliente' => $e['cliente'] ?? '',
    'quem' => $q === 'mae' || $q === 'pai' ? (string) ($quem['nome'] ?? '') : '',
    'tel' => (string) (($quem['tel'] ?? '') ?: $e['tel'] ?? ''),
    'itens' => $itens,
    'valor' => array_sum(array_map(fn($i) => $i['preco'] * $i['qtd'], $itens)),
    'forma' => $forma,
    'entrega' => 'retirar',
    'criado' => date('c'),
  ];
  ze_gravar_json(zl_pasta() . "/$nsu.json", $p);
  return $p;
}
// o pedido de um pagamento já conferido com a InfinitePay (null = não é da loja). Quando a InfinitePay troca o
// nosso número pelo dela, procura pelo valor exato, em aberto, desta entrega
function zl_do_pagamento($c, $nsu, $transacao, $valor) {
  $p = zl_ler($nsu);
  if ($p) return $p;
  if (!ze_codigo_ok($c)) return null;
  $todos = zl_todos($c);
  foreach ($todos as $x) if (($x['transacao'] ?? '') === $transacao) return $x;
  foreach ($todos as $x) if (empty($x['pagoEm']) && (int) $x['valor'] === $valor) return $x;
  return null;
}
function zl_pagar($nsu, $transacao, $pago, $forma) {
  return zl_mudar($nsu, function ($j) use ($transacao, $pago, $forma) {
    if (!empty($j['pagoEm'])) return $j; // já registrado
    return array_merge($j, ['pagoEm' => date('c'), 'transacao' => $transacao, 'valorPago' => $pago, 'forma' => $forma]);
  });
}
