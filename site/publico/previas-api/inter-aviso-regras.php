<?php
// Z7 Studio · contas do aviso do Banco Inter (usadas pelo inter-aviso.php; testadas em tests/site-inter-aviso.php).

// a senha do endereço do aviso: só quem tem o segredo do Inter consegue calcular (scripts/inter-aviso.mjs faz igual)
function z7a_senha($segredo) {
  return substr(hash_hmac('sha256', 'z7-aviso-inter', $segredo), 0, 40);
}

// os pagamentos que o aviso diz que chegaram e que são do app: boleto "Z7..." recebido ou Pix na hora "z7..."
function z7a_refs_do_aviso($j) {
  if (!is_array($j)) return [];
  if (isset($j['pix']) && is_array($j['pix'])) $j = $j['pix'];
  elseif (!isset($j[0])) $j = [$j];
  $out = [];
  foreach ($j as $x) {
    if (!is_array($x)) continue;
    $sn = is_string($x['seuNumero'] ?? null) ? $x['seuNumero'] : '';
    $tx = is_string($x['txid'] ?? null) ? $x['txid'] : '';
    if (preg_match('/^Z7[A-Za-z0-9]{1,13}$/', $sn)) {
      if (($x['situacao'] ?? '') === 'RECEBIDO') $out[] = $sn;
    } elseif (preg_match('/^z7[a-z0-9]{24,33}$/', $tx)) $out[] = $tx;
  }
  return array_values(array_unique($out));
}

// guarda o que já foi avisado por 100 dias (mais que os 70 dias em que a cobrança fica na lista do robô)
function z7a_anotar($avisados, $novos, $agora) {
  foreach ($novos as $r) $avisados[$r] = $agora;
  return array_filter($avisados, fn($t) => $t > $agora - 100 * 86400);
}

// as cobranças do site que ainda esperam pagamento: [ref => hora em que foi criada]
function z7a_pix_abertos() {
  $out = [];
  foreach (glob(z7i_pasta() . '/cob/*.json') ?: [] as $f) {
    $d = json_decode((string) file_get_contents($f), true);
    if (is_array($d) && ($d['tipo'] ?? '') === 'pix' && !empty($d['ref'])) $out[$d['ref']] = (int) ($d['t'] ?? 0);
  }
  return $out;
}

// o que o Inter recebeu e o robô ainda não baixou; null = o Inter não respondeu
function z7a_recebidos() {
  $out = [];
  $sp = new DateTimeZone('America/Sao_Paulo');
  $q = http_build_query([
    'dataInicial' => (new DateTime('-3 days', $sp))->format('Y-m-d'),
    'dataFinal' => (new DateTime('now', $sp))->format('Y-m-d'),
    'filtrarDataPor' => 'SITUACAO',
    'situacao' => 'RECEBIDO',
    'itensPorPagina' => 1000,
    'paginaAtual' => 0,
  ]);
  [$st, $r] = z7i_curl('GET', '/cobranca/v3/cobrancas?' . $q, null, z7i_token('boleto-cobranca.write boleto-cobranca.read'));
  if ($st !== 200) return null;
  foreach ($r['cobrancas'] ?? [] as $x) {
    $sn = (string) (($x['cobranca'] ?? $x)['seuNumero'] ?? '');
    if (strpos($sn, 'Z7') === 0) $out[] = $sn;
  }
  // Pix na hora: a busca do Inter é pela data em que o Pix foi CRIADO, então começa no mais antigo em aberto
  $abertos = z7a_pix_abertos();
  if ($abertos) {
    $q = http_build_query([
      'inicio' => gmdate('Y-m-d\TH:i:s\Z', min($abertos) - 3600),
      'fim' => gmdate('Y-m-d\TH:i:s\Z'),
      'status' => 'CONCLUIDA',
      'paginacao.paginaAtual' => 0,
      'paginacao.itensPorPagina' => 1000,
    ]);
    [$st, $r] = z7i_curl('GET', '/pix/v2/cob?' . $q, null, z7i_token('cob.write cob.read'));
    if ($st !== 200) return null;
    foreach ($r['cobs'] ?? [] as $x) if (isset($abertos[$x['txid'] ?? ''])) $out[] = $x['txid'];
  }
  return $out;
}
