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
function estrela(x, y, r, c, pontas = 5, dentro = 0.45) {
  g.fillStyle = c;
  g.beginPath();
  for (let i = 0; i < pontas * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / pontas,
      t = i % 2 ? r * dentro : r;
    g.lineTo(x + t * Math.cos(a), y + t * Math.sin(a));
  }
  g.fill();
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
function pregas(x0, x1, y0, y1, n, forte = 1) {
  const l = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * l;
    g.fillStyle = linear(x, 0, x + l, 0, escuro(0.72 * forte), escuro(0.1), clara(0.12), escuro(0.25), escuro(0.72 * forte));
    g.fillRect(x, y0, l + 1.5, y1 - y0);
  }
}
function flor(x, y, r, c, giro) {
  g.save();
  g.translate(x, y);
  g.rotate(giro);
  for (const [n, z, t] of [
    [6, 1, 0.25],
    [6, 0.72, 0],
    [5, 0.45, -0.15]
  ])
    for (let i = 0; i < n; i++) {
      g.save();
      g.rotate((i * 2 * Math.PI) / n + z * 2);
      g.fillStyle = radial(0, -r * z * 0.2, r * z, mix(c, PRETO, 0.18), t > 0 ? mix(c, BRANCO, 0.55) : mix(c, BRANCO, 0.3));
      g.globalAlpha = 0.9;
      g.beginPath();
      g.ellipse(0, -r * z * 0.5, r * z * 0.36, r * z * 0.52, 0, 0, 7);
      g.fill();
      g.restore();
    }
  bola(0, 0, r * 0.14, s.ouro);
  g.restore();
}
function folha(x, y, r, giro, c) {
  g.save();
  g.translate(x, y);
  g.rotate(giro);
  g.scale(r / 100, r / 100);
  forma("M0 0Q34 -50 0 -120Q-34 -50 0 0Z", c);
  risca("M0 0L0 -108", mix(c, BRANCO, 0.4), 2);
  g.restore();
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
  claro(W, H) {
    tudo(W, H, s.fundo);
    const f = H * 0.022;
    g.fillStyle = s.cor;
    g.fillRect(0, 0, W, f);
    g.fillRect(0, H - f, W, f);
    g.fillStyle = s.ouro;
    g.fillRect(0, f + 8, W, 7);
    g.fillRect(0, H - f - 15, W, 7);
  },
  infantil(W, H) {
    tudo(W, H, linear(0, 0, 0, H, clara(0.45), s.fundo));
    for (let i = 0; i < 70; i++)
      bola(sorte() * W, sorte() * H, 8 + sorte() * 22, ["#e2574c", "#f7b52c", "#5aa83a", "#2b8fd0", BRANCO][i % 5], 0.55);
  },
  // cortina de teatro fechada, com o bandô em cima e o palco iluminado
  veludo(W, H) {
    pregas(0, W, 0, H, Math.round(W / 118));
    tudo(W, H, radial(W / 2, H * 0.42, W * 0.7, "#ffffff2e", "#00000000", "#000000a8"));
    const n = 7,
      l = W / n,
      a = H * 0.03;
    for (let i = 0; i < n; i++) {
      const x = i * l;
      forma(
        `M${x} 0H${x + l}V${a * 0.5}Q${x + l / 2} ${a * 2.1} ${x} ${a * 0.5}Z`,
        linear(x, 0, x + l, 0, escuro(0.6), clara(0.1), escuro(0.6))
      );
      risca(`M${x} ${a * 0.5}Q${x + l / 2} ${a * 2.1} ${x + l} ${a * 0.5}`, dourado(x, 0, x + l, 0), 16);
    }
    g.fillStyle = linear(0, H * 0.86, 0, H, "#6a3c1c", "#2a160a");
    g.fillRect(0, H * 0.865, W, H * 0.135);
    for (let i = 1; i < 6; i++) risca(`M0 ${H * (0.865 + i * i * 0.0048)}H${W}`, "#1c0e0670", 4);
    luz(W / 2, H * 0.92, W * 0.42, "#ffdf9a55");
  },
  estrelas(W, H) {
    tudo(W, H, linear(0, 0, W * 0.3, H, escuro(0.82), escuro(0.5), mix(clara(0.1), "#7a3fa8", 0.35), escuro(0.6)));
    for (let i = 0; i < 9; i++) luz(sorte() * W, sorte() * H, W * (0.1 + sorte() * 0.16), mix(clara(0.35), "#b06ad8", sorte()) + "38");
    for (let i = 0; i < 620; i++)
      bola(sorte() * W, sorte() * H, 1 + Math.pow(sorte(), 4) * 9, mix(BRANCO, "#ffe7a6", sorte()), 0.35 + sorte() * 0.65);
    for (let i = 0; i < 16; i++) estrela(sorte() * W, sorte() * H, 18 + sorte() * 26, "#fff8dcd0", 4, 0.12);
    for (const [x, y] of [
      [0.12, 0.09],
      [0.86, 0.2],
      [0.72, 0.045]
    ]) {
      g.fillStyle = linear(W * x, H * y, W * (x + 0.09), H * (y - 0.05), "#ffffffee", "#ffffff00");
      g.beginPath();
      g.moveTo(W * x, H * y);
      g.lineTo(W * (x + 0.09), H * (y - 0.05));
      g.lineTo(W * x + 7, H * y + 9);
      g.fill();
    }
  },
  pretoOuro(W, H) {
    tudo(W, H, radial(W / 2, H / 2, W * 0.7, "#2a2a2e", "#111113", "#050506"));
    const o = dourado(0, 0, W, H),
      e = Math.min(W, H) * 0.009;
    g.strokeStyle = o;
    for (const [d, w] of [
      [e, 10],
      [e * 1.7, 4]
    ]) {
      g.lineWidth = w;
      g.strokeRect(d, d, W - 2 * d, H - 2 * d);
    }
    // leques nos cantos de cima (embaixo ficam os textos)
    const r = Math.min(W, H) * 0.17;
    for (const [x, y, a] of [
      [0, 0, 0],
      [W, 0, 1]
    ]) {
      g.save();
      g.translate(x, y);
      g.rotate((a * Math.PI) / 2);
      g.globalAlpha = 0.9;
      forma(`M0 0H${r}A${r} ${r} 0 0 1 0 ${r}Z`, "#0b0b0d");
      for (let k = 1; k <= 4; k++) risca(`M${(r * k) / 4} 0A${(r * k) / 4} ${(r * k) / 4} 0 0 1 0 ${(r * k) / 4}`, o, k === 4 ? 9 : 4);
      for (let k = 0; k <= 8; k++)
        risca(
          `M${(r / 4) * Math.cos((k * Math.PI) / 16)} ${(r / 4) * Math.sin((k * Math.PI) / 16)}L${r * Math.cos((k * Math.PI) / 16)} ${r * Math.sin((k * Math.PI) / 16)}`,
          o,
          3
        );
      g.restore();
    }
    g.globalAlpha = 1;
    brilhos(W, H, 90, 18);
  },
  marmore(W, H) {
    tudo(W, H, linear(0, 0, W, H, "#fdfdfc", "#eef0f1", "#fafafa", "#e6e9ec"));
    desfocada(W, H, 3, 3, () => {
      for (let i = 0; i < 26; i++) {
        let x = sorte() * W * 1.2 - W * 0.1,
          y = -80;
        g.beginPath();
        g.moveTo(x, y);
        while (y < H + 80) {
          x += (sorte() - 0.36) * 230;
          y += 60 + sorte() * 150;
          g.lineTo(x, y);
        }
        g.globalAlpha = 0.16 + sorte() * 0.25;
        g.strokeStyle = mix("#8d98a3", s.cor, 0.3);
        g.lineWidth = 5 + sorte() * 46;
        g.stroke();
      }
    });
    g.globalAlpha = 1;
    for (let i = 0; i < 6; i++) {
      let x = W * (i / 5) - 200,
        y = -20;
      const p = [`M${x} ${y}`];
      while (y < H + 40) {
        x += (sorte() - 0.3) * 260;
        y += 70 + sorte() * 160;
        p.push(`L${x} ${y}`);
      }
      risca(p.join(""), dourado(0, 0, W * 0.4, H), 4 + sorte() * 5);
    }
    g.strokeStyle = dourado(0, 0, W, H);
    g.lineWidth = 16;
    g.strokeRect(40, 40, W - 80, H - 80);
  },
  // cetim branco com arcos dourados
  cetim(W, H) {
    tudo(W, H, linear(0, 0, W, H, "#f4f6f9", "#ffffff", "#dfe4ea", "#fbfcfd"));
    desfocada(W, H, 4, 7, () => {
      for (let i = 0; i < 11; i++) {
        const y = (i / 10) * H,
          t = (sorte() - 0.5) * H * 0.5;
        risca(
          `M-100 ${y}C${W * 0.3} ${y + t} ${W * 0.6} ${y - t} ${W + 100} ${y + t * 0.6}`,
          i % 2 ? "#ffffff" : mix("#c3ccd6", s.cor, 0.18),
          60 + sorte() * 90
        );
      }
    });
    const o = dourado(0, 0, W, H),
      r = W * 0.36;
    for (const [x, y] of [
      [W * 0.02, -H * 0.24],
      [W * 0.98, -H * 0.24],
      [W * 0.02, H * 1.24],
      [W * 0.98, H * 1.24]
    ]) {
      g.save();
      g.shadowColor = "#6b7a8c55";
      g.shadowBlur = 30;
      g.strokeStyle = o;
      g.lineWidth = 12;
      g.beginPath();
      g.arc(x, y, r * 0.98, 0, 7);
      g.stroke();
      g.lineWidth = 4;
      g.beginPath();
      g.arc(x + r * 0.14, y, r * 1.08, 0, 7);
      g.stroke();
      g.restore();
    }
  },
  // faixas curvas na cor do colégio com o dourado no meio
  faixas(W, H) {
    tudo(W, H, linear(0, 0, W, H, "#ffffff", "#f1f3f6", "#e6eaef"));
    const px = (x, y) => `${W * x} ${H * y}`;
    const canto = () => {
      forma(
        `M${px(0, 0.55)}C${px(0.12, 0.78)} ${px(0.4, 0.93)} ${px(0.78, 1)}H0Z`,
        linear(0, H * 0.5, W * 0.7, H, clara(0.45), clara(0.2))
      );
      forma(`M${px(0, 0.62)}C${px(0.12, 0.83)} ${px(0.36, 0.95)} ${px(0.66, 1)}H0Z`, dourado(0, H * 0.6, W * 0.6, H));
      forma(
        `M${px(0, 0.67)}C${px(0.11, 0.86)} ${px(0.33, 0.965)} ${px(0.58, 1)}H0Z`,
        linear(0, H * 0.7, W * 0.5, H, clara(0.08), s.cor, escuro(0.35))
      );
      forma(
        `M${px(0, 0.8)}C${px(0.1, 0.8)} ${px(0.22, 0.95)} ${px(0.36, 1)}H0Z`,
        linear(0, H * 0.8, W * 0.3, H, escuro(0.55), escuro(0.25))
      );
    };
    canto();
    g.save();
    g.translate(W, H);
    g.rotate(Math.PI);
    canto();
    g.restore();
  },
  ondas(W, H) {
    tudo(W, H, s.fundo);
    const camada = (y, a, c) => {
      const p = [`M0 ${H}V${y}`];
      for (let i = 0; i < 3; i++) p.push(`q${W / 12} ${-a} ${W / 6} 0t${W / 6} 0`);
      forma(p.join("") + `V${H}Z`, c);
    };
    camada(H * 0.84, H * 0.07, clara(0.72));
    camada(H * 0.88, H * -0.06, clara(0.5));
    camada(H * 0.93, H * 0.05, s.cor);
    camada(H * 0.965, H * -0.04, escuro(0.3));
    g.save();
    g.translate(W, H);
    g.rotate(Math.PI);
    camada(H * 0.93, H * 0.05, clara(0.6));
    camada(H * 0.96, H * -0.035, s.cor);
    g.restore();
  },
  moderno(W, H) {
    tudo(W, H, linear(0, 0, W, H, "#ffffff", s.fundo));
    const u = Math.min(W, H);
    const canto = () => {
      forma(`M0 0H${u * 0.62}L0 ${u * 0.62}Z`, clara(0.75));
      forma(`M0 0H${u * 0.46}L0 ${u * 0.46}Z`, s.cor);
      forma(`M0 0H${u * 0.24}L0 ${u * 0.24}Z`, escuro(0.4));
      forma(`M${u * 0.49} 0H${u * 0.51}L0 ${u * 0.51}V${u * 0.49}Z`, s.ouro);
    };
    canto();
    g.save();
    g.translate(W, H);
    g.rotate(Math.PI);
    canto();
    g.restore();
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 9; x++) {
        bola(W - 60 - x * 42, 60 + y * 42, 6, s.cor, 0.35);
        bola(60 + x * 42, H - 60 - y * 42, 6, s.cor, 0.35);
      }
  },
  // estantes de livros, fora de foco
  biblioteca(W, H) {
    desfocada(W, H, 2, 1.1, () => {
      tudo(W, H, "#2a170c");
      const n = 6,
        a = H / n;
      for (let l = 0; l < n; l++) {
        let x = 0;
        while (x < W) {
          const w = 26 + sorte() * 46,
            h = a * (0.6 + sorte() * 0.27),
            c = mix(["#7a2222", "#1f3c5c", "#2d5134", "#8a6a2c", "#4a2f57", "#6b4a2e"][(sorte() * 6) | 0], s.cor, 0.35);
          g.fillStyle = linear(x, 0, x + w, 0, mix(c, PRETO, 0.5), mix(c, BRANCO, 0.12), mix(c, PRETO, 0.4));
          g.fillRect(x, (l + 0.9) * a - h, w - 3, h);
          g.fillStyle = s.ouro;
          g.fillRect(x + 4, (l + 0.9) * a - h * 0.82, w - 11, 5);
          g.fillRect(x + 4, (l + 0.9) * a - h * 0.2, w - 11, 5);
          x += w;
        }
        g.fillStyle = linear(0, (l + 0.9) * a, 0, (l + 1) * a, "#8a5a30", "#3c210f");
        g.fillRect(0, (l + 0.9) * a, W, a * 0.1);
      }
    });
    tudo(W, H, radial(W / 2, H * 0.45, W * 0.68, "#140a0499", "#140a0480", "#0a0502d8"));
    luz(W * 0.5, 0, W * 0.4, "#ffcf7a50");
  },
  // quadro-negro com moldura de madeira e desenhos de giz
  lousa(W, H) {
    tudo(W, H, radial(W / 2, H / 2, W * 0.7, mix("#2f5d46", s.cor, 0.25), mix("#1f4031", s.cor, 0.2)));
    desfocada(W, H, 4, 8, () => {
      for (let i = 0; i < 22; i++)
        risca(
          `M${sorte() * W} ${sorte() * H}q${(sorte() - 0.5) * 900} ${(sorte() - 0.5) * 300} ${(sorte() - 0.5) * 1500} ${(sorte() - 0.5) * 260}`,
          "#ffffff10",
          90
        );
    });
    g.lineCap = "round";
    const giz = "#ffffffa8",
      u = Math.min(W, H) / 2480;
    const des = (x, y, z, giro, ...d) => {
      g.save();
      g.translate(W * x, H * y);
      g.rotate(giro);
      g.scale(z * u, z * u);
      d.forEach(p => risca(p, giz, 6 / z));
      g.restore();
    };
    des(0.052, 0.1, 1, -0.2, "M0 -34L100 0L0 34L-100 0Z", "M-52 18V56Q0 80 52 56V18", "M0 0L74 14V66");
    des(0.945, 0.1, 1.1, 0.1, "M-80 -50Q-40 -76 0 -46Q40 -76 80 -50V50Q40 24 0 54Q-40 24 -80 50Z", "M0 -46V54");
    des(0.045, 0.62, 1, 0, "M-40 60L0 -60L40 60Z", "M-22 6H22");
    des(
      0.955,
      0.58,
      1,
      0,
      "M-60 0A60 24 0 1 0 60 0A60 24 0 1 0 -60 0",
      "M-30 -52A60 24 60 1 0 30 52A60 24 60 1 0 -30 -52",
      "M30 -52A60 24 120 1 0 -30 52A60 24 120 1 0 30 -52"
    );
    des(0.05, 0.36, 1, 0.5, "M-12 -90H12V50L0 84L-12 50Z", "M-12 -66H12");
    g.lineCap = "butt";
    const m = Math.min(W, H) * 0.013;
    g.strokeStyle = linear(0, 0, W, H, "#a8713a", "#6b4120", "#b98246", "#5a3519");
    g.lineWidth = m * 2;
    g.strokeRect(0, 0, W, H);
    g.strokeStyle = "#2c1809";
    g.lineWidth = 6;
    g.strokeRect(m, m, W - 2 * m, H - 2 * m);
  },
  floral(W, H) {
    tudo(W, H, linear(0, 0, W, H, "#fffdfb", s.fundo));
    const z = Math.min(W, H) / 2480,
      verde = "#7f9f7c";
    const ramo = () => {
      for (let i = 0; i < 17; i++)
        folha(
          (60 + sorte() * 620) * z,
          (50 + sorte() * 460) * z,
          (120 + sorte() * 90) * z,
          1.2 + sorte() * 2.2,
          mix(verde, ["#4f7a5a", "#a9bf9a"][i % 2], sorte())
        );
      for (const [x, y, r, c] of [
        [130, 120, 190, s.cor],
        [410, 90, 130, clara(0.4)],
        [100, 400, 125, clara(0.5)],
        [300, 290, 105, mix(s.cor, "#ffb48f", 0.5)],
        [620, 70, 80, clara(0.25)],
        [70, 620, 78, clara(0.25)]
      ])
        flor(x * z, y * z, r * z, c, sorte() * 6);
      for (let i = 0; i < 22; i++) bola((sorte() * 860 + 20) * z, (sorte() * 660 + 20) * z, (5 + sorte() * 8) * z, s.ouro, 0.7);
    };
    ramo();
    g.save();
    g.translate(W, H);
    g.rotate(Math.PI);
    ramo();
    g.restore();
    g.strokeStyle = s.ouro;
    g.lineWidth = 5;
    g.strokeRect(54, 54, W - 108, H - 108);
  },
  aquarela(W, H) {
    tudo(W, H, "#fffefc");
    desfocada(W, H, 3, 5, () => {
      const t = [s.cor, clara(0.4), mix(s.cor, "#ff9ec2", 0.6), mix(s.cor, "#ffd98a", 0.65), mix(s.cor, "#8fd8ff", 0.6)];
      for (let i = 0; i < 90; i++) {
        const lado = i % 4,
          b = Math.pow(sorte(), 1.7);
        const x = lado < 2 ? sorte() * W : lado === 2 ? b * W * 0.2 : W - b * W * 0.2,
          y = lado === 0 ? b * H * 0.24 : lado === 1 ? H - b * H * 0.24 : sorte() * H;
        g.globalAlpha = 0.13;
        g.fillStyle = t[i % 5];
        g.beginPath();
        const r = W * (0.035 + sorte() * 0.075);
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * 2 * Math.PI,
            q = r * (0.72 + sorte() * 0.5);
          g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a));
        }
        g.fill();
      }
      g.globalAlpha = 1;
    });
    for (let i = 0; i < 80; i++)
      bola(
        sorte() * W,
        sorte() < 0.5 ? sorte() * H * 0.2 : H - sorte() * H * 0.2,
        3 + sorte() * 13,
        mix(s.cor, BRANCO, sorte() * 0.5),
        0.35
      );
  },
  // capelos para o alto e confete
  festa(W, H) {
    tudo(W, H, linear(0, 0, 0, H, escuro(0.35), s.cor, clara(0.25)));
    g.save();
    g.translate(W / 2, H * 0.55);
    for (let i = 0; i < 28; i++) {
      g.rotate((2 * Math.PI) / 28);
      forma(`M0 0L${-W * 0.035} ${-W}H${W * 0.035}Z`, i % 2 ? "#ffffff0f" : "#ffffff00");
    }
    g.restore();
    const c = ["#ffd23f", "#ff6b6b", "#4ecdc4", "#ffffff", "#ff9f1c", "#b388ff"];
    for (let i = 0; i < 260; i++) {
      g.save();
      g.translate(sorte() * W, sorte() * H);
      g.rotate(sorte() * 6);
      g.fillStyle = c[i % 6];
      g.globalAlpha = 0.85;
      if (i % 3) g.fillRect(-14, -7, 28, 14);
      else {
        g.beginPath();
        g.arc(0, 0, 10, 0, 7);
        g.fill();
      }
      g.restore();
    }
    const z = Math.min(W, H) / 2480;
    for (const [x, y, t, a] of [
      [0.06, 0.09, 1.7, -0.4],
      [0.94, 0.1, 1.7, 0.45],
      [0.035, 0.42, 1.15, 0.3],
      [0.965, 0.46, 1.15, -0.35],
      [0.05, 0.72, 1.3, -0.2],
      [0.955, 0.76, 1.3, 0.25]
    ])
      capelo(W * x, H * y, t * z, a, "#1b1b24");
  },
  cidade(W, H) {
    tudo(W, H, linear(0, 0, 0, H, escuro(0.8), escuro(0.45), mix(s.cor, "#ff9a5c", 0.45), "#ffbe7a"));
    for (let i = 0; i < 220; i++) bola(sorte() * W, Math.pow(sorte(), 1.8) * H * 0.7, 1 + Math.pow(sorte(), 3) * 6, "#fff6dc", 0.7);
    for (const [base, c, alt] of [
      [0.8, mix(escuro(0.45), "#c0704a", 0.25), 0.2],
      [0.87, escuro(0.7), 0.17],
      [0.95, escuro(0.88), 0.13]
    ]) {
      let x = -40;
      while (x < W) {
        const w = 90 + sorte() * 170,
          h = H * alt * (0.35 + sorte() * 0.95),
          y = H * base - h;
        g.fillStyle = c;
        g.fillRect(x, y, w, H - y);
        if (sorte() > 0.75) g.fillRect(x + w / 2 - 4, y - 70, 8, 70);
        for (let a = y + 26; a < H * base + 40; a += 42)
          for (let b = x + 16; b < x + w - 24; b += 34)
            if (sorte() > 0.55) {
              g.fillStyle = "#ffd98a";
              g.globalAlpha = 0.25 + sorte() * 0.6;
              g.fillRect(b, a, 15, 20);
              g.globalAlpha = 1;
            }
        x += w + 4;
      }
    }
    tudo(W, H, linear(0, H * 0.7, 0, H, "#00000000", "#00000090"));
  },
  // papel antigo com cantos trabalhados
  pergaminho(W, H) {
    tudo(W, H, radial(W / 2, H / 2, W * 0.72, "#fbf0d4", "#f1dcae", "#c99f62"));
    desfocada(W, H, 4, 9, () => {
      for (let i = 0; i < 60; i++) bola(sorte() * W, sorte() * H, 40 + sorte() * 190, sorte() < 0.5 ? "#a8763a" : "#fff8e4", 0.09);
    });
    const c = mix(s.cor, "#5a3716", 0.35),
      d = 26;
    g.strokeStyle = c;
    g.lineWidth = 12;
    g.strokeRect(d, d, W - 2 * d, H - 2 * d);
    g.lineWidth = 4;
    g.strokeRect(d + 18, d + 18, W - 2 * d - 36, H - 2 * d - 36);
    for (const [x, y, a, b] of [
      [d, d, 1, 1],
      [W - d, d, -1, 1],
      [d, H - d, 1, -1],
      [W - d, H - d, -1, -1]
    ]) {
      g.save();
      g.translate(x, y);
      g.scale(a * 0.62, b * 0.62);
      forma("M-16 -16H190V60H60V190H-16Z", "#f3dfb4");
      for (const p of [
        "M0 170C0 60 60 0 170 0",
        "M24 150C24 90 90 24 150 24C110 40 120 84 84 84C84 120 40 110 24 150Z",
        "M170 0C200 0 206 40 176 40C156 40 156 16 174 18",
        "M0 170C0 200 40 206 40 176C40 156 16 156 18 174"
      ])
        risca(p, c, 8);
      bola(40, 40, 15, s.ouro);
      g.restore();
    }
  },
  // foguete e planetas, para os pequenos
  espaco(W, H) {
    tudo(W, H, linear(0, 0, W, H, escuro(0.7), escuro(0.35), mix(s.cor, "#8a3fc0", 0.45)));
    for (let i = 0; i < 260; i++) bola(sorte() * W, sorte() * H, 2 + Math.pow(sorte(), 3) * 9, BRANCO, 0.3 + sorte() * 0.7);
    for (let i = 0; i < 14; i++) estrela(sorte() * W, sorte() * H, 20 + sorte() * 22, "#ffe066");
    const z = Math.min(W, H) / 2480,
      planeta = (x, y, r, c, anel) => {
        x *= W;
        y *= H;
        r *= z;
        g.fillStyle = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
        g.fillStyle.addColorStop(0, mix(c, BRANCO, 0.55));
        g.fillStyle.addColorStop(1, mix(c, PRETO, 0.2));
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
        if (anel) {
          g.strokeStyle = "#ffe7a6";
          g.lineWidth = r * 0.13;
          g.beginPath();
          g.ellipse(x, y, r * 1.65, r * 0.42, -0.35, -0.35, Math.PI + 0.35);
          g.stroke();
        } else
          for (const [a, b, q] of [
            [-0.3, 0.2, 0.2],
            [0.3, -0.25, 0.14],
            [0.25, 0.4, 0.17]
          ])
            bola(x + a * r, y + b * r, q * r, mix(c, PRETO, 0.3), 0.6);
      };
    planeta(0.055, 0.13, 125, "#ff8a5c", true);
    planeta(0.955, 0.36, 88, "#6fd3c0", false);
    planeta(0.04, 0.6, 74, "#ffd23f", false);
    planeta(0.965, 0.79, 105, "#ff7ab0", true);
    g.save();
    g.translate(W * 0.94, H * 0.12);
    g.rotate(0.5);
    g.scale(z * 1.25, z * 1.25);
    forma("M-34 96Q0 200 34 96Z", "#ffb02e");
    forma("M-18 96Q0 150 18 96Z", "#fff1a8");
    forma("M-50 40L-92 112L-40 92ZM50 40L92 112L40 92Z", "#e2574c");
    forma("M0 -130Q66 -50 46 96H-46Q-66 -50 0 -130Z", "#f4f7fb");
    forma("M0 -130Q30 -96 42 -56H-42Q-30 -96 0 -130Z", "#e2574c");
    bola(0, -10, 25, "#2b8fd0");
    bola(-7, -17, 8, "#d8f0ff");
    g.restore();
  }
};
// luz quente no meio do salão
function tudoDegrade(W, H) {
  luz(W * 0.5, H * 0.25, W * 0.42, "#ffcf7a66");
}
// na tela, o fundo pronto fica guardado: mexer no texto ou nas fotos não desenha tudo de novo
let guardado = null;
export function pintaCena(nome, W, H) {
  const chave = [nome, W, H, s.cor, s.ouro, s.fundo].join(),
    guarda = W * H < 9e6;
  if (guardado?.chave === chave) return tela.drawImage(guardado.c, 0, 0);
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
  (CENAS[nome] || CENAS.claro)(W, H);
  g.restore();
  if (!c) return;
  tela.drawImage(c, 0, 0);
  guardado = { chave, c };
}
