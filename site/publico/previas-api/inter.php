<?php
// Z7 Studio · Pix e boleto do Banco Inter NA HORA (03/12/2026, pedido do Adriano: "todos devem sair na hora").
// O app (qualquer pessoa da equipe logada) pede; este código fala com o Inter (certificado + chave guardados só no
// site, fora do repositório, como a chave da InfinitePay) e devolve o Pix Copia e Cola ou a linha do boleto.
//   POST acao=pix    col, id, n?, q?, valor (centavos), desc            → { ref (txid), pix }
//   POST acao=boleto col, id, n?, valor, desc, nome, cpf, cep, rua, numero, bairro, cidade, uf, venc?
//                                                                   → { ref (seuNumero), codigo, linha, pix, venc }
//   GET  (só admin = o robô do GitHub)                              → { cobrancas: [...] } as que ainda não deram baixa
//   POST feito=<ref> (só admin)                                     → o robô já registrou o pagamento no app
// A mesma cobrança (mesmo aluno, tipo, valor e parcela) volta igual enquanto vale: tocar duas vezes não gera duas.
// Quem dá a baixa é o robô do GitHub (scripts/inter-cobrancas.mjs), que pergunta ao Inter o que foi pago.
require_once __DIR__ . '/comum.php';
require_once __DIR__ . '/inter-comum.php';
z7_cors();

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

// ---------- (03/12/2026) o admin cancela um boleto ou Pix (troca de kit, negociação nova) ----------
//   POST acao=cancelar  codigo=<código do boleto>  e/ou  ref=<txid do Pix | seuNumero>
if ($metodo === 'POST' && ($_POST['acao'] ?? '') === 'cancelar') {
  z7_exigir('admin');
  if (!z7i_pronto()) z7_resposta(503, ['erro' => 'O Inter ainda não está configurado no site.']);
  $cod = (string) ($_POST['codigo'] ?? '');
  $ref = substr(preg_replace('/[^A-Za-z0-9]/', '', (string) ($_POST['ref'] ?? '')), 0, 40);
  if ($cod !== '' && !preg_match('/^[0-9a-f-]{36}$/i', $cod)) z7_resposta(400, ['erro' => 'Código inválido.']);
  if ($cod === '' && $ref === '') z7_resposta(400, ['erro' => 'Pedido inválido.']);
  if ($cod !== '') {
    // boleto (o Pix que vem nele cai junto)
    $tok = z7i_token('boleto-cobranca.write');
    [$st, $r] = z7i_curl('POST', '/cobranca/v3/cobrancas/' . $cod . '/cancelar', ['motivoCancelamento' => 'Cancelado pelo Z7 Studio'], $tok);
    if ($st >= 300) {
      $msg = is_array($r) ? ($r['detail'] ?? $r['title'] ?? '') : '';
      z7_resposta(502, ['erro' => 'O Inter não cancelou o boleto' . ($msg ? ": $msg" : '.')]);
    }
  } else {
    // Pix na hora (txid "z7...")
    $tok = z7i_token('cob.write');
    [$st, $r] = z7i_curl('PATCH', '/pix/v2/cob/' . $ref, ['status' => 'REMOVIDA_PELO_USUARIO_RECEBEDOR'], $tok);
    if ($st >= 300) z7_resposta(502, ['erro' => 'O Inter não cancelou o Pix.']);
  }
  // sai da lista do robô e libera gerar de novo
  foreach (glob(z7i_pasta() . '/cob/*.json') as $f) {
    $d = json_decode((string) file_get_contents($f), true);
    if (!is_array($d)) continue;
    if (($cod !== '' && ($d['codigo'] ?? '') === $cod) || ($ref !== '' && ($d['ref'] ?? '') === $ref)) rename($f, "$f.cancelado");
  }
  z7_resposta(200, ['ok' => true]);
}

// ---------- a equipe pede o Pix ou o boleto ----------
if ($metodo !== 'POST') z7_resposta(405, ['erro' => 'Use POST.']);
z7_exigir('equipe');
if (!z7i_pronto()) z7_resposta(503, ['erro' => 'O Inter ainda não está configurado no site.']);
$acao = (string) ($_POST['acao'] ?? '');
$col = (string) ($_POST['col'] ?? '');
$id = substr(preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($_POST['id'] ?? '')), 0, 80);
$n = (int) ($_POST['n'] ?? 0);
// (03/12/2026) parcelas atrasadas juntas: q parcelas a partir da n (o robô registra todas)
$q = max(1, min(36, (int) ($_POST['q'] ?? 1)));
// (22/12/2026) os vencimentos das parcelas que esta cobrança paga: o robô acha as parcelas por eles (mês fora da ordem)
$vs = array_slice(array_values(array_filter(explode(',', (string) ($_POST['vs'] ?? '')), fn($v) => preg_match('/^\d{4}-\d{2}-\d{2}$/', $v))), 0, 36);
$fora = !empty($_POST['fora']) && $vs;
$valor = (int) ($_POST['valor'] ?? 0);
if (!in_array($acao, ['pix', 'boleto'], true) || !in_array($col, Z7I_COLS, true) || !$id) z7_resposta(400, ['erro' => 'Pedido inválido.']);
if ($valor < 100 || $valor > 2000000) z7_resposta(400, ['erro' => 'Valor inválido.']);
$desc = z7i_texto($_POST['desc'] ?? 'Z7 Studio', 120) ?: 'Z7 Studio';
$hoje = (new DateTime('now', new DateTimeZone('America/Sao_Paulo')))->format('Y-m-d');
// (03/12/2026) o vencimento que a equipe escolheu (hoje até 60 dias); sem ele, o boleto vence em 3 dias e o Pix em 24 h
$vencPed = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($_POST['venc'] ?? '')) && $_POST['venc'] >= $hoje
  && $_POST['venc'] <= (new DateTime($hoje))->modify('+60 days')->format('Y-m-d') ? (string) $_POST['venc'] : '';
$chave = substr(sha1("$col|$id|$acao|$valor|$n" . ($q > 1 ? "|$q" : '') . ($vencPed ? "|$vencPed" : '') . ($fora ? '|' . implode(',', $vs) : '')), 0, 24);
$ja = z7i_ler($chave);

if ($acao === 'pix') {
  // o mesmo Pix vale por 24 horas
  if ($ja && !empty($ja['pix']) && ($vencPed ? ($ja['venc'] ?? '') >= $hoje : (time() - ($ja['t'] ?? 0)) < 23 * 3600)) z7_resposta(200, $ja);
  // com dia escolhido: vale até o fim daquele dia
  $exp = 86400;
  if ($vencPed) {
    $fim = new DateTime($vencPed . ' 23:59:00', new DateTimeZone('America/Sao_Paulo'));
    $exp = max(3600, $fim->getTimestamp() - time());
  }
  if (!defined('Z7_INTER_PIX_CHAVE') || !Z7_INTER_PIX_CHAVE) z7_resposta(503, ['erro' => 'Falta a chave Pix do Inter no site.']);
  $tok = z7i_token('cob.write cob.read');
  $txid = 'z7' . bin2hex(random_bytes(14)); // 30 letras/números (o Inter aceita de 26 a 35)
  [$st, $r, $er] = z7i_curl('PUT', '/pix/v2/cob/' . $txid, [
    'calendario' => ['expiracao' => $exp],
    'valor' => ['original' => number_format($valor / 100, 2, '.', '')],
    'chave' => Z7_INTER_PIX_CHAVE,
    'solicitacaoPagador' => $desc,
  ], $tok);
  if ($st >= 300 || empty($r['pixCopiaECola'])) z7_resposta(502, ['erro' => 'O Inter não gerou o Pix agora. Tente de novo.', 'detalhe' => $st . ' ' . $er]);
  $d = ['tipo' => 'pix', 'ref' => $txid, 'col' => $col, 'id' => $id, 'n' => $n, 'q' => $q, 'vs' => $vs, 'valor' => $valor, 'pix' => $r['pixCopiaECola'], 'linha' => '', 'venc' => $vencPed ?: $hoje, 't' => time()];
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
$venc = $vencPed ?: (new DateTime($hoje))->modify('+3 days')->format('Y-m-d');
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
  // multa de 2% uma vez e juros de 1% ao mês depois do vencimento (regra jurídica); o banco cobra sozinho
  'multa' => ['codigo' => 'PERCENTUAL', 'taxa' => 2],
  'mora' => ['codigo' => 'TAXAMENSAL', 'taxa' => 1],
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
$d = ['tipo' => 'boleto', 'ref' => $seu, 'codigo' => $cod, 'col' => $col, 'id' => $id, 'n' => $n, 'q' => $q, 'vs' => $vs, 'valor' => $valor, 'pix' => $pix, 'linha' => $linha, 'venc' => $venc, 't' => time()];
z7i_gravar($chave, $d);
if (!$linha) z7_resposta(202, $d + ['aviso' => 'O boleto foi gerado e o banco ainda está preparando a linha. Toque de novo em 1 minuto.']);
z7_resposta(200, $d);
