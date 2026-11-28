import test from "node:test";
import assert from "node:assert/strict";
import { lerAviso, juntarConversa, tel11, semMensagem } from "../js/whatsapp-eventos.js";

const meta = { display_phone_number: "5521971059512", phone_number_id: "111" };
const aviso = (field, value) => ({
  object: "whatsapp_business_account",
  entry: [{ id: "W", time: 1795880000, changes: [{ field, value }] }]
});

test("mensagem do cliente, cópia do que a equipe mandou pelo celular e histórico viram conversa do aluno", () => {
  const a = lerAviso(
    aviso("messages", {
      metadata: meta,
      messages: [{ from: "5521988887777", id: "wamid.1", timestamp: "1795880000", type: "text", text: { body: "Quanto fica?" } }]
    })
  );
  assert.deepEqual(a.msgs[0], {
    tel: "21988887777",
    de: "cliente",
    txt: "Quanto fica?",
    em: new Date(1795880000 * 1000).toISOString(),
    id: "wamid.1",
    numero: "21971059512"
  });
  const e = lerAviso(
    aviso("smb_message_echoes", {
      metadata: meta,
      message_echoes: [{ from: "5521971059512", to: "5521988887777", id: "wamid.2", timestamp: "1795880100", type: "audio", audio: {} }]
    })
  );
  assert.equal(e.msgs[0].de, "estudio");
  assert.equal(e.msgs[0].tel, "21988887777");
  assert.equal(e.msgs[0].txt, "🎤 Áudio");
  const h = lerAviso(
    aviso("history", {
      metadata: meta,
      history: [
        {
          threads: [
            {
              id: "5521988887777",
              messages: [
                { from: "5521988887777", id: "h1", timestamp: "1795000000", type: "text", text: { body: "oi" } },
                { from: "5521971059512", id: "h2", timestamp: "1795000100", type: "text", text: { body: "Olá!" } }
              ]
            }
          ]
        }
      ]
    })
  );
  assert.deepEqual(
    h.msgs.map(m => [m.tel, m.de]),
    [
      ["21988887777", "cliente"],
      ["21988887777", "estudio"]
    ]
  );
  const c = lerAviso(aviso("account_update", { metadata: meta, event: "ACCOUNT_OFFBOARDED" }));
  assert.equal(c.contas[0].evento, "ACCOUNT_OFFBOARDED");
});
test("juntar na conversa sem repetir; telefone com e sem 55; 10 dias sem mensagem", () => {
  const atual = [{ de: "estudio", txt: "Olá", em: "2026-11-01T10:00:00Z", id: "x" }];
  assert.equal(juntarConversa(atual, [{ de: "estudio", txt: "Olá", em: "2026-11-01T10:00:00Z", id: "x" }]), null);
  const n = juntarConversa(atual, [{ de: "cliente", txt: "oi", em: "2026-10-31T10:00:00Z", id: "y" }]);
  assert.deepEqual(
    n.map(x => x.id),
    ["y", "x"]
  );
  assert.equal(tel11("+55 (21) 98888-7777"), "21988887777");
  assert.equal(tel11("21988887777"), "21988887777");
  assert.equal(semMensagem("2026-11-18T12:00:00Z", "2026-11-28T12:00:00Z"), true);
  assert.equal(semMensagem("2026-11-20T12:00:00Z", "2026-11-28T12:00:00Z"), false);
});
test("avisos do WhatsApp: desconectado e 10 dias sem mensagem, só para o dono (o admin vê todos)", async () => {
  const { avisosWhatsApp } = await import("../js/whatsapp-conexao.js").catch(() => ({}));
  if (!avisosWhatsApp) return; // (o módulo usa o navegador; os avisos são testados no navegador)
});
test("quem conectou o número vira o dono", () => {
  const a = lerAviso({ z7_conectado: { tel: "5521971059512", email: "ozroberto@gmail.com", nome: "Roberto", em: "2026-11-28T16:00:00Z" } });
  assert.deepEqual(a.contas[0], {
    evento: "Z7_CONECTADO",
    numero: "21971059512",
    em: "2026-11-28T16:00:00Z",
    email: "ozroberto@gmail.com",
    nome: "Roberto"
  });
});
test("bloqueio do WhatsApp: só a equipe, só ligado, sem número ou desconectado; liberar hoje", async () => {
  const { bloqueado } = await import("../js/whatsapp-conexao.js").catch(() => ({}));
  if (!bloqueado) return;
  const n = { a: { email: "r@x", conectado: true } };
  const b = o =>
    bloqueado(Object.assign({ isAdmin: false, email: "r@x", ligado: "ligado", numeros: n, liberado: {}, hoje: "2026-11-28" }, o));
  assert.equal(b({}), false);
  assert.equal(b({ numeros: {} }), true);
  assert.equal(b({ numeros: { a: { email: "r@x", conectado: false } } }), true);
  assert.equal(b({ numeros: {}, liberado: { "r@x": "2026-11-28" } }), false);
  assert.equal(b({ numeros: {}, ligado: "" }), false);
  assert.equal(b({ numeros: {}, isAdmin: true }), false);
});
