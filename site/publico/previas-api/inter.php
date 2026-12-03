<?php
// Z7 Studio · Pix e boleto do Banco Inter NA HORA (03/12/2026, pedido do Adriano: "todos devem sair na hora").
// O app (qualquer pessoa da equipe logada) pede; este código fala com o Inter (certificado + chave guardados só no
// site, fora do repositório, como a chave da InfinitePay) e devolve o Pix Copia e Cola ou a linha do boleto.
//   POST acao=pix    col, id, n?, valor (centavos), desc            → { ref (txid), pix }
//   POST acao=boleto col, id, n?, valor, desc, nome, cpf, cep, rua, numero, bairro, cidade, uf, venc?
//                                                                   → { ref (seuNumero), codigo, linha, pix, venc }
//   GET  (só admin = o robô do GitHub)                              → { cobrancas: [...] } as que ainda não deram baixa
//   POST feito=<ref> (só admin)                                     → o robô já registrou o pagamento no app
// A mesma cobrança (mesmo aluno, tipo, valor e parcela) volta igual enquanto vale: tocar duas vezes não gera duas.
// Quem dá a baixa é o robô do GitHub (scripts/inter-cobrancas.mjs), que pergunta ao Inter o que foi pago.
require_once __DIR__ . '/comum.php';
if (is_file(__DIR__ . '/segredo.php')) require_once __DIR__ . '/segredo.php';
z7_cors();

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

$metodo = $_SERVER['REQUEST_METHOD'] ?? '';

// ---------- o robô do GitHub (admin): lista o que falta dar baixa / marca como feito ----------
if ($metodo === 'GET' || isset($_POST['feito'])) {
  z7_exigir('admin');
  $pasta = z7i_pasta() . '/cob';
  if ($metodo === 'POST') {
    $ref = substr(preg_replace('/[^A-Za-z0-9]/', '', (string) $_POST['feito']), 0, 40);
    foreach (glob("$pasta/*.json") as $f) {
      $d = json_decode((string) file_get_contents($f), true);
      if (($d['ref'] ?? '') === $ref) rename($f, "$f.feito");
    }
    z7_resposta(200, ['ok' => true]);
  }
  $out = [];
  foreach (glob("$pasta/*.json") as $f) {
    $d = json_decode((string) file_get_contents($f), true);
    // depois de 70 dias sem pagar, sai da lista (o boleto aceita até 60 dias depois do vencimento)
    if (is_array($d) && (time() - ($d['t'] ?? 0)) < 70 * 86400) $out[] = $d;
    elseif (is_array($d)) rename($f, "$f.velho");
  }
  z7_resposta(200, ['cobrancas' => $out]);
}

// ---------- a equipe pede o Pix ou o boleto ----------
if ($metodo !== 'POST') z7_resposta(405, ['erro' => 'Use POST.']);
z7_exigir('equipe');
if (!z7i_pronto()) z7_resposta(503, ['erro' => 'O Inter ainda não está configurado no site.']);
$acao = (string) ($_POST['acao'] ?? '');
$col = (string) ($_POST['col'] ?? '');
$id = substr(preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($_POST['id'] ?? '')), 0, 80);
$n = (int) ($_POST['n'] ?? 0);
$valor = (int) ($_POST['valor'] ?? 0);
if (!in_array($acao, ['pix', 'boleto'], true) || !in_array($col, Z7I_COLS, true) || !$id) z7_resposta(400, ['erro' => 'Pedido inválido.']);
if ($valor < 100 || $valor > 2000000) z7_resposta(400, ['erro' => 'Valor inválido.']);
$desc = z7i_texto($_POST['desc'] ?? 'Z7 Studio', 120) ?: 'Z7 Studio';
$chave = substr(sha1("$col|$id|$acao|$valor|$n"), 0, 24);
$hoje = (new DateTime('now', new DateTimeZone('America/Sao_Paulo')))->format('Y-m-d');
$ja = z7i_ler($chave);

if ($acao === 'pix') {
  // o mesmo Pix vale por 24 horas
  if ($ja && !empty($ja['pix']) && (time() - ($ja['t'] ?? 0)) < 23 * 3600) z7_resposta(200, $ja);
  if (!defined('Z7_INTER_PIX_CHAVE') || !Z7_INTER_PIX_CHAVE) z7_resposta(503, ['erro' => 'Falta a chave Pix do Inter no site.']);
  $tok = z7i_token('cob.write cob.read');
  $txid = 'z7' . bin2hex(random_bytes(14)); // 30 letras/números (o Inter aceita de 26 a 35)
  [$st, $r, $er] = z7i_curl('PUT', '/pix/v2/cob/' . $txid, [
    'calendario' => ['expiracao' => 86400],
    'valor' => ['original' => number_format($valor / 100, 2, '.', '')],
    'chave' => Z7_INTER_PIX_CHAVE,
    'solicitacaoPagador' => $desc,
  ], $tok);
  if ($st >= 300 || empty($r['pixCopiaECola'])) z7_resposta(502, ['erro' => 'O Inter não gerou o Pix agora. Tente de novo.', 'detalhe' => $st . ' ' . $er]);
  $d = ['tipo' => 'pix', 'ref' => $txid, 'col' => $col, 'id' => $id, 'n' => $n, 'valor' => $valor, 'pix' => $r['pixCopiaECola'], 'linha' => '', 'venc' => $hoje, 't' => time()];
  z7i_gravar($chave, $d);
  z7_resposta(200, $d);
}

// boleto (com QR Code Pix junto): precisa do CPF e do endereço de quem paga
if ($ja && !empty($ja['linha']) && ($ja['venc'] ?? '') >= $hoje) z7_resposta(200, $ja);
// gerado há pouco e o banco ainda preparava a linha: só pergunta de novo (não gera outro)
if ($ja && !empty($ja['codigo']) && empty($ja['linha']) && ($ja['venc'] ?? '') >= $hoje) {
  $tok = z7i_token('boleto-cobranca.write boleto-cobranca.read');
  [$st2, $d2] = z7i_curl('GET', '/cobranca/v3/cobrancas/' . urlencode($ja['codigo']), null, $tok);
  $ja['linha'] = $d2['boleto']['linhaDigitavel'] ?? '';
  $ja['pix'] = $d2['pix']['pixCopiaECola'] ?? ($ja['pix'] ?? '');
  z7i_gravar($chave, $ja);
  z7_resposta($ja['linha'] ? 200 : 202, $ja + ($ja['linha'] ? [] : ['aviso' => 'O banco ainda está preparando o boleto. Toque de novo em 1 minuto.']));
}
$cpf = z7i_digitos($_POST['cpf'] ?? '');
$cep = z7i_digitos($_POST['cep'] ?? '');
if (strlen($cpf) !== 11) z7_resposta(400, ['erro' => 'Falta o CPF de quem paga.']);
if (strlen($cep) !== 8) z7_resposta(400, ['erro' => 'Falta o CEP.']);
$venc = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($_POST['venc'] ?? '')) && $_POST['venc'] >= $hoje
  ? $_POST['venc']
  : (new DateTime($hoje))->modify('+3 days')->format('Y-m-d');
$seu = 'Z7' . substr(strtoupper(sha1("site|$chave|$venc")), 0, 13);
$uf = strtoupper(preg_replace('/[^A-Za-z]/', '', (string) ($_POST['uf'] ?? 'RJ')));
$tok = z7i_token('boleto-cobranca.write boleto-cobranca.read');
[$st, $r, $er] = z7i_curl('POST', '/cobranca/v3/cobrancas', [
  'seuNumero' => $seu,
  'valorNominal' => round($valor / 100, 2),
  'dataVencimento' => $venc,
  'numDiasAgenda' => 60,
  'pagador' => [
    'cpfCnpj' => $cpf,
    'tipoPessoa' => 'FISICA',
    'nome' => z7i_texto($_POST['nome'] ?? '', 100) ?: 'Cliente',
    'endereco' => z7i_texto($_POST['rua'] ?? '', 90) ?: 'Nao informado',
    'numero' => z7i_texto($_POST['numero'] ?? '', 10) ?: 'S/N',
    'bairro' => z7i_texto($_POST['bairro'] ?? '', 60) ?: 'Centro',
    'cidade' => z7i_texto($_POST['cidade'] ?? '', 60) ?: 'Rio de Janeiro',
    'uf' => strlen($uf) === 2 ? $uf : 'RJ',
    'cep' => $cep,
  ],
  'mensagem' => ['linha1' => substr($desc, 0, 78)],
  'formasRecebimento' => ['BOLETO', 'PIX'],
], $tok);
$cod = $r['codigoSolicitacao'] ?? '';
if ($st >= 300 || !$cod) z7_resposta(502, ['erro' => 'O Inter não gerou o boleto agora. Confira o CPF e tente de novo.', 'detalhe' => $st . ' ' . $er]);
// a emissão leva alguns segundos: espera sair a linha digitável
$linha = '';
$pix = '';
for ($i = 0; $i < 10 && !$linha; $i++) {
  usleep(1200000);
  [$st2, $d2] = z7i_curl('GET', '/cobranca/v3/cobrancas/' . urlencode($cod), null, $tok);
  $linha = $d2['boleto']['linhaDigitavel'] ?? '';
  $pix = $d2['pix']['pixCopiaECola'] ?? '';
}
$d = ['tipo' => 'boleto', 'ref' => $seu, 'codigo' => $cod, 'col' => $col, 'id' => $id, 'n' => $n, 'valor' => $valor, 'pix' => $pix, 'linha' => $linha, 'venc' => $venc, 't' => time()];
z7i_gravar($chave, $d);
if (!$linha) z7_resposta(202, $d + ['aviso' => 'O boleto foi gerado e o banco ainda está preparando a linha. Toque de novo em 1 minuto.']);
z7_resposta(200, $d);
