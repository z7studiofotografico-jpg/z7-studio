<?php
// Z7 Studio · página de pagamento para a família (03/12/2026, pedido do Adriano: o Pix colado do WhatsApp vinha com
// "https://" na frente e leigo não sabe apagar). O WhatsApp leva só ESTE link; aqui tem um botão grande "Copiar código
// Pix" (copia o código limpo), o QR Code e, no boleto, o PDF e o código de barras.
// Nada fica guardado: o código vem no próprio link. Só aceita Pix do Banco Inter (QR do bancointer.com.br com o
// dígito de conferência certo) e boleto do Inter (linha começando por 077), para ninguém usar a página com outro Pix.
//   ?t=pix|boleto &v=<centavos> &d=<AAAA-MM-DD> &n=<primeiro nome> &p=<Pix Copia e Cola> &l=<linha> &c=<código do boleto>
//   ?pdf=<código do boleto>  → o PDF do boleto, direto do Inter
require_once __DIR__ . '/comum.php';
require_once __DIR__ . '/inter-comum.php';

function z7p_crc($s) {
  $crc = 0xFFFF;
  for ($i = 0; $i < strlen($s); $i++) {
    $crc ^= ord($s[$i]) << 8;
    for ($j = 0; $j < 8; $j++) $crc = ($crc & 0x8000) ? (($crc << 1) ^ 0x1021) & 0xFFFF : ($crc << 1) & 0xFFFF;
  }
  return strtoupper(str_pad(dechex($crc), 4, '0', STR_PAD_LEFT));
}
function z7p_pix_ok($p) {
  if (strlen($p) < 40 || strlen($p) > 600 || stripos($p, 'bancointer.com.br') === false) return false;
  return substr($p, -4) === z7p_crc(substr($p, 0, -4));
}
function z7p_sai($titulo, $texto) {
  http_response_code(400);
  echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    . '<title>Z7 Studio</title><body style="font-family:system-ui;padding:24px;max-width:480px;margin:auto">'
    . '<h2>' . htmlspecialchars($titulo) . '</h2><p>' . htmlspecialchars($texto) . '</p></body>';
  exit;
}

// ---------- o PDF do boleto ----------
if (isset($_GET['pdf'])) {
  $cod = (string) $_GET['pdf'];
  if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $cod)) z7p_sai('Link inválido', 'Peça o boleto de novo para a gente no WhatsApp.');
  if (!z7i_pronto()) z7p_sai('Boleto indisponível', 'Tente de novo em instantes.');
  $tok = z7i_token('boleto-cobranca.read');
  [$st, $r] = z7i_curl('GET', '/cobranca/v3/cobrancas/' . $cod . '/pdf', null, $tok);
  $pdf = base64_decode((string) ($r['pdf'] ?? ''), true);
  if ($st >= 300 || !$pdf) z7p_sai('O banco ainda está preparando o boleto', 'Tente de novo em 1 minuto, ou pague pelo código de barras ou pelo Pix.');
  header('Content-Type: application/pdf');
  header('Content-Disposition: inline; filename="boleto-z7studio.pdf"');
  header('Cache-Control: private, max-age=600');
  echo $pdf;
  exit;
}

// ---------- a página ----------
$tipo = ($_GET['t'] ?? '') === 'boleto' ? 'boleto' : 'pix';
$pix = trim((string) ($_GET['p'] ?? ''));
$linha = preg_replace('/\D/', '', (string) ($_GET['l'] ?? ''));
$cod = (string) ($_GET['c'] ?? '');
if ($pix !== '' && !z7p_pix_ok($pix)) $pix = '';
if ($linha !== '' && !(strlen($linha) === 47 && substr($linha, 0, 3) === '077')) $linha = '';
if (!preg_match('/^[0-9a-f-]{36}$/i', $cod)) $cod = '';
if (!$pix && !$linha) z7p_sai('Link inválido', 'Peça o pagamento de novo para a gente no WhatsApp.');
$valor = max(0, (int) ($_GET['v'] ?? 0));
$venc = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) ($_GET['d'] ?? '')) ? $_GET['d'] : '';
// (03/12/2026) de quais parcelas/meses é este pagamento (em destaque, para a família saber o que está pagando)
$ref = mb_substr(trim(preg_replace('/[^\p{L}\p{N} ·\/,()+-]/u', '', (string) ($_GET['r'] ?? ''))), 0, 90);
$nome = mb_substr(preg_replace('/[^\p{L} ]/u', '', (string) ($_GET['n'] ?? '')), 0, 30);
$h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES);
$brl = $valor ? 'R$ ' . number_format($valor / 100, 2, ',', '.') : '';
$vencBr = $venc ? implode('/', array_reverse(explode('-', $venc))) : '';
$hoje = (new DateTime('now', new DateTimeZone('America/Sao_Paulo')))->format('Y-m-d');
$linhaFmt = $linha ? preg_replace('/^(\d{5})(\d{5})(\d{5})(\d{6})(\d{5})(\d{6})(\d)(\d{14})$/', '$1.$2 $3.$4 $5.$6 $7 $8', $linha) : '';
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
?><!doctype html>
<html lang="pt-BR"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Pagamento · Z7 Studio</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f1ec;color:#1d1a18}
  main{max-width:460px;margin:0 auto;padding:22px 18px 40px}
  .topo{display:flex;align-items:center;gap:10px;margin-bottom:14px}
  .topo b{font-size:20px} .topo span{color:#b3121f}
  .card{background:#fff;border-radius:16px;padding:20px;box-shadow:0 2px 10px rgba(0,0,0,.06);margin-bottom:14px}
  .valor{font-size:32px;font-weight:700;margin:4px 0}
  .cinza{color:#6b645e;font-size:15px;margin:0}
  .btn{display:block;width:100%;border:0;border-radius:12px;padding:17px;font-size:18px;font-weight:700;cursor:pointer;text-align:center;text-decoration:none;margin-top:12px}
  .verde{background:#0a8f4f;color:#fff} .verm{background:#b3121f;color:#fff} .claro{background:#efe9e2;color:#1d1a18}
  ol{padding-left:22px;margin:14px 0 0;font-size:16px;line-height:1.6}
  #qr{display:flex;justify-content:center;margin:16px 0 4px} #qr svg{width:210px;height:210px}
  .cod{width:100%;font-family:ui-monospace,monospace;font-size:12px;border:1px solid #ddd;border-radius:8px;padding:8px;color:#555;resize:none;margin-top:10px}
  .ok{display:none;text-align:center;color:#0a8f4f;font-weight:700;margin-top:8px}
  h2{font-size:18px;margin:0 0 4px}
  .ref{background:#fff4c2;border:2px solid #f0b400;border-radius:14px;padding:14px 16px;margin:12px 0 0}
  .ref small{display:block;font-size:12px;font-weight:800;letter-spacing:.06em;color:#8a5a00;text-transform:uppercase}
  .ref b{display:block;font-size:20px;line-height:1.25;margin-top:4px;color:#1d1a18}
  .rodape{text-align:center;color:#8a837c;font-size:13px}
</style></head><body><main>
<div class="topo"><b>Z7 <span>Studio</span></b></div>

<div class="card">
  <p class="cinza"><?= $nome ? 'Olá, ' . $h($nome) . '! ' : '' ?><?= $tipo === 'pix' ? 'Pagamento por Pix' : 'Boleto' ?></p>
  <?php if ($brl): ?><p class="valor"><?= $brl ?></p><?php endif; ?>
  <?php if ($tipo === 'boleto' && $vencBr): ?><p class="cinza">Vence em <?= $vencBr ?></p><?php endif; ?>
  <?php if ($tipo === 'pix'): ?><p class="cinza"><?= $venc > $hoje ? 'Este Pix vale até o dia ' . $vencBr . '.' : 'Este Pix vale por até 24 horas.' ?></p><?php endif; ?>
  <?php if ($ref): ?><div class="ref"><small>📌 Este pagamento é referente a</small><b><?= $h($ref) ?></b></div><?php endif; ?>
</div>

<?php if ($tipo === 'boleto' && ($cod || $linha)): ?>
<div class="card">
  <h2>📄 Pagar o boleto</h2>
  <?php if ($cod): ?><a class="btn verm" href="?pdf=<?= $h($cod) ?>" target="_blank" rel="noopener">Abrir o boleto (PDF)</a><?php endif; ?>
  <?php if ($linha): ?>
    <button class="btn claro" data-copia="<?= $h($linha) ?>">📋 Copiar o código de barras</button>
    <p class="cinza" style="margin-top:10px;font-size:13px;word-break:break-all"><?= $h($linhaFmt) ?></p>
  <?php endif; ?>
</div>
<?php endif; ?>

<?php if ($pix): ?>
<div class="card">
  <h2>💠 <?= $tipo === 'boleto' ? 'Ou pague na hora pelo Pix' : 'Pagar com Pix' ?></h2>
  <button class="btn verde" data-copia="<?= $h($pix) ?>">📋 Copiar código Pix</button>
  <div class="ok">Copiado ✅ Agora cole no app do seu banco</div>
  <ol>
    <li>Toque em <b>Copiar código Pix</b></li>
    <li>Abra o app do seu banco e entre em <b>Pix</b></li>
    <li>Escolha <b>Pix Copia e Cola</b>, cole e confirme</li>
  </ol>
  <div id="qr" title="Pelo computador: aponte a câmera do app do banco para este QR Code"></div>
  <p class="cinza" style="text-align:center;font-size:13px">Está no computador? Abra o app do banco no celular e leia o QR Code.</p>
  <details><summary class="cinza" style="font-size:13px">Não copiou? Ver o código</summary>
    <textarea class="cod" rows="4" readonly><?= $h($pix) ?></textarea></details>
</div>
<?php endif; ?>

<p class="rodape">A confirmação do pagamento chega para o Z7 Studio sozinha.<br>Banco Inter · STUDIO Z7 PRODUCOES LTDA</p>
</main>
<script src="qrcode.js"></script>
<script>
  var pix = <?= json_encode($pix) ?>;
  if (pix && window.qrcode) {
    var q = qrcode(0, "M");
    q.addData(pix);
    q.make();
    document.getElementById("qr").innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }
  function copiar(t, b) {
    function ok() {
      var o = b.parentNode.querySelector(".ok");
      var antes = b.textContent;
      b.textContent = "Copiado ✅";
      if (o) o.style.display = "block";
      setTimeout(function () { b.textContent = antes; }, 2500);
    }
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t).then(ok, function () { velho(t); ok(); });
    velho(t); ok();
  }
  function velho(t) {
    var a = document.createElement("textarea");
    a.value = t; a.setAttribute("readonly", ""); a.style.position = "fixed"; a.style.opacity = "0";
    document.body.appendChild(a); a.select(); a.setSelectionRange(0, t.length);
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(a);
  }
  document.querySelectorAll("[data-copia]").forEach(function (b) {
    b.addEventListener("click", function () { copiar(b.getAttribute("data-copia"), b); });
  });
</script>
</body></html>
