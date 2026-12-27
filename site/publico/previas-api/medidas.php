<?php
// Z7 Studio · as medidas da beca que o cliente manda pela página medidas.html (27/12/2026). Sem login, com limite de
// envios; quem grava no banco é o site. O banco confere de novo os campos e se o aluguel existe.
//   POST aluguelId, nome, tipo (adulto|infantil), manga, comp, larg, tamanho → { ok: true }
require_once __DIR__ . '/comum.php';
require_once __DIR__ . '/site-comum.php';
z7_cors();
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') z7_resposta(405, ['erro' => 'Use POST.']);
$txt = fn($k, $n) => mb_substr(trim(preg_replace('/\s+/u', ' ', is_string($_POST[$k] ?? null) ? $_POST[$k] : '')), 0, $n);
$num = fn($k) => round((float) str_replace(',', '.', $txt($k, 10)), 1);
$id = $txt('aluguelId', 60);
$nome = $txt('nome', 80);
$tipo = $txt('tipo', 10);
$tam = $txt('tamanho', 4);
[$manga, $comp, $larg] = [$num('manga'), $num('comp'), $num('larg')];
if (!preg_match('/^[A-Za-z0-9]{1,40}$/', $id) || $nome === '' || !in_array($tipo, ['adulto', 'infantil'], true)
  || $manga <= 0 || $manga >= 300 || $comp <= 0 || $comp >= 300 || $larg < 0 || $larg >= 400) z7_resposta(400, ['erro' => 'Confira o nome e as medidas.']);
if (!z7s_pronto()) z7_resposta(503, ['erro' => 'O envio está fora do ar.']);
if (!z7s_dentro_do_limite('medidas', $id)) z7_resposta(429, ['erro' => 'Muitos envios agora. Mande pelo WhatsApp.']);
[$st] = z7s_criar('medidasBeca', [
  'aluguelId' => ['stringValue' => $id],
  'nome' => ['stringValue' => $nome],
  'tipo' => ['stringValue' => $tipo],
  'manga' => ['doubleValue' => $manga],
  'comp' => ['doubleValue' => $comp],
  'larg' => ['doubleValue' => $larg],
  'tamanho' => ['stringValue' => $tam],
], 'em');
if ($st === 403) z7_resposta(404, ['erro' => 'Este link de medidas não vale mais.']);
if ($st !== 200) z7_resposta(502, ['erro' => 'Não deu para enviar agora.']);
z7_resposta(200, ['ok' => true]);
