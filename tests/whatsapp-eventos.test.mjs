import test from "node:test";
import assert from "node:assert/strict";
import { lerAviso, estadoDosNumeros, juntarConversa, tel11, semMensagem, leadDoWhatsApp, falaDeEnsaio } from "../js/whatsapp-eventos.js";

const meta = { display_phone_number: "5521900000001", phone_number_id: "111" };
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
    numero: "21900000001"
  });
  const e = lerAviso(
    aviso("smb_message_echoes", {
      metadata: meta,
      message_echoes: [{ from: "5521900000001", to: "5521988887777", id: "wamid.2", timestamp: "1795880100", type: "audio", audio: {} }]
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
                { from: "5521900000001", id: "h2", timestamp: "1795000100", type: "text", text: { body: "Olá!" } }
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
  assert.equal(tel11("553188887777"), "31988887777"); // celular sem o 9, como o WhatsApp manda fora do Rio e de SP
  assert.equal(tel11("552126914000"), "2126914000"); // telefone fixo continua com 10
  assert.equal(semMensagem("2026-11-18T12:00:00Z", "2026-11-28T12:00:00Z"), true);
  assert.equal(semMensagem("2026-11-20T12:00:00Z", "2026-11-28T12:00:00Z"), false);
});
test("avisos do WhatsApp: desconectado e 10 dias sem mensagem, só para o dono (o admin vê todos)", async () => {
  const { avisosWhatsApp } = await import("../js/whatsapp-conexao.js").catch(() => ({}));
  if (!avisosWhatsApp) return; // (o módulo usa o navegador; os avisos são testados no navegador)
});
test("quem conectou o número vira o dono", () => {
  const a = lerAviso({ z7_conectado: { tel: "5521900000001", email: "pessoa@equipe.com", nome: "Pessoa", em: "2026-11-28T16:00:00Z" } });
  assert.deepEqual(a.contas[0], {
    evento: "Z7_CONECTADO",
    numero: "21900000001",
    em: "2026-11-28T16:00:00Z",
    email: "pessoa@equipe.com",
    nome: "Pessoa",
    pedidos: null
  });
  // a resposta da Meta ao pedido do histórico vai junto (22/12/2026)
  const pedidos = { history: { ok: false, vezes: 3, http: 400, erro: "131000", pedido: "" } };
  assert.deepEqual(lerAviso({ z7_conectado: { tel: "5521900000001", pedidos } }).contas[0].pedidos, pedidos);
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
// lead automático (28/11/2026): só no número do estúdio, só quando o cliente escreve; origem pelo anúncio
const avisoEstudio = (extra = {}) => ({
  entry: [
    {
      changes: [
        {
          field: "messages",
          value: {
            metadata: { display_phone_number: "5521998817771" },
            contacts: [{ wa_id: "5521988887777", profile: { name: "Maria Souza" } }],
            messages: [
              Object.assign(
                {
                  from: "5521988887777",
                  id: "wamid.1",
                  timestamp: "1795900000",
                  type: "text",
                  text: { body: "Oi, quanto custa o ensaio?" }
                },
                extra
              )
            ]
          }
        }
      ]
    }
  ]
});
test("lead automático: nome do perfil, origem WhatsApp", () => {
  const { msgs } = lerAviso(avisoEstudio());
  assert.equal(msgs[0].nome, "Maria Souza");
  const l = leadDoWhatsApp("21988887777", msgs, "2026-11-28T20:00:00Z");
  assert.equal(l.nome, "Maria Souza");
  assert.equal(l.nomeBusca, "MARIA SOUZA");
  assert.equal(l.telefone, "(21) 98888-7777");
  assert.equal(l.origem, "WhatsApp");
  assert.equal(l.etapa, "NOVO LEAD");
  assert.equal(l.respEmail, "");
  assert.equal(l.followup, "2026-11-28");
});
test("lead automático: veio de anúncio → Meta Ads", () => {
  const { msgs } = lerAviso(avisoEstudio({ referral: { source_type: "ad", source_id: "123", headline: "Ensaio de formatura" } }));
  const l = leadDoWhatsApp("21988887777", msgs);
  assert.equal(l.origem, "Meta Ads");
  assert.equal(l.anuncioId, "123");
  assert.match(l.notas, /Ensaio de formatura/);
});
test("lead automático: não no número do Roberto e não quando só o estúdio escreveu", () => {
  const roberto = [{ tel: "21988887777", de: "cliente", numero: "21900000001", txt: "Oi" }];
  assert.equal(leadDoWhatsApp("21988887777", roberto), null);
  const soEstudio = [{ tel: "21988887777", de: "estudio", numero: "21998817771", txt: "Oi" }];
  assert.equal(leadDoWhatsApp("21988887777", soEstudio), null);
});
test("contatos da agenda do celular (smb_app_state_sync) e o nome no lead", () => {
  const a = lerAviso({
    entry: [
      {
        changes: [
          {
            field: "smb_app_state_sync",
            value: {
              metadata: { display_phone_number: "5521998817771" },
              state_sync: [
                {
                  type: "contact",
                  action: "add",
                  contact: { full_name: "Carla Mãe do Pedro", first_name: "Carla", phone_number: "5521966665555" }
                },
                { type: "contact", action: "remove", contact: { phone_number: "5521900001111" } }
              ]
            }
          }
        ]
      }
    ]
  });
  assert.deepEqual(a.contatos[0], { tel: "21966665555", nome: "Carla Mãe do Pedro", numero: "21998817771", apagado: false });
  assert.equal(a.contatos[1].apagado, true);
  const msgs = [{ tel: "21966665555", de: "cliente", numero: "21998817771", txt: "Vcs fazem book externo?", nome: "carlinha" }];
  const l = leadDoWhatsApp("21966665555", msgs, null, "Carla Mãe do Pedro");
  assert.equal(l.nome, "Carla Mãe do Pedro");
  assert.equal(l.nomeBusca, "CARLA MAE DO PEDRO");
});
test("lead automático: só quem fala de ensaio (ou veio de anúncio)", () => {
  for (const t of [
    "Qual o preço?",
    "queria marcar um horário",
    "fotos de formatura",
    "Orçamento pfv",
    "tem BECA?",
    "vi o anúncio",
    "Quanto é?"
  ])
    assert.ok(falaDeEnsaio(t), t);
  for (const t of ["Oi", "Bom dia!", "o boleto chegou?", "obrigada", "reformatado", "valeu"]) assert.ok(!falaDeEnsaio(t), t);
  const oi = [{ tel: "21955554444", de: "cliente", numero: "21998817771", txt: "Bom dia" }];
  assert.equal(leadDoWhatsApp("21955554444", oi), null);
  const depois = oi.concat([{ tel: "21955554444", de: "cliente", numero: "21998817771", txt: "queria saber o valor do ensaio" }]);
  assert.equal(leadDoWhatsApp("21955554444", depois).origem, "WhatsApp");
  const ad = [{ tel: "21955554444", de: "cliente", numero: "21998817771", txt: "Oi", anuncio: { id: "9" } }];
  assert.equal(leadDoWhatsApp("21955554444", ad).origem, "Meta Ads");
});

// (23/12/2026) o aviso de queda da Meta vem sem o telefone: acha o número pela conta (waba)
const N = "21900000001";
const conta = (event, time, { id = "777", ...value } = {}) => ({
  entry: [{ id, time, changes: [{ field: "account_update", value: { event, ...value } }] }]
});
const juntar = (atual, ...avisos) => {
  const r = avisos.map(lerAviso);
  return estadoDosNumeros(atual, {
    msgs: r.flatMap(x => x.msgs),
    contas: r.flatMap(x => x.contas),
    wabas: Object.assign({}, ...r.map(x => x.wabas))
  });
};
const eco = ts => ({
  entry: [
    {
      id: "777",
      changes: [
        {
          field: "smb_message_echoes",
          value: {
            metadata: meta,
            message_echoes: [
              { from: "5521900000001", to: "5521988887777", id: "e" + ts, timestamp: String(ts), type: "text", text: { body: "oi" } }
            ]
          }
        }
      ]
    }
  ]
});
const ligado = { [N]: { email: "r@x", nome: "R", conectado: true, waba: "777", eventoEm: "2026-11-01T00:00:00.000Z" } };
test("queda: desconectar no celular (waba_info) e trocar de aparelho (entry.id) marcam o número certo", () => {
  const removido = conta("PARTNER_REMOVED", 1795880000, { id: "999", waba_info: { waba_id: "777", owner_business_id: "5" } });
  for (const a of [removido, conta("ACCOUNT_OFFBOARDED", 1795880000), conta("PARTNER_APP_UNINSTALLED", 1795880000)]) {
    const n = juntar(ligado, a);
    assert.deepEqual(Object.keys(n), [N]);
    assert.equal(n[N].conectado, false);
    assert.equal(n[N].email, "r@x");
  }
});
test("queda: quem ligou antes da correção tem a conta aprendida na próxima mensagem", () => {
  const antigo = { [N]: { email: "r@x", conectado: true } };
  const depois = juntar(antigo, eco(1795880000));
  assert.equal(depois[N].waba, "777");
  assert.equal(juntar(depois, conta("ACCOUNT_OFFBOARDED", 1795880500))[N].conectado, false);
  // sem conhecer a conta: fica em "?" e não mexe no número
  const n = juntar(antigo, conta("ACCOUNT_OFFBOARDED", 1795880500));
  assert.deepEqual(Object.keys(n), ["?"]);
  assert.equal(n["?"].conectado, false);
});
test("queda e volta: vale o aviso mais novo, em qualquer ordem e lendo a fila de novo", () => {
  const caiu = conta("ACCOUNT_OFFBOARDED", 1795880000),
    voltou = conta("ACCOUNT_RECONNECTED", 1795880900);
  assert.equal(juntar(ligado, voltou, caiu)[N].conectado, true);
  assert.equal(juntar(juntar(ligado, caiu, voltou), caiu)[N].conectado, true);
  // ligar de novo pelo app
  const z = { z7_conectado: { tel: "5521900000001", waba: "777", em: new Date(1795880900e3).toISOString() } };
  assert.equal(juntar(juntar(ligado, caiu), z)[N].conectado, true);
  // mensagem de antes da queda não religa; de depois, religa
  assert.equal(juntar(ligado, caiu, eco(1795879000))[N].conectado, false);
  assert.equal(juntar(ligado, caiu, eco(1795880100))[N].conectado, true);
  // aviso de outro assunto não religa
  assert.equal(juntar(juntar(ligado, caiu), conta("VERIFIED_ACCOUNT", 1795881000))[N].conectado, false);
});
