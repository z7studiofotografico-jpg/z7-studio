<?php
// Z7 Studio · entrega das fotos pelo site (15/12/2026). Partes comuns do entrega.php (o app, só o admin), do
// fotos.php (o cliente, com a senha de 4 números) e do fotos-pago.php (o aviso do pagamento das fotos extras).
// Cada entrega fica em public_html/entregas/<código>/ (a pasta inteira é fechada pelo .htaccess: as fotos só saem
// pelo fotos.php). Dentro: entrega.json, o/ (as fotos em alta), v/ (para ver, 1600 px) e t/ (miniatura). Quando a
// entrega tem limite de fotos, a cópia de ver e a miniatura têm marca d'água (o app faz antes de subir).
// Regras de cada entrega (o admin escolhe; os padrões ficam nos Ajustes do app):
//   incluidas: quantas fotos o cliente escolhe sem pagar (-1 = todas; 0 = nenhuma, ex.: Paspatur)
//   preco: centavos de cada foto a mais (0 = não vende extra)
//   dias: quantos dias fica no site se o cliente não baixar; depois: quantos dias fica depois que ele baixou tudo
// O registro do que ele escolheu, comprou e baixou fica para sempre em entregas/_historico/<código>.json
// (as fotos são apagadas; o registro não), para saber quais fotos mandar se um dia ele pedir de novo.
date_default_timezone_set('America/Sao_Paulo');

const ZE_LETRAS = 'abcdefghjkmnpqrstuvwxyz23456789';

function ze_raiz() {
  return dirname(__DIR__) . '/entregas';
}
function ze_proteger() {
  $r = ze_raiz();
  if (!is_dir($r . '/_historico')) mkdir($r . '/_historico', 0755, true);
  if (!is_file($r . '/.htaccess')) file_put_contents($r . '/.htaccess', "Require all denied\nOptions -Indexes\n");
}
function ze_codigo_ok($c) {
  return is_string($c) && preg_match('/^[a-z0-9]{12}$/', $c) === 1;
}
function ze_novo_codigo() {
  $s = '';
  for ($i = 0; $i < 12; $i++) $s .= ZE_LETRAS[random_int(0, strlen(ZE_LETRAS) - 1)];
  return $s;
}
function ze_pasta($c) {
  return ze_raiz() . '/' . $c;
}
function ze_hoje() {
  return date('Y-m-d');
}
function ze_mais_dias($n, $de = null) {
  return date('Y-m-d', strtotime(($de ?: ze_hoje()) . ' +' . max(1, (int) $n) . ' days'));
}
function ze_ler($c) {
  if (!ze_codigo_ok($c)) return null;
  $f = ze_pasta($c) . '/entrega.json';
  if (!is_file($f)) return null;
  $j = json_decode((string) file_get_contents($f), true);
  return is_array($j) ? $j : null;
}
function ze_gravar_json($f, $j) {
  file_put_contents($f, json_encode($j, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
}
// muda o entrega.json com trava (duas fotos chegando ao mesmo tempo não se perdem) e atualiza o registro
function ze_mudar($c, callable $mudar) {
  $f = ze_pasta($c) . '/entrega.json';
  $fp = fopen($f, 'c+');
  if (!$fp) return null;
  flock($fp, LOCK_EX);
  $j = json_decode((string) stream_get_contents($fp), true);
  if (!is_array($j)) $j = [];
  $j = $mudar($j);
  $j['versao'] = (int) ($j['versao'] ?? 0) + 1;
  ftruncate($fp, 0);
  rewind($fp);
  fwrite($fp, json_encode($j, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
  fflush($fp);
  flock($fp, LOCK_UN);
  fclose($fp);
  ze_registrar($j);
  return $j;
}
// a chave que assina o acesso do cliente (criada uma vez, guardada na pasta fechada)
function ze_chave() {
  $f = ze_raiz() . '/.chave';
  if (!is_file($f)) file_put_contents($f, bin2hex(random_bytes(32)));
  return trim((string) file_get_contents($f));
}
// o "passe" do cliente depois de acertar a senha (se a senha mudar, o passe antigo para de valer)
function ze_passe($e) {
  return substr(hash_hmac('sha256', $e['codigo'] . '|' . $e['senha'], ze_chave()), 0, 32);
}
function ze_vencida($e) {
  return ($e['expira'] ?? '') < ze_hoje();
}
function ze_apagar_pasta($dir) {
  if (!is_dir($dir)) return;
  foreach (array_diff(scandir($dir), ['.', '..']) as $n) {
    $p = $dir . '/' . $n;
    is_dir($p) ? ze_apagar_pasta($p) : @unlink($p);
  }
  @rmdir($dir);
}
// apaga as fotos de uma entrega e marca no registro (o registro fica)
function ze_apagar($c, $motivo) {
  $e = ze_ler($c);
  if ($e) {
    $e['apagadaEm'] = date('c');
    $e['apagadaPor'] = $motivo;
    $e['versao'] = (int) ($e['versao'] ?? 0) + 1;
    ze_registrar($e);
  }
  ze_apagar_pasta(ze_pasta($c));
}
// apaga as entregas vencidas (no máximo uma vez por dia)
function ze_limpar() {
  $marca = ze_raiz() . '/.limpeza';
  if (is_file($marca) && trim((string) file_get_contents($marca)) === ze_hoje()) return;
  @file_put_contents($marca, ze_hoje());
  foreach (glob(ze_raiz() . '/*', GLOB_ONLYDIR) ?: [] as $d) {
    $c = basename($d);
    if (!ze_codigo_ok($c)) continue;
    $e = ze_ler($c);
    if ($e && ze_vencida($e)) ze_apagar($c, 'prazo');
  }
}

// ——— as regras da entrega ———
function ze_livre($e) {
  return (int) ($e['incluidas'] ?? -1) < 0 || (int) ($e['incluidas'] ?? -1) >= count($e['fotos'] ?? []);
}
// precisa escolher as fotos grátis antes de baixar? (tem limite, ainda não escolheu e tem alguma grátis)
function ze_falta_escolher($e) {
  return !ze_livre($e) && (int) ($e['incluidas'] ?? 0) > 0 && empty($e['escolheuEm']);
}
// as fotos que o cliente pode baixar em alta
function ze_liberadas($e) {
  $ids = array_map(fn($f) => $f['id'], $e['fotos'] ?? []);
  if (ze_livre($e)) return $ids;
  $ok = array_flip(array_merge($e['escolhidas'] ?? [], $e['compradas'] ?? []));
  return array_values(array_filter($ids, fn($id) => isset($ok[$id])));
}
function ze_nomes($e, $ids) {
  $n = [];
  foreach ($e['fotos'] ?? [] as $f) $n[$f['id']] = $f['nome'];
  return array_values(array_filter(array_map(fn($id) => $n[$id] ?? '', $ids)));
}
// ——— quem recebe (aluno, mãe e pai): cada um com o seu link (&q=mae, &q=pai; sem q = o aluno) e a mesma senha ———
const ZE_PESSOAS = ['aluno', 'mae', 'pai'];
// de quem é este link ('' = entrega antiga, sem pessoas, ou alguém que foi tirado)
function ze_quem($e, $q) {
  $q = in_array($q, ZE_PESSOAS, true) ? $q : 'aluno';
  return isset($e['pessoas'][$q]) ? $q : '';
}
function ze_pronto($p) {
  return !empty($p['baixouTudoEm']) || !empty($p['recebidoEm']);
}
// quem recebeu o link (mandamos, ou a pessoa abriu)
function ze_esperados($e) {
  return array_filter($e['pessoas'] ?? [], fn($p) => !empty($p['enviadoEm']) || !empty($p['acessos']));
}
// nomes e telefones que vêm do app: sem telefone fica de fora; o que a pessoa já abriu e baixou continua
function ze_por_pessoas(&$j, $novas) {
  if (!is_array($novas)) return;
  $antes = $j['pessoas'] ?? [];
  $fica = [];
  foreach (ZE_PESSOAS as $q) {
    $tel = substr(preg_replace('/\D/', '', (string) ($novas[$q]['tel'] ?? '')), 0, 13);
    $email = filter_var(mb_strtolower(trim((string) ($novas[$q]['email'] ?? ''))), FILTER_VALIDATE_EMAIL) ?: '';
    if (strlen($tel) < 10) $tel = '';
    if ($tel === '' && $email === '') continue; // sem telefone e sem e-mail: fica de fora
    $p = $antes[$q] ?? [];
    // entrega de antes do pai e mãe: o que já aconteceu foi com o aluno
    if (!$antes && $q === 'aluno')
      foreach (['acessos', 'ultimoAcesso', 'baixadas', 'baixouTudoEm', 'recebidoEm'] as $k) if (!empty($j[$k])) $p[$k] = $j[$k];
    $p['nome'] = mb_substr(trim(strip_tags((string) ($novas[$q]['nome'] ?? ''))), 0, 80);
    $p['tel'] = $tel;
    $p['email'] = $email;
    $fica[$q] = $p;
  }
  $j['pessoas'] = $fica;
  ze_conferir_baixou($j);
}
// voltou a ter foto para baixar: ninguém está pronto
function ze_reabrir(&$j) {
  $j['baixouTudoEm'] = '';
  if (empty($j['pessoas'])) return;
  $j['recebidoEm'] = '';
  foreach ($j['pessoas'] as $q => $p) $j['pessoas'][$q] = array_merge($p, ['baixouTudoEm' => '', 'recebidoEm' => '']);
}
// marca as fotos baixadas (na entrega e na pessoa)
function ze_marcar_baixadas(&$j, $ids, $q) {
  foreach ($ids as $id) {
    $j['baixadas'][$id] = $j['baixadas'][$id] ?? date('c');
    if ($q !== '' && isset($j['pessoas'][$q])) $j['pessoas'][$q]['baixadas'][$id] = $j['pessoas'][$q]['baixadas'][$id] ?? date('c');
  }
  ze_conferir_baixou($j);
}
// o que o app mostra de cada pessoa
function ze_pessoas_resumo($e) {
  $r = [];
  foreach ($e['pessoas'] ?? [] as $q => $p)
    $r[$q] = [
      'nome' => (string) ($p['nome'] ?? ''),
      'tel' => (string) ($p['tel'] ?? ''),
      'enviadoEm' => (string) ($p['enviadoEm'] ?? ''),
      'lembradoEm' => (string) ($p['lembradoEm'] ?? ''),
      'acessos' => (int) ($p['acessos'] ?? 0),
      'ultimoAcesso' => (string) ($p['ultimoAcesso'] ?? ''),
      'baixadas' => count($p['baixadas'] ?? []),
      'baixouTudoEm' => (string) ($p['baixouTudoEm'] ?? ''),
      'recebidoEm' => (string) ($p['recebidoEm'] ?? ''),
    ];
  return $r;
}
// baixou tudo o que estava liberado (ou disse que recebeu): o prazo vira "N dias depois"; se comprar mais
// depois, o prazo volta a contar de novo
// Com pai e mãe (22/12/2026): cada pessoa tem o seu registro, e o prazo só encurta quando TODOS os que receberam o
// link já baixaram (ou disseram que receberam).
function ze_conferir_baixou(&$j) {
  $lib = ze_liberadas($j);
  if (!empty($j['pessoas'])) {
    foreach ($j['pessoas'] as $q => $p)
      if ($lib && empty($p['baixouTudoEm']) && !array_diff($lib, array_keys($p['baixadas'] ?? []))) $j['pessoas'][$q]['baixouTudoEm'] = date('c');
    $espera = ze_esperados($j);
    if (!$espera || !empty($j['baixouTudoEm']) || !empty($j['recebidoEm'])) return;
    foreach ($espera as $p) if (!ze_pronto($p)) return;
    $todos = !array_filter($espera, fn($p) => empty($p['baixouTudoEm']));
    $j[$todos ? 'baixouTudoEm' : 'recebidoEm'] = date('c');
    $j['expira'] = min($j['expira'], ze_mais_dias($j['depois'] ?? 3));
    return;
  }
  if (!$lib) return;
  $falta = array_diff($lib, array_keys($j['baixadas'] ?? []));
  if (!$falta && empty($j['baixouTudoEm'])) {
    $j['baixouTudoEm'] = date('c');
    $j['expira'] = min($j['expira'], ze_mais_dias($j['depois'] ?? 3));
  }
}
// o registro para sempre (o que escolheu, comprou e baixou, com as datas)
function ze_registrar($e) {
  if (empty($e['codigo'])) return;
  $baixadas = [];
  $nomes = [];
  foreach ($e['fotos'] ?? [] as $f) $nomes[$f['id']] = $f['nome'];
  foreach ($e['baixadas'] ?? [] as $id => $quando) if (isset($nomes[$id])) $baixadas[] = ['nome' => $nomes[$id], 'em' => $quando];
  $r = [
    'codigo' => $e['codigo'],
    'ref' => $e['ref'] ?? '',
    'cliente' => $e['cliente'] ?? '',
    'pessoas' => ze_pessoas_resumo($e),
    'tel' => $e['tel'] ?? '',
    'tipo' => $e['tipo'] ?? '',
    'senha' => $e['senha'] ?? '',
    'nFotos' => count($e['fotos'] ?? []),
    'bytes' => ze_bytes($e),
    'criada' => $e['criada'] ?? '',
    'regras' => ['incluidas' => $e['incluidas'] ?? -1, 'preco' => $e['preco'] ?? 0, 'dias' => $e['dias'] ?? 15, 'depois' => $e['depois'] ?? 3],
    'fotos' => array_values($nomes),
    'escolhidas' => ze_nomes($e, $e['escolhidas'] ?? []),
    'escolheuEm' => $e['escolheuEm'] ?? '',
    'compras' => array_map(fn($p) => ['fotos' => ze_nomes($e, $p['ids']), 'valor' => $p['valor'], 'forma' => $p['forma'] ?? '', 'em' => $p['pagoEm'] ?? ''], array_values(array_filter($e['pedidos'] ?? [], fn($p) => !empty($p['pagoEm'])))),
    'baixadas' => $baixadas,
    'baixouTudoEm' => $e['baixouTudoEm'] ?? '',
    'recebidoEm' => $e['recebidoEm'] ?? '',
    'entregueEm' => $e['entregueEm'] ?? '',
    'acessos' => (int) ($e['acessos'] ?? 0),
    'ultimoAcesso' => $e['ultimoAcesso'] ?? '',
    'expira' => $e['expira'] ?? '',
    'apagadaEm' => $e['apagadaEm'] ?? '',
    'versao' => (int) ($e['versao'] ?? 0),
  ];
  ze_gravar_json(ze_raiz() . '/_historico/' . $e['codigo'] . '.json', $r);
}
function ze_bytes($e, $ids = null) {
  $ok = $ids === null ? null : array_flip($ids);
  $t = 0;
  foreach ($e['fotos'] ?? [] as $f) if ($ok === null || isset($ok[$f['id']])) $t += (int) ($f['bytes'] ?? 0);
  return $t;
}
// o que o app (admin) vê da entrega
function ze_resumo($e) {
  $h = json_decode((string) @file_get_contents(ze_raiz() . '/_historico/' . $e['codigo'] . '.json'), true) ?: [];
  return [
    'codigo' => $e['codigo'],
    'senha' => $e['senha'],
    'expira' => $e['expira'],
    'passe' => ze_passe($e),
    'regras' => ['incluidas' => (int) ($e['incluidas'] ?? -1), 'preco' => (int) ($e['preco'] ?? 0), 'dias' => (int) ($e['dias'] ?? 15), 'depois' => (int) ($e['depois'] ?? 3)],
    'fotos' => array_map(fn($f) => ['id' => $f['id'], 'nome' => $f['nome'], 'bytes' => $f['bytes']], $e['fotos'] ?? []),
    'bytes' => ze_bytes($e),
    'acessos' => (int) ($e['acessos'] ?? 0),
    'ultimoAcesso' => (string) ($e['ultimoAcesso'] ?? ''),
    'relatorio' => $h,
    'versao' => (int) ($e['versao'] ?? 0),
  ];
}
// nome do arquivo para baixar: sem caminho nem caracteres estranhos
function ze_nome_arquivo($s) {
  $s = basename(str_replace('\\', '/', (string) $s));
  $s = preg_replace('/[^\p{L}\p{N} ._()-]+/u', '', $s);
  $s = trim($s) ?: 'foto.jpg';
  return mb_substr($s, 0, 80);
}
// as regras que vêm do app (com limites)
function ze_regras_post() {
  $r = [];
  if (isset($_POST['incluidas'])) $r['incluidas'] = max(-1, min(9999, (int) $_POST['incluidas']));
  if (isset($_POST['preco'])) $r['preco'] = max(0, min(100000, (int) $_POST['preco']));
  if (isset($_POST['dias'])) $r['dias'] = max(1, min(120, (int) $_POST['dias']));
  if (isset($_POST['depois'])) $r['depois'] = max(1, min(60, (int) $_POST['depois']));
  return $r;
}
