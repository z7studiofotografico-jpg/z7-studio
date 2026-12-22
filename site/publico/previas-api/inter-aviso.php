<?php
// Z7 Studio · aviso do Banco Inter (22/12/2026): o Inter chama este endereço quando um boleto ou Pix é pago.
// Nada do aviso é aceito como verdade: ele só faz o site perguntar ao próprio Inter o que foi recebido. Se há
// pagamento novo, o site acorda o robô (inter-cobrancas.yml), que dá a baixa no app. Não lê o banco do app.
//   POST ?k=<senha do endereço>   (no Pix, o Inter acrescenta "/pix" no fim)
// Se algo falhar, responde erro de propósito: o Inter repete o aviso em 20, 30, 60 e 120 minutos.
require_once __DIR__ . '/comum.php';
require_once __DIR__ . '/inter-comum.php';
require_once __DIR__ . '/robo-comum.php';
require_once __DIR__ . '/inter-aviso-regras.php';

if (!z7i_pronto()) z7_resposta(503, ['erro' => 'Inter não configurado.']);
$k = preg_match('/^[0-9a-f]{40}/', (string) ($_GET['k'] ?? ''), $m) ? $m[0] : '';
if (!hash_equals(z7a_senha(Z7_INTER_CLIENT_SECRET), $k)) z7_resposta(404, ['erro' => 'Não encontrado.']);
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') z7_resposta(200, ['ok' => true]);

$esperados = z7a_refs_do_aviso(json_decode((string) file_get_contents('php://input'), true));

// uma conferência por vez: avisos juntos esperam na fila e o segundo já vê o que o primeiro resolveu
$fp = fopen(z7i_pasta() . '/avisados.json', 'c+');
flock($fp, LOCK_EX);
$avisados = json_decode((string) stream_get_contents($fp), true);
if (!is_array($avisados)) $avisados = [];
if ($esperados && !array_diff($esperados, array_keys($avisados))) z7_resposta(200, ['ok' => true, 'novos' => 0]);

// o que o Inter confirma como recebido (o banco pode levar alguns segundos para mostrar)
for ($i = 0; $i < 3; $i++) {
  if ($i) sleep(3);
  $recebidos = z7a_recebidos();
  if ($recebidos !== null && !array_diff($esperados, $recebidos, array_keys($avisados))) break;
}
if ($recebidos === null) z7_resposta(503, ['erro' => 'O Inter não respondeu.']);
$novos = array_values(array_diff($recebidos, array_keys($avisados)));
if ($novos) {
  if (!z7_acordar_robo('inter-cobrancas.yml')) z7_resposta(503, ['erro' => 'O robô não foi chamado.']);
  $avisados = z7a_anotar($avisados, $novos, time());
  ftruncate($fp, 0);
  rewind($fp);
  fwrite($fp, json_encode($avisados));
  fflush($fp);
}
if (array_diff($esperados, array_keys($avisados))) z7_resposta(503, ['erro' => 'O Inter ainda não confirmou este pagamento.']);
z7_resposta(200, ['ok' => true, 'novos' => count($novos)]);
