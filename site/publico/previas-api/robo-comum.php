<?php
// Z7 Studio · acorda um robô do GitHub na hora (22/12/2026). O GitHub atrasa os robôs marcados "a cada 10 minutos"
// em 3 a 9 horas; quando o pagamento chega, o site chama o robô e a baixa sai em poucos minutos.
// A chave (Z7_ROBO_TOKEN, no segredo.php) só pode ligar os robôs deste projeto. Sem ela, nada muda: vale o horário normal.
if (is_file(__DIR__ . '/segredo.php')) require_once __DIR__ . '/segredo.php';

const Z7_ROBO_REPO = 'z7studiofotografico-jpg/z7-studio';

// true = o GitHub aceitou o pedido
function z7_acordar_robo($arquivo) {
  if (!defined('Z7_ROBO_TOKEN') || !Z7_ROBO_TOKEN) return false;
  $c = curl_init('https://api.github.com/repos/' . Z7_ROBO_REPO . '/actions/workflows/' . $arquivo . '/dispatches');
  curl_setopt_array($c, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 10,
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => [
      'Authorization: Bearer ' . Z7_ROBO_TOKEN,
      'Accept: application/vnd.github+json',
      'Content-Type: application/json',
      'User-Agent: z7-site',
    ],
    CURLOPT_POSTFIELDS => json_encode(['ref' => 'main', 'inputs' => ['motivo' => 'pagamento']]),
  ]);
  curl_exec($c);
  $st = curl_getinfo($c, CURLINFO_HTTP_CODE);
  curl_close($c);
  return $st >= 200 && $st < 300;
}
