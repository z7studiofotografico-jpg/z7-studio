<?php
// Z7 Studio · a fila das conversas do WhatsApp (28/11/2026), só para o robô do GitHub (conta de serviço = admin).
// GET → { arquivos: { "20261128-15.jsonl": ["{...}", ...] } } (as horas fechadas e a atual)
// POST apagar=<arquivo> → apaga o arquivo que o robô já colocou nos alunos
require __DIR__ . '/comum.php';
z7_exigir('admin');
$dir = dirname(__DIR__) . '/previas/wa/fila';
$nome = fn($s) => preg_replace('/[^0-9a-z.-]/', '', (string) $s);
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
  $a = $nome($_POST['apagar'] ?? '');
  if ($a && preg_match('/^\d{8}-\d{2}\.jsonl$/', $a) && is_file("$dir/$a")) @unlink("$dir/$a");
  z7_resposta(200, ['ok' => true]);
}
$out = [];
foreach (glob("$dir/*.jsonl") ?: [] as $f) {
  $linhas = array_values(array_filter(array_map('trim', file($f) ?: [])));
  $out[basename($f)] = $linhas;
}
ksort($out);
// as últimas recusas do webhook (motivo e hora), para o robô mostrar no log
$rec = dirname(__DIR__) . '/previas/wa/recusados.txt';
$recusados = is_file($rec) ? array_slice(array_filter(array_map('trim', file($rec) ?: [])), -10) : [];
z7_resposta(200, ['arquivos' => $out, 'recusados' => array_values($recusados)]);
