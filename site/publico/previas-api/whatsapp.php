<?php
// Z7 Studio · WhatsApp (28/11/2026): recebe da Meta as conversas do WhatsApp Business da equipe ("Coexistência":
// a pessoa continua usando o app no celular e a Meta manda uma cópia de cada mensagem para cá).
// GET  (Meta, uma vez): confirma o endereço (hub.verify_token) e devolve o hub.challenge.
// POST (Meta, a cada mensagem): confere a assinatura (X-Hub-Signature-256, com o segredo do app da Meta) e guarda o
//      aviso numa fila fora da parte pública (previas/wa/fila/). O robô do GitHub (scripts/conversas-whatsapp.mjs)
//      busca a fila pelo FTP, coloca cada mensagem no aluno certo (pelo telefone) e apaga o que já colocou.
// Nada de senha no repositório: o segredo do app vem do segredo.php (o GitHub escreve ao subir o site).
if (is_file(__DIR__ . '/segredo.php')) require_once __DIR__ . '/segredo.php'; // Z7_WA_APP_SECRET

// a "palavra" que a Meta repete para confirmar o endereço (não é senha: as mensagens são conferidas pela assinatura)
const Z7_WA_VERIFICAR = 'z7studio-conversas-whatsapp';

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'GET') {
  if (($_GET['hub_mode'] ?? '') === 'subscribe' && ($_GET['hub_verify_token'] ?? '') === Z7_WA_VERIFICAR) {
    header('Content-Type: text/plain');
    echo preg_replace('/[^A-Za-z0-9_-]/', '', (string) ($_GET['hub_challenge'] ?? ''));
    exit;
  }
  http_response_code(403);
  exit;
}
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
  http_response_code(405);
  exit;
}
$corpo = file_get_contents('php://input');
// (o histórico antigo vem em pedaços grandes: até 30 MB)
if ($corpo === false || strlen($corpo) > 30 * 1024 * 1024) {
  $log = dirname(__DIR__) . '/previas/wa/recusados.txt';
  if (!is_dir(dirname($log))) @mkdir(dirname($log), 0750, true);
  @file_put_contents($log, gmdate('c') . ' grande-demais ' . strlen((string) $corpo) . "\n", FILE_APPEND | LOCK_EX);
  http_response_code(413);
  exit;
}
// sem o segredo configurado, ou com a assinatura errada: não guarda (qualquer um poderia mandar mensagens falsas)
$ass = $_SERVER['HTTP_X_HUB_SIGNATURE_256'] ?? '';
if (!defined('Z7_WA_APP_SECRET') || !hash_equals('sha256=' . hash_hmac('sha256', $corpo, Z7_WA_APP_SECRET), $ass)) {
  // anota só o motivo e a hora (sem o conteúdo), para o robô avisar no log do GitHub
  $motivo = !defined('Z7_WA_APP_SECRET') ? 'sem-segredo' : ($ass === '' ? 'sem-assinatura' : 'assinatura-errada');
  $log = dirname(__DIR__) . '/previas/wa/recusados.txt';
  if (!is_dir(dirname($log))) @mkdir(dirname($log), 0750, true);
  @file_put_contents($log, gmdate('c') . ' ' . $motivo . "\n", FILE_APPEND | LOCK_EX);
  http_response_code(401);
  exit;
}
$dir = dirname(__DIR__) . '/previas/wa/fila';
if (!is_dir($dir)) @mkdir($dir, 0750, true);
// a pasta não abre pela internet
$ht = dirname($dir) . '/.htaccess';
if (!is_file($ht)) @file_put_contents($ht, "Require all denied\nOptions -Indexes\n");
// um arquivo por hora, uma linha por aviso
$arq = $dir . '/' . gmdate('Ymd-H') . '.jsonl';
$fp = fopen($arq, 'a');
if ($fp) {
  flock($fp, LOCK_EX);
  fwrite($fp, str_replace(["\r", "\n"], ' ', $corpo) . "\n");
  flock($fp, LOCK_UN);
  fclose($fp);
}
// a Meta só quer o 200 (se demorar ou falhar, ela tenta de novo)
http_response_code(200);
echo 'ok';
