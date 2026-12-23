// 🖼️ (23/12/2026) Os 20 fundos do quadro da turma, todos desenhados aqui (nenhuma imagem de fora): mudam com a cor escolhida.
// Cada cena recebe o tamanho da arte (W × H) e pinta o fundo inteiro; as fotos vêm por cima (diploma-turma.js).
import { g as tela, s, mix } from "./diploma-arte.js";

let g = tela,
  semente = 11;
const PRETO = "#000000",
  BRANCO = "#ffffff";
const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
const escuro = t => mix(s.cor, PRETO, t),
  clara = t => mix(s.cor, BRANCO, t);
function linear(x0, y0, x1, y1, ...cores) {
  const q = g.createLinearGradient(x0, y0, x1, y1);
  cores.forEach((c, i) => q.addColorStop(i / (cores.length - 1), c));
  return q;
}
function radial(x, y, r, ...cores) {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  cores.forEach((c, i) => q.addColorStop(i / (cores.length - 1), c));
  return q;
}
const tudo = (W, H, c) => {
  g.fillStyle = c;
  g.fillRect(0, 0, W, H);
};
function bola(x, y, r, c, a = 1) {
  g.globalAlpha = a;
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, Math.max(0.5, r), 0, 7);
  g.fill();
  g.globalAlpha = 1;
}
const luz = (x, y, r, c) => {
  g.fillStyle = radial(x, y, r, c, c.slice(0, 7) + "00");
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
};
const forma = (d, c) => {
  g.fillStyle = c;
  g.fill(new Path2D(d));
};
function risca(d, c, w) {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.stroke(new Path2D(d));
}
const dourado = (x0, y0, x1, y1) =>
  linear(x0, y0, x1, y1, mix(s.ouro, "#7a5212", 0.6), mix(s.ouro, "#fff0b8", 0.75), s.ouro, "#fff6d2", mix(s.ouro, "#8a5c10", 0.6));
function brilhos(W, H, n, max = 46) {
  for (let i = 0; i < n; i++) {
    const r = 3 + Math.pow(sorte(), 3) * max;
    bola(sorte() * W, Math.pow(sorte(), 1.5) * H, r, mix(s.ouro, "#fff3c0", sorte()), r > 20 ? 0.12 : 0.5 * sorte() + 0.12);
  }
}
// dos dois lados: desenha à esquerda e repete espelhado à direita
function espelho(W, fn) {
  fn();
  g.save();
  g.translate(W, 0);
  g.scale(-1, 1);
  fn();
  g.restore();
}
// cena fora de foco: desenha pequena e aumenta (fica igual em qualquer tamanho de papel)
function desfocada(W, H, z, desfoque, fn) {
  const c = document.createElement("canvas"),
    fora = g;
  c.width = Math.round(W / z);
  c.height = Math.round(H / z);
  g = c.getContext("2d");
  g.scale(1 / z, 1 / z);
  fn();
  g = fora;
  // o desfoque entra uma vez só, na imagem pequena já pronta (em cada traço seria muito lento)
  const d = document.createElement("canvas");
  d.width = c.width;
  d.height = c.height;
  const k = d.getContext("2d");
  k.filter = `blur(${desfoque}px)`;
  k.drawImage(c, 0, 0);
  g.drawImage(d, 0, 0, W, H);
}
// o capelo (chapéu de formatura), visto de frente
function capelo(x, y, z, giro, c, borla = s.ouro) {
  g.save();
  g.translate(x, y);
  g.rotate(giro);
  g.scale(z, z);
  forma("M-52 8L-46 48Q0 72 46 48L52 8L0 28Z", mix(c, PRETO, 0.35));
  forma("M0 -34L100 0L0 34L-100 0Z", c);
  risca("M0 -34L100 0L0 34L-100 0Z", mix(c, BRANCO, 0.25), 3);
  risca("M0 0Q50 8 72 14L74 58", borla, 5);
  forma("M66 54L82 54L86 92L62 92Z", borla);
  g.restore();
}
// um formando de costas, de beca e capelo, com a faixa na cor do colégio
function formando(x, chao, z) {
  g.save();
  g.translate(x, chao);
  g.scale(z, z);
  const beca = linear(-150, 0, 150, 0, "#0b0b10", "#26262f", "#101017", "#1c1c25", "#08080c");
  forma("M-46 -640Q-130 -616 -146 -520L-196 0Q0 34 196 0L146 -520Q130 -616 46 -640Z", beca);
  forma("M-146 -520L-206 -230L-150 -214L-100 -430ZM146 -520L206 -230L150 -214L100 -430Z", "#14141b");
  forma(
    "M-98 -590L-62 -604L-34 -180L-66 -140L-98 -180ZM98 -590L62 -604L34 -180L66 -140L98 -180Z",
    linear(0, -600, 0, -150, clara(0.15), escuro(0.25))
  );
  bola(0, -690, 60, "#3a241b");
  capelo(0, -746, 0.98, 0, "#17171f", mix(s.ouro, "#fff0b8", 0.3));
  g.restore();
}
function lustre(x, y, z) {
  luz(x, y + 120 * z, 900 * z, "#ffd98acc");
  for (let k = 0; k < 7; k++) {
    const w = (330 - k * 44) * z,
      yy = y + k * 46 * z;
    for (let i = 0; i < 46 - k * 5; i++) {
      const t = (i / (45 - k * 5)) * 2 - 1;
      bola(
        x + t * w,
        yy + Math.sqrt(Math.max(0, 1 - t * t)) * 60 * z + sorte() * 26 * z,
        (5 + sorte() * 9) * z,
        mix("#fff7dc", "#ffc861", sorte()),
        0.85
      );
    }
  }
}
// sombra que acompanha a escala da saída (sem argumentos, desliga)
function sombra(c = "#00000000", b = 0, y = 0, x = 0) {
  const k = g.getTransform().a;
  g.shadowColor = c;
  g.shadowBlur = b * k;
  g.shadowOffsetX = x * k;
  g.shadowOffsetY = y * k;
}
function quadro(W, H, d, c, w) {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.strokeRect(d, d, W - 2 * d, H - 2 * d);
}
const cantos = (W, H, d) => [
  [d, d, 1, 1],
  [W - d, d, -1, 1],
  [d, H - d, 1, -1],
  [W - d, H - d, -1, -1]
];
export const cobreadoDe = q => ["#6e3418", "#d98a5b", "#f6c7a2", "#b5653a", "#7a3b1c"].forEach((c, i) => q.addColorStop(i / 4, c));
function cobreado(x0, y0, x1, y1) {
  const q = g.createLinearGradient(x0, y0, x1, y1);
  cobreadoDe(q);
  return q;
}
// a textura do material: um grão fino repetido (papel, gesso, cimento)
function grao(W, H, a) {
  const c = document.createElement("canvas"),
    n = 220;
  c.width = c.height = n;
  const k = c.getContext("2d"),
    d = k.createImageData(n, n);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = sorte() * 255;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  k.putImageData(d, 0, 0);
  g.save();
  g.globalAlpha = a;
  g.globalCompositeOperation = "overlay";
  g.fillStyle = g.createPattern(c, "repeat");
  g.scale(3, 3);
  g.fillRect(0, 0, W / 3, H / 3);
  g.globalAlpha = a * 0.8;
  g.scale(4, 4);
  g.fillRect(0, 0, W / 12, H / 12);
  g.restore();
}
function junta(x0, y0, x1, y1) {
  risca(`M${x0} ${y0}L${x1} ${y1}`, "#6f7171", 7);
  risca(`M${x0 + 6} ${y0 + 6}L${x1 + 6} ${y1 + 6}`, "#ffffff55", 4);
}

export const CENAS = {
  noite(W, H) {
    tudo(W, H, radial(W / 2, H * 0.36, W * 0.75, clara(0.12), escuro(0.5), escuro(0.86)));
    espelho(W, () => {
      for (let i = 0; i < 7; i++) {
        const x = i * W * 0.021,
          l = W * 0.024;
        g.globalAlpha = 0.75 - i * 0.09;
        g.fillStyle = linear(x, 0, x + l, 0, escuro(0.75), clara(0.1), escuro(0.75));
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + l, 0);
        g.quadraticCurveTo(x + W * 0.02, H * 0.6, x + W * 0.012 - i * 9, H);
        g.lineTo(x - W * 0.012 - i * 9, H);
        g.quadraticCurveTo(x - 6, H * 0.6, x, 0);
        g.fill();
      }
    });
    g.globalAlpha = 1;
    brilhos(W, H, 190);
  },
  // o salão da formatura, fora de foco, com os formandos nas pontas (como no quadro do Roberto Lyra)
  formatura(W, H) {
    desfocada(W, H, 3, 2.2, () => {
      tudo(W, H, linear(0, 0, 0, H, "#2b170b", "#4a2a12", "#24140b", "#120b08"));
      for (let i = 0; i < 5; i++)
        risca(
          `M${W * (0.12 + i * 0.022)} ${H * 0.62}A${W * (0.38 - i * 0.022)} ${H * (0.6 - i * 0.03)} 0 0 1 ${W * (0.88 - i * 0.022)} ${H * 0.62}`,
          ["#7a4a1e", "#b07a34", "#5a3212", "#d9a85a", "#3a200e"][i],
          34
        );
      forma(
        `M${W * 0.22} ${H}V${H * 0.62}A${W * 0.28} ${H * 0.46} 0 0 1 ${W * 0.78} ${H * 0.62}V${H}Z`,
        linear(0, H * 0.1, 0, H, escuro(0.55), escuro(0.8))
      );
      espelho(W, () => {
        for (const [x, l] of [
          [0.02, 0.05],
          [0.105, 0.035]
        ]) {
          g.fillStyle = linear(W * x, 0, W * (x + l), 0, "#4a2c10", "#d8a558", "#8a5c26", "#3a210c");
          g.fillRect(W * x, H * 0.06, W * l, H * 0.94);
          g.fillStyle = "#c08a3e";
          g.fillRect(W * (x - 0.008), H * 0.05, W * (l + 0.016), H * 0.03);
        }
        luz(W * 0.09, H * 0.2, W * 0.12, "#ffbe5c99");
      });
      tudoDegrade(W, H);
    });
    desfocada(W, H, 2, 1.6, () => lustre(W / 2, H * 0.005, W / 3508));
    const z = Math.min(W, H) / 2480;
    desfocada(W, H, 2, 1.4, () => {
      const l = [0.015, 0.115, 0.2, 0.3, 0.41, 0.52, 0.63, 0.73, 0.82, 0.9, 0.985];
      l.forEach((x, i) => {
        const ponta = i === 0 || i === l.length - 1,
          perto = ponta || i % 2 === 0;
        formando(
          W * x,
          H * (perto ? 1.05 : 0.985),
          z * (ponta ? 2.05 : perto ? 1.42 : 1.2) * (0.97 + sorte() * 0.06),
          ponta ? (i ? -1 : 1) : 0
        );
      });
    });
    brilhos(W, H * 0.5, 70, 40);
    tudo(W, H, linear(0, 0, 0, H, "#00000040", "#00000010", "#00000085"));
  },
  // CLÁSSICO · papel marfim com passe-partout e filetes dourados
  marfim(W, H) {
    const u = Math.min(W, H) / 2480;
    tudo(W, H, radial(W / 2, H / 2, W * 0.72, "#f7f0e0", "#efe5cf", "#dfd0b1"));
    grao(W, H, 0.05);
    const o = dourado(0, 0, W, H);
    sombra("#5a40205a", 34, 10);
    g.fillStyle = "#fbf7ec";
    g.fillRect(96 * u, 96 * u, W - 192 * u, H - 192 * u);
    sombra();
    quadro(W, H, 60 * u, o, 9 * u);
    quadro(W, H, 116 * u, s.cor, 5 * u);
    quadro(W, H, 132 * u, o, 3 * u);
    for (const [x, y, a, b] of cantos(W, H, 116 * u)) {
      g.save();
      g.translate(x, y);
      g.scale(a * u * 0.95, b * u * 0.95);
      forma("M-8 -8H128V40H40V128H-8Z", "#fbf7ec");
      for (const d of [
        "M0 128C0 44 44 0 128 0",
        "M18 118C20 66 66 20 118 18C90 34 96 64 66 66C64 96 34 90 18 118Z",
        "M128 0C152 0 156 32 132 32C116 32 118 14 130 16",
        "M0 128C0 152 32 156 32 132C32 116 14 118 16 130"
      ])
        risca(d, s.cor, 4.5);
      bola(30, 30, 9, s.ouro);
      g.restore();
    }
  },
  // CLÁSSICO · moldura dourada entalhada com tecido adamascado dentro
  entalhada(W, H) {
    const u = Math.min(W, H) / 2480,
      b = 128 * u;
    tudo(W, H, radial(W / 2, H / 2, W * 0.7, escuro(0.18), escuro(0.5), escuro(0.72)));
    // adamascado: o mesmo ramo repetido, tom sobre tom
    const p = 330 * u;
    for (let y = 0, l = 0; y < H + p; y += p * 0.62, l++)
      for (let x = l % 2 ? 0 : p / 2; x < W + p; x += p) {
        g.save();
        g.translate(x, y);
        g.scale(p / 330, p / 330);
        g.globalAlpha = 0.16;
        for (const e of [1, -1]) {
          g.scale(e, 1);
          forma("M0 -120C40 -90 46 -50 14 -22C60 -40 96 -10 84 34C74 8 46 4 30 22C46 40 40 70 0 104Z", clara(0.28));
          g.scale(e, 1);
        }
        g.restore();
      }
    g.globalAlpha = 1;
    // o perfil da moldura: faixas de luz e sombra, frisos e contas
    const faixa = (d, e, claro) => {
      g.strokeStyle = claro ? dourado(0, 0, W, H) : mix(s.ouro, "#3a2408", 0.55);
      g.lineWidth = e;
      g.strokeRect(d + e / 2, d + e / 2, W - 2 * d - e, H - 2 * d - e);
    };
    sombra("#000000cc", 60, 16);
    faixa(0, b, true);
    sombra();
    faixa(b * 0.1, b * 0.06, false);
    faixa(b * 0.2, b * 0.5, true);
    faixa(b * 0.7, b * 0.05, false);
    faixa(b * 0.92, b * 0.08, false);
    const conta = (x, y, i, giro) => {
      g.save();
      g.translate(x, y);
      g.rotate(giro);
      g.scale(b / 128, b / 128);
      forma("M-42 18C-30 -22 30 -22 42 18C22 4 8 8 0 26C-8 8 -22 4 -42 18Z", i % 2 ? "#6b450f" : "#8a5c17");
      forma("M-36 12C-24 -20 24 -20 36 12C18 -2 6 2 0 18C-6 2 -18 -2 -36 12Z", dourado(-36, -20, 36, 20));
      g.restore();
    };
    const lado = (n, f) => Array.from({ length: n }, (_, i) => f((i + 0.5) / n, i)),
      nx = Math.round((W - 2 * b) / (96 * u)),
      ny = Math.round((H - 2 * b) / (96 * u));
    lado(nx, (t, i) => {
      conta(b + t * (W - 2 * b), b * 0.45, i, 0);
      conta(b + t * (W - 2 * b), H - b * 0.45, i, Math.PI);
    });
    lado(ny, (t, i) => {
      conta(b * 0.45, b + t * (H - 2 * b), i, -Math.PI / 2);
      conta(W - b * 0.45, b + t * (H - 2 * b), i, Math.PI / 2);
    });
    for (const [x, y, a, c] of cantos(W, H, 0)) {
      g.save();
      g.translate(x, y);
      g.scale(a * 1.5 * u, c * 1.5 * u);
      sombra("#000000aa", 20, 6);
      forma("M0 0H150C146 40 120 46 104 74C96 90 90 96 74 104C46 120 40 146 0 150Z", dourado(0, 0, 150, 150));
      sombra();
      risca("M14 128C22 74 74 22 128 14M34 112C40 78 78 40 112 34C88 52 92 66 72 72C66 92 52 88 34 112", "#6b450f", 5);
      bola(38, 38, 15, "#fff0bd");
      g.restore();
    }
  },
  // MINIMALISTA · parede de galeria
  galeria(W, H, A) {
    tudo(W, H, "#fcfcfb");
    g.fillStyle = s.cor;
    g.fillRect(A.col - 3, A.y, 5, A.h);
  },
  // MINIMALISTA · um tom só, o ano é o desenho
  ano(W, H) {
    tudo(W, H, mix("#eceef0", s.cor, 0.05));
  },
  // MINIMALISTA · preto fosco com um filete
  fosco(W, H) {
    const u = Math.min(W, H) / 2480;
    tudo(W, H, mix("#17181a", s.cor, 0.12));
    grao(W, H, 0.05);
    quadro(W, H, 62 * u, "#ffffff55", 2.5 * u);
  },
  // RELEVO · folhas de papel recortado, uma sobre a outra
  papel(W, H) {
    const tons = [escuro(0.42), escuro(0.2), s.cor, clara(0.28), clara(0.52), clara(0.74), "#fbfbf9"];
    tudo(W, H, tons[0]);
    const u = Math.min(W, H) / 2480, // a largura das camadas é a mesma nos quatro lados, deitado ou em pé
      mw = W / 2,
      mh = H / 2;
    tons.slice(1).forEach((c, i) => {
      const f = 70 + i * 50,
        r = (k, z) => (((i * 97 + k * 151) % 100) / 100 - 0.5) * z;
      // o recorte de cada folha: um contorno ondulado fechado, cada vez menor
      const p = [],
        n = 28;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 2 * Math.PI,
          e = 0.16,
          co = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), e),
          se = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), e);
        p.push([mw + co * (mw - (f - r(k, 74)) * u), mh + se * (mh - (f * 0.86 - r(k + 3, 64)) * u)]);
      }
      const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const c0 = m(p[n - 1], p[0]);
      let d = `M${c0}`;
      p.forEach((q, k) => (d += `Q${q[0]} ${q[1]} ${m(q, p[(k + 1) % n])}`));
      sombra("#00000085", 46, 20, 8);
      forma(d + "Z", c);
      sombra();
      risca(d + "Z", mix(c, BRANCO, 0.5), 3);
    });
    grao(W, H, 0.035);
  },
  // RELEVO · tábuas de madeira
  madeira(W, H) {
    const n = 6,
      a = H / n,
      base = mix("#bd8a58", s.cor, 0.16);
    desfocada(W, H, 1.6, 0.7, () => {
      for (let i = 0; i < n; i++) {
        const c = mix(base, i % 2 ? "#7a4a26" : "#dcae7c", 0.1 + sorte() * 0.16);
        g.save();
        g.beginPath();
        g.rect(0, i * a, W, a);
        g.clip();
        tudo(W, H, c);
        const nos = [
          [sorte() * W, (i + 0.3 + sorte() * 0.4) * a],
          [sorte() * W, (i + 0.3 + sorte() * 0.4) * a]
        ];
        for (let k = 0; k < 70; k++) {
          const y0 = i * a + (k / 69) * a * 1.1 - a * 0.05,
            f1 = sorte() * 6,
            esc = sorte();
          g.beginPath();
          for (let x = 0; x <= W; x += 44) {
            let y = y0 + Math.sin(x * 0.0016 + f1 * 0.15 + i) * 13 + Math.sin(x * 0.006 + f1 * 0.2) * 3;
            for (const [nx, ny] of nos) {
              const dx = (x - nx) / 210,
                dy = y0 - ny;
              y += Math.sign(dy || 1) * 34 * Math.exp(-dx * dx) * Math.exp(-Math.abs(dy) / 90);
            }
            g.lineTo(x, y);
          }
          g.globalAlpha = 0.1 + esc * 0.22;
          g.strokeStyle = esc > 0.7 ? mix(c, "#f0c896", 0.6) : mix(c, "#2a1608", 0.75);
          g.lineWidth = 2 + sorte() * 7;
          g.stroke();
        }
        g.globalAlpha = 1;
        g.restore();
        g.fillStyle = linear(0, i * a - 7, 0, i * a + 9, "#1a0d05", "#1a0d05", mix(c, BRANCO, 0.35));
        g.fillRect(0, i * a - 5, W, 11);
      }
    });
    tudo(W, H, radial(W / 2, H * 0.42, W * 0.72, "#fff0d020", "#00000000", "#1a0a0085"));
  },
  // RELEVO · gesso branco com louros em baixo-relevo
  gesso(W, H) {
    const u = Math.min(W, H) / 2480,
      c = mix("#eceae6", s.cor, 0.07);
    tudo(W, H, linear(0, 0, W, H, mix(c, BRANCO, 0.5), c, mix(c, PRETO, 0.09)));
    grao(W, H, 0.045);
    const alto = (fn, k = 1) => {
      sombra("#ffffff", 16 * k, -9 * k, -9 * k);
      fn();
      sombra(mix(c, PRETO, 0.5) + "b0", 24 * k, 13 * k, 13 * k);
      fn();
      sombra();
    };
    for (const d of [54, 104]) alto(() => quadro(W, H, d * u, c, (d === 54 ? 26 : 8) * u), 0.8);
    // um ramo de louro de cada lado do título
    espelho(W, () => {
      for (let i = 0; i < 9; i++) {
        const t = i / 8,
          x = W * 0.075 + t * t * 150 * u,
          y = (640 - t * 440) * u + (W > H ? 0 : 0);
        for (const e of [1, -1]) {
          g.save();
          g.translate(x, y - 40 * u);
          g.rotate((e * (0.95 - t * 0.3) + 0.25 * t) * 1);
          g.scale(u * (0.62 - t * 0.12), u * (0.62 - t * 0.12));
          if (y < 330 * u) alto(() => forma("M0 0C40 -44 40 -110 0 -160C-40 -110 -40 -44 0 0Z", c), 0.7);
          g.restore();
        }
      }
    });
  },
  // ABSTRATO · manchas orgânicas, assimétricas
  manchas(W, H) {
    tudo(W, H, "#faf8f4");
    const m = (x, y, r, c, sem, a = 1) => {
      semente = sem;
      const n = 7,
        p = Array.from({ length: n }, (_, i) => {
          const t = (i / n) * 2 * Math.PI,
            q = r * (0.68 + sorte() * 0.55);
          return [x * W + q * Math.cos(t) * 1.15, y * H + q * Math.sin(t)];
        }),
        k = (a1, b) => [(a1[0] + b[0]) / 2, (a1[1] + b[1]) / 2];
      let d = `M${k(p[n - 1], p[0])}`;
      p.forEach((q, i) => (d += `Q${q} ${k(q, p[(i + 1) % n])}`));
      g.globalAlpha = a;
      forma(d + "Z", c);
      g.globalAlpha = 1;
      return d + "Z";
    };
    const r = Math.min(W, H);
    m(0.93, 0.1, r * 0.46, clara(0.72), 31);
    m(1.01, 0.5, r * 0.2, s.cor, 77);
    m(0.03, 0.86, r * 0.5, mix(s.ouro, BRANCO, 0.55), 19);
    m(-0.01, 0.99, r * 0.34, s.ouro, 53);
    g.save();
    g.translate(r * 0.03, -r * 0.03);
    risca(m(0.93, 0.1, r * 0.46, "#00000000", 31), escuro(0.45), 5);
    risca(m(0.03, 0.86, r * 0.5, "#00000000", 19), escuro(0.45), 5);
    g.restore();
  },
  // ABSTRATO · feixe de curvas em movimento
  curvas(W, H, A) {
    tudo(W, H, linear(0, 0, W, H, "#fbfaf8", "#f1efec"));
    const l = A.col > 0 ? A.col * 1.0 : W;
    g.save();
    g.beginPath();
    g.rect(0, 0, A.col > 0 ? l : W, A.col > 0 ? H : (410 * W) / 2480);
    g.clip();
    tudo(W, H, linear(0, 0, l, H, escuro(0.3), escuro(0.62)));
    for (let i = 0; i < 46; i++) {
      const t = i / 45;
      g.globalAlpha = 0.16 + 0.6 * Math.pow(Math.sin(t * Math.PI), 2);
      risca(
        `M${-80 + t * 260} ${H * (0.3 + t * 0.2)}C${l * (0.3 + t * 0.9)} ${H * (0.38 + t * 0.12)} ${l * (-0.35 + t * 0.7)} ${H * (0.74 - t * 0.1)} ${l * (0.5 + t * 0.95)} ${H * (1.04 - t * 0.12)}`,
        mix(clara(0.35), s.ouro, t),
        5
      );
    }
    g.restore();
    g.globalAlpha = 1;
  },
  // ABSTRATO · pinceladas largas com folha de ouro
  pincel(W, H) {
    tudo(W, H, "#f8f6f2");
    const pincelada = (x0, y0, x1, y1, larg, c, n = 90) => {
      const dx = x1 - x0,
        dy = y1 - y0,
        q = Math.hypot(dx, dy);
      g.save();
      g.translate(x0, y0);
      g.rotate(Math.atan2(dy, dx));
      for (let i = 0; i < n; i++) {
        const y = (i / n - 0.5) * larg,
          borda = Math.abs(i / n - 0.5) * 2;
        g.globalAlpha = 0.5 + sorte() * 0.5;
        risca(
          `M${sorte() * 90 + borda * borda * 160} ${y}Q${q * 0.5} ${y + larg * 0.16} ${q - sorte() * 240 - borda * 200} ${y + sorte() * 12}`,
          mix(c, sorte() > 0.5 ? BRANCO : PRETO, sorte() * 0.2),
          (larg / n) * (0.9 + sorte() * 1.6)
        );
      }
      g.restore();
      g.globalAlpha = 1;
    };
    const r = Math.min(W, H);
    pincelada(-W * 0.06, H * 0.8, W * 0.74, H * 0.9, r * 0.3, clara(0.6));
    pincelada(-W * 0.04, H * 0.97, W * 0.52, H * 0.95, r * 0.16, s.cor);
    pincelada(W * 0.66, H * 0.07, W * 1.05, H * 0.02, r * 0.2, s.cor);
    pincelada(W * 0.84, H * 0.19, W * 1.05, H * 0.12, r * 0.08, escuro(0.5), 40);
    for (let i = 0; i < 150; i++) {
      const cima = i % 3 === 0,
        x = cima ? W * (0.64 + sorte() * 0.36) : W * sorte() * 0.72,
        y = cima ? H * sorte() * 0.13 : H * (0.79 + sorte() * 0.19),
        z = 4 + Math.pow(sorte(), 4) * 44;
      forma(
        `M${x} ${y}l${z} ${z * (sorte() - 0.3)}l${-z * 0.3} ${z * 0.8}l${-z * 0.9} ${-z * 0.2}Z`,
        [s.ouro, mix(s.ouro, "#fff2c0", 0.6), mix(s.ouro, "#6b450f", 0.4)][i % 3]
      );
    }
  },
  // INDUSTRIAL · cimento queimado com barra de cobre
  concreto(W, H) {
    const u = Math.min(W, H) / 2480;
    tudo(W, H, mix("#b4b5b4", s.cor, 0.06));
    desfocada(W, H, 6, 9, () => {
      for (let i = 0; i < 90; i++) bola(sorte() * W, sorte() * H, 60 + sorte() * 360, sorte() > 0.5 ? "#ffffff" : "#6b6d6e", 0.1);
    });
    grao(W, H, 0.12);
    // juntas da forma e os furos dos tirantes
    const nx = W > H ? 3 : 2,
      ny = W > H ? 2 : 3;
    for (let i = 1; i < nx; i++) junta((W * i) / nx, 0, (W * i) / nx, H);
    for (let i = 1; i < ny; i++) junta(0, (H * i) / ny, W, (H * i) / ny);
    for (let i = 0; i < nx; i++)
      for (const y of [0.022, 0.978])
        for (const x of [0.06, 0.94]) {
          bola(((i + x) * W) / nx, y * H, 17 * u, "#5c5e5e");
          bola(((i + x) * W) / nx + 3 * u, y * H + 4 * u, 13 * u, "#7d7f7f");
        }
    sombra("#00000080", 26, 12);
    g.fillStyle = cobreado(0, 0, W, 0);
    g.fillRect(0, 392 * u, W, 16 * u);
    sombra();
  },
  // INDUSTRIAL · grafite com a malha do projeto aparente
  grafite(W, H, A) {
    const u = Math.min(W, H) / 2480,
      p = 62 * u;
    tudo(W, H, mix("#26282b", s.cor, 0.12));
    grao(W, H, 0.06);
    g.fillStyle = "#ffffff";
    for (let x = 0, i = 0; x < W; x += p, i++) {
      g.globalAlpha = i % 5 ? 0.035 : 0.1;
      g.fillRect(x, 0, 2.5 * u, H);
    }
    for (let y = 0, i = 0; y < H; y += p, i++) {
      g.globalAlpha = i % 5 ? 0.035 : 0.1;
      g.fillRect(0, y, W, 2.5 * u);
    }
    g.globalAlpha = 1;
    if (A.col > 0) {
      g.fillStyle = cobreado(0, 0, 0, H);
      g.fillRect(A.col - 8 * u, 0, 16 * u, H);
    }
  },
  // INDUSTRIAL · chapas de aço escuro parafusadas
  aco(W, H) {
    const u = Math.min(W, H) / 2480,
      chapa = (x, y, w, h) => {
        g.save();
        g.beginPath();
        g.rect(x, y, w, h);
        g.clip();
        tudo(W, H, linear(x, y, x + w, y + h, "#4a4d51", mix("#2c2e31", s.cor, 0.2), "#3d4043", "#1f2123"));
        for (let i = 0; i < h / 5; i++) {
          g.globalAlpha = sorte() * 0.06;
          g.fillStyle = sorte() > 0.5 ? BRANCO : PRETO;
          g.fillRect(x, y + i * 5, w, 3);
        }
        g.globalAlpha = 1;
        g.restore();
        risca(`M${x + 5} ${y + h}V${y + 5}H${x + w}`, "#ffffff40", 7 * u);
        risca(`M${x} ${y + h - 3}H${x + w - 3}V${y}`, "#000000b0", 9 * u);
        for (const [a, b] of [
          [46, 46],
          [w / u - 46, 46],
          [46, h / u - 46],
          [w / u - 46, h / u - 46]
        ]) {
          const px = x + a * u,
            py = y + b * u;
          sombra("#000000", 12, 5);
          bola(px, py, 19 * u, "#55585c");
          sombra();
          g.fillStyle = radial(px - 6 * u, py - 7 * u, 26 * u, "#d7dade", "#7d8186", "#3a3d40");
          g.beginPath();
          g.arc(px, py, 17 * u, 0, 7);
          g.fill();
          g.fillStyle = "#1b1c1e";
          g.fillRect(px - 11 * u, py - 2.5 * u, 22 * u, 5 * u);
        }
      };
    const f = 14 * u,
      a = 330 * u,
      b = 350 * u;
    tudo(W, H, "#0d0e0f");
    chapa(f, f, W - 2 * f, a - f);
    chapa(f, a + f, W - 2 * f, H - a - b - 2 * f);
    chapa(f, H - b + f, W - 2 * f, b - 2 * f);
  },
  // ESCANDINAVO · arcos em tons de terra
  arcos(W, H, A) {
    const u = Math.min(W, H) / 2480;
    tudo(W, H, "#f6f0e6");
    const areia = "#ead9c0",
      salvia = "#a9b59a",
      l = A.col > 0 ? A.col : W,
      arco = (x, y, r, cores) =>
        cores.forEach((c, i) => {
          const q = r * (1 - i * 0.23);
          forma(`M${x - q} ${y + H}V${y}A${q} ${q} 0 0 1 ${x + q} ${y}V${y + H}Z`, c);
        });
    if (A.col > 0) {
      g.save();
      g.beginPath();
      g.rect(0, 0, l, H);
      g.clip();
      tudo(W, H, areia);
      // os arcos terminam antes do telefone e do site
      g.beginPath();
      g.rect(0, 0, l, H - 500 * u);
      g.clip();
      bola(l * 0.72, H * 0.525, l * 0.13, mix(s.ouro, BRANCO, 0.2));
      arco(l * 0.3, H * 0.72, l * 0.46, [clara(0.15), "#f6f0e6", clara(0.45), "#f6f0e6"]);
      arco(l * 0.86, H * 0.8, l * 0.36, [salvia, areia, mix(salvia, PRETO, 0.22)]);
      g.restore();
    } else arco(W / 2, W * 0.46 + 410 * u, W * 0.46, [areia]);
  },
  // ESCANDINAVO · ramos simples
  folhas(W, H) {
    const u = Math.min(W, H) / 2480;
    tudo(W, H, "#faf8f2");
    bola(W * 0.02, H * 0.02, 560 * u, mix("#ecdfca", s.cor, 0.06));
    bola(W * 1.0, H * 0.72, 430 * u, mix("#ecdfca", s.cor, 0.06));
    const ramo = (x, y, giro, z, c, n = 8) => {
      g.save();
      g.translate(x, y);
      g.rotate(giro);
      g.scale(z * u, z * u);
      g.lineCap = "round";
      risca("M0 0Q30 -300 0 -640", c, 7);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.7) / n;
        for (const e of [1, -1]) {
          g.save();
          g.translate(30 * Math.sin(t * Math.PI) * 0.5, -t * 620);
          g.rotate(e * (1.05 - t * 0.45));
          g.scale(1 - t * 0.35, 1 - t * 0.35);
          forma("M0 0C46 -40 46 -110 0 -164C-46 -110 -46 -40 0 0Z", c);
          g.restore();
        }
      }
      g.restore();
    };
    const verde = mix("#8fa287", s.cor, 0.35);
    ramo(W * 0.005, 640 * u, 0.62, 0.95, verde);
    ramo(-10 * u, 330 * u, 1.35, 0.72, clara(0.3), 7);
    ramo(W - 40 * u, H - 330 * u, -0.05, 1.0, verde);
    ramo(W - 20 * u, H - 330 * u, -0.42, 0.62, clara(0.3), 7);
  },
  // ECLÉTICO · azulejo geométrico de três cores com letra de cartaz antigo
  azulejo(W, H, A) {
    const [c1, c2, c3] = [s.cor, s.ouro, "#f3ead8"];
    tudo(W, H, c3);
    const z = A.col > 0 ? A.col / 4 : W / 32,
      nx = A.col > 0 ? 4 : 32,
      peca = (x, y, k) => {
        const [a, b] = [
          [c1, c3],
          [c2, c1],
          [c3, c1],
          [c1, c2]
        ][(k * 7) % 4];
        g.save();
        g.translate(x + z / 2, y + z / 2);
        g.rotate(((k % 4) * Math.PI) / 2);
        g.fillStyle = a;
        g.fillRect(-z / 2 - 0.5, -z / 2 - 0.5, z + 1, z + 1);
        const m = z / 2;
        if (k % 3 === 0) forma(`M${-m} ${-m}H${m}A${z} ${z} 0 0 1 ${-m} ${m}Z`, b);
        else if (k % 3 === 1) {
          forma(`M${-m} ${-m}A${m} ${m} 0 0 1 ${-m} ${m}Z`, b);
          forma(`M${m} ${-m}A${m} ${m} 0 0 0 ${m} ${m}Z`, b);
        } else {
          bola(0, 0, m * 0.72, b);
          bola(0, 0, m * 0.32, a);
        }
        g.restore();
      };
    const l0 = A.col > 0 ? Math.round((H * 0.5) / z) : 0,
      l1 = A.col > 0 ? Math.floor((H - (500 * Math.min(W, H)) / 2480) / z) : 1;
    // na coluna, os azulejos ficam embaixo do nome e acima dos contatos
    if (A.col > 0) {
      g.fillStyle = c1;
      g.fillRect(0, 0, A.col, H);
      for (let y = l0; y < l1; y++) for (let x = 0; x < nx; x++) peca(x * z, y * z, x * 5 + y * 3 + ((x * y) % 4));
    } else {
      g.fillStyle = c1;
      g.fillRect(0, 0, W, 410 * (W / 2480));
      for (let x = 0; x < nx; x++) peca(x * z, H - z, x * 5 + 2);
    }
  },
  // ECLÉTICO · blocos de montar, para a educação infantil
  blocos(W, H) {
    const u = Math.min(W, H) / 2480,
      [a, b, c] = [s.cor, s.ouro, "#e4572e"];
    tudo(W, H, "#fffaf0");
    const y = H - 610 * u,
      z = 305 * u;
    g.fillStyle = mix(s.cor, BRANCO, 0.82);
    g.fillRect(0, y, W, H - y);
    // os blocos ficam no canto direito de cima e na base, sem passar por baixo do texto
    const q = (x, yy, t, cor, giro = 0) => {
      g.save();
      g.translate(x, yy);
      g.rotate(giro);
      if (t === "q") {
        g.fillStyle = cor;
        g.fillRect(-z / 2, -z / 2, z, z);
      } else if (t === "c") bola(0, 0, z / 2, cor);
      else if (t === "t") forma(`M0 ${-z / 2}L${z / 2} ${z / 2}H${-z / 2}Z`, cor);
      else forma(`M${-z / 2} ${z / 2}V${-z / 2}A${z} ${z} 0 0 1 ${z / 2} ${z / 2}Z`, cor);
      g.restore();
    };
    q(z / 2, y + z / 2, "q", a);
    bola(z / 2, y + z / 2, z * 0.27, b);
    q(z / 2, y + z * 1.5, "a", c);
    q(z * 1.5, y + z * 1.5, "t", b);
    q(z * 1.5, y + z / 2, "c", c);
  }
};
// luz quente no meio do salão
function tudoDegrade(W, H) {
  luz(W * 0.5, H * 0.25, W * 0.42, "#ffcf7a66");
}
// na tela, o fundo pronto fica guardado: mexer no texto ou nas fotos não desenha tudo de novo
let guardado = null;
export function pintaCena(nome, W, H, A) {
  const chave = [nome, W, H, A.col, s.cor, s.ouro].join(),
    guarda = tela.getTransform().a <= 1; // para imprimir grande, desenha direto na resolução do papel
  if (guarda && guardado?.chave === chave) return tela.drawImage(guardado.c, 0, 0);
  guardado = null;
  semente = 11;
  g = tela;
  const c = guarda && document.createElement("canvas");
  if (c) {
    c.width = W;
    c.height = H;
    g = c.getContext("2d");
  }
  g.save();
  (CENAS[nome] || CENAS.marfim)(W, H, A);
  g.restore();
  if (!c) return;
  tela.drawImage(c, 0, 0);
  guardado = { chave, c };
}
