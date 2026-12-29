// Service worker do Z7 Studio: deixa o app abrir rápido (e sem internet) e recebe as notificações.
// Os arquivos do app são sempre buscados de novo na internet (sem cache do navegador), então
// uma atualização publicada aparece na próxima abertura, sem precisar trocar versão aqui
// (com sinal fraco, em até 2,5 s usa a cópia guardada e atualiza para a próxima vez).
// A lista abaixo só garante que o app abra sem internet; um teste confere que nenhum arquivo ficou de fora.
const CACHE = "z7-app";
const CDN = "z7-cdn-v1";
const SHELL = [
  "./",
  "./index.html",
  "./config.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./js/ui.js",
  "./js/leitura-unica.js",
  "./js/leituras-dia.js",
  "./js/instituicao-cadastro.js",
  "./js/pendencias-equipe.js",
  "./js/criar-senha.js",
  "./js/escolas-pr.js",
  "./js/passar-pr.js",
  "./js/previas-lote.js",
  "./js/drive-fotos.js",
  "./js/fotos-aluno.js",
  "./js/nome-aluno.js",
  "./js/cep.js",
  "./js/enviar-foto.js",
  "./js/site-previas.js",
  "./js/previas-site-lote.js",
  "./js/pagamentos-site.js",
  "./js/previas-escolher.js",
  "./js/drive-site.js",
  "./js/contrato-kits.js",
  "./js/itens-qtd.js",
  "./js/va-regua.js",
  "./js/va-cobrancas.js",
  "./js/va-pagar.js",
  "./js/inter-regras.js",
  "./js/inter-painel.js",
  "./js/inter-cobrar.js",
  "./js/becas-pagar.js",
  "./js/va-linha-frente.js",
  "./js/fichas-impressao.js",
  "./js/conferir-fotos.js",
  "./js/backup.js",
  "./js/confirmar.js",
  "./js/aluguel-alunos.js",
  "./js/aluguel-info.js",
  "./js/aluguel-do-pr.js",
  "./js/aluguel-fora.js",
  "./js/aluguel-troca.js",
  "./js/recepcionista.js",
  "./js/contrato-aluguel-doc.js",
  "./js/contrato-avulso-doc.js",
  "./js/contrato-imprimir.js",
  "./js/medidas-link.js",
  "./js/becas-ajustes.js",
  "./js/medidas-recebidas.js",
  "./js/aluguel-etapas.js",
  "./js/becas-estoque.js",
  "./js/becas-uso.js",
  "./js/estoque.js",
  "./js/catalogo.js",
  "./js/inst-excluir.js",
  "./js/nao-fechou.js",
  "./js/regras.js",
  "./js/cadastro-aluno.js",
  "./js/cadastro-regras.js",
  "./js/calc.js",
  "./js/feriados.js",
  "./js/repasse.js",
  "./js/mockup.js",
  "./js/video-quadro.js",
  "./js/enviar-computador.js",
  "./js/link-previa.js",
  "./js/kits.js",
  "./js/kits-ajustes.js",
  "./js/entrega-site.js",
  "./js/entrega-codigos.js",
  "./js/entrega-pessoas.js",
  "./js/va-quem.js",
  "./js/entrega-regras.js",
  "./js/entrega-sync.js",
  "./js/entregas-central.js",
  "./js/entregas-contas.js",
  "./js/conferir-pastas.js",
  "./js/editar-lightroom.js",
  "./js/lr-barra.js",
  "./js/lr-fotos.js",
  "./js/lr-ensinar.js",
  "./js/lr-separar.js",
  "./js/lr-numero.js",
  "./js/lr-vistas.js",
  "./js/lr-ligar.js",
  "./js/lr-cartao.js",
  "./js/lr-erros.js",
  "./js/lr-ajustes.js",
  "./js/lr-conserto.js",
  "./js/lr-moldura.js",
  "./js/lr-lupa.js",
  "./js/lr-marcas.js",
  "./js/lr-espinhas.js",
  "./js/lr-atual.js",
  "./js/lr-pendentes.js",
  "./js/lr-quantas.js",
  "./js/lr-robo.js",
  "./js/lr-conta.js",
  "./js/lr-linhas.js",
  "./js/lr-olhar.js",
  "./diploma.html",
  "./css/diploma.css",
  "./js/diploma-tela.js",
  "./js/diploma-turma.js",
  "./js/diploma-abrir.js",
  "./js/diploma-arte.js",
  "./js/diploma-calendario.js",
  "./js/diploma-cenas.js",
  "./js/diploma-modelos.js",
  "./js/leituras.js",
  "./js/funil-busca.js",
  "./js/instituicoes.js",
  "./js/agenda.js",
  "./js/vendas.js",
  "./js/util.js",
  "./js/precos.js",
  "./js/turma-ajustes.js",
  "./js/repasse-dados.js",
  "./js/repasse-agenda.js",
  "./js/pr-fases.js",
  "./js/variar.js",
  "./js/whatsapp-eventos.js",
  "./js/whatsapp-conexao.js",
  "./js/pr-fases-tela.js",
  "./js/agenda-tempo.js",
  "./js/agenda-form.js",
  "./js/pedidos.js",
  "./js/app.js",
  "./js/endereco.js",
  "./js/erros.js",
  "./js/fontes-resumo.js",
  "./js/relatorio.js",
  "./js/relatorio-alunos.js",
  "./js/precos-colegio.js",
  "./js/mockup-exemplo.js",
  "./js/fichas-aluguel.js",
  "./js/aluguel-lote.js",
  "./js/aluguel-produtos.js",
  "./js/olho-valores.js",
  "./js/busca-select.js",
  "./js/mockup-preco.js",
  "./js/prazo-atendimento.js",
  "./js/aluguel-resumo.js",
  "./js/aluno-id.js",
  "./js/colegio-nome.js",
  "./js/colegio-repetido.js",
  "./js/ensaio-id.js",
  "./js/vendas-anos.js",
  "./js/retorno.js",
  "./js/historico-dados.js",
  "./js/vendas-historico.js",
  "./js/numeros-celular.js",
  "./js/repasse-estado.js",
  "./js/repasse-equipe.js",
  "./js/repasse-consultas.js",
  "./js/atividades.js",
  "./js/tempo-uso.js",
  "./js/repasse-mensagens.js",
  "./js/repasse-cartao.js",
  "./js/repasse-janelas.js",
  "./js/repasse-form.js",
  "./js/repasse-lote.js",
  "./js/vendas-mes.js",
  "./js/link-pagamento.js",
  "./js/sinal-link.js",
  "./js/conversas-wa.js",
  "./js/conversas-analise.js",
  "./js/ensaio-passos.js",
  "./js/impressoes.js",
  "./js/impressoes-regras.js",
  "./js/impressoes-medidas.js",
  "./js/impressoes-precos.js",
  "./js/impressoes-fora.js",
  "./js/loja-site.js",
  "./js/loja-arte.js",
  "./js/folha-a3.js",
  "./js/folha-desenho.js",
  "./js/fotos-no-pc.js",
  "./js/separar-alunos.js",
  "./js/so-separar.js",
  "./js/achar-ficha.js",
  "./js/quem-esta.js",
  "./js/foto-leve.js",
  "./js/ordem-da-hora.js",
  "./js/fotos-grupo.js",
  "./js/grupo-vitrine.js",
  "./js/fotos-pessoa.js",
  "./js/sem-ficha.js",
  "./js/nomear-alunos.js",
  "./js/aluno-novo-pasta.js",
  "./js/vercomo.js",
  "./js/notificacoes.js",
  "./js/ajustes.js",
  "./js/inicio.js",
  "./js/turma-formando.js",
  "./js/instituicoes-dados.js",
  "./js/instituicoes-estado.js",
  "./js/instituicoes-form.js",
  "./js/instituicoes-agendar.js",
  "./js/agenda-estado.js",
  "./js/agenda-entregas.js",
  "./js/agenda-colegios.js",
  "./js/agenda-ensaios.js",
  "./js/agenda-relatorio.js",
  "./js/numeros.js",
  "./js/numeros-tela.js",
  "./js/turma.js",
  "./js/formaturas.js",
  "./js/formatura-mensagens.js",
  "./js/formatura-virada.js",
  "./js/contrato-ficha.js",
  "./js/contrato-colegio.js",
  "./js/contrato-form.js",
  "./js/contrato-colegio-regras.js",
  "./js/lista-compacta.js",
  "./js/funil-mensagens.js",
  "./js/fila-colegios.js",
  "./js/fichas.js",
  "./js/pessoa-janela.js",
  "./js/janela-aluno.js",
  "./js/inst-janela.js",
  "./js/janela.js",
  "./js/aluguel-janela.js",
  "./js/formaturas-fechados.js",
  "./js/aluguel-relatorio.js",
  "./js/mockup-paspatur.js",
  "./js/encarte.js",
  "./icons/paspatur-capa.jpg",
  "./icons/passos/editar.svg",
  "./icons/passos/separar.svg",
  "./icons/passos/conferir.svg",
  "./icons/passos/evento.svg",
  "./icons/impressoes/kit.svg",
  "./icons/impressoes/quadros.svg",
  "./icons/impressoes/artes.svg",
  "./js/venda-como.js",
  "./js/produtos.js",
  "./js/modulos-calc.js",
  "./js/vendas-modulos.js",
  "./js/vendas-partes.js",
  "./js/comissoes.js",
  "./js/conferir-vendas.js",
  "./js/pagamentos.js",
  "./js/pagamentos-coleta.js",
  "./js/selecao-massa.js",
  "./js/barcode.js",
  "./js/etiqueta-entrega.js",
  "./js/ajuda-vendas.js",
  "./js/alteracoes.js",
  "./js/foto-nome.js",
  "./js/juntar-colegio.js",
  "./js/edicoes.js",
  "./js/becas.js",
  "./js/funil.js",
  "./js/equipe.js",
  "./js/escolher-pessoa.js",
  "./js/mensagens.js",
  "./js/eventos.js",
  "./js/eventos-msg.js",
  "./js/evento-becas.js",
  "./js/historico-alteracoes.js",
  "./js/trava.js",
  "./js/fichas-separar.js",
  "./js/migracao.js",
  "./js/contrato.js",
  "./js/previa.js",
  "./css/app.css",
  "./css/classico.css",
  "./js/icones.js",
  "./js/rostos-motor.js",
  "./js/rostos-separar.js",
  "./js/juntar-pela-ficha.js",
  "./js/ler-ficha.js",
  "./js/hora-da-foto.js",
  "./js/reconhecimento-rosto.js",
  "./js/colegio-padronizar.js",
  "./js/resumo-gerar.js"
];

importScripts("./config.js");
importScripts(
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js"
);

self.addEventListener("install", e => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== CDN && k !== "z7-compartilhado").map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Bibliotecas de fora (Firebase, gráficos, planilha): têm a versão no endereço, então podem ficar guardadas.
const ehCDN = u => /^(www\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com)$/.test(u.hostname);
// Arquivos do próprio app: busca na internet primeiro (sem cache do navegador).
// Sinal fraco: se a internet não responder em 2,5 s, usa a cópia guardada (a resposta da internet, quando
// chegar, atualiza a cópia para a próxima vez). Só guarda resposta boa: um erro do servidor não apaga a cópia.
// Arquivo que não existe nem na cópia: página → abre o app (index.html); código → erro de rede (nunca HTML no lugar de JS).
const ESPERA_MS = 2500;
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  // (26/11/2026) "Compartilhar → Z7 Studio" no WhatsApp (Exportar conversa): guarda o arquivo até o vendedor abrir o
  // aluno e tocar em "📥 Guardar a conversa recebida" (aba Conversa)
  if (e.request.method === "POST" && url.origin === self.location.origin && /\/compartilhar\/?$/.test(url.pathname)) {
    e.respondWith(
      (async () => {
        try {
          const f = await e.request.formData();
          const arq = f.getAll("arquivo").find(x => x && typeof x !== "string");
          if (arq)
            await (
              await caches.open("z7-compartilhado")
            ).put(
              "./__conversa-recebida__",
              new Response(arq, {
                headers: {
                  "Content-Type": arq.type || "application/octet-stream",
                  "X-Nome": encodeURIComponent(arq.name || "conversa.txt")
                }
              })
            );
        } catch (_) {
          // sem o arquivo: o app abre mesmo assim
        }
        return Response.redirect("./?conversa=1#pr", 303);
      })()
    );
    return;
  }
  if (e.request.method !== "GET") return;
  if (ehCDN(url)) {
    e.respondWith(
      caches.open(CDN).then(c =>
        c.match(e.request).then(
          r =>
            r ||
            fetch(e.request).then(res => {
              if (res.ok) c.put(e.request, res.clone());
              return res;
            })
        )
      )
    );
    return;
  }
  // Modelos de reconhecimento de rosto (arquivos grandes que não mudam): usa a cópia guardada e só baixa a 1ª vez
  // (senão o app baixaria os ~37 MB toda vez que a tela de separar por rosto abrisse)
  if (url.origin === self.location.origin && url.pathname.includes("/modelos/")) {
    e.respondWith(
      caches
        .open(CDN)
        .then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => (res.ok && c.put(e.request, res.clone()), res))))
    );
    return;
  }
  if (url.origin !== self.location.origin) return;
  const pagina = e.request.mode === "navigate";
  e.respondWith(
    (async () => {
      const guardado = await caches.match(e.request, { ignoreSearch: pagina });
      const daRede = fetch(e.request, { cache: "no-cache" }).then(res => {
        if (res.ok) {
          const copia = res.clone();
          e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copia)));
        }
        return res;
      });
      const semNada = () => (pagina ? caches.match("./index.html") : Response.error());
      if (!guardado) return daRede.catch(semNada);
      let espera;
      const tempo = new Promise(r => (espera = setTimeout(() => r(guardado), ESPERA_MS)));
      const rede = daRede.then(
        // erro do servidor: fica com a cópia boa; endereço que mudou (redirecionamento): segue para o novo
        res => (res.ok || res.type === "opaqueredirect" ? res : guardado),
        () => guardado
      );
      const res = await Promise.race([rede, tempo]);
      clearTimeout(espera);
      return res;
    })()
  );
});

// Notificações (Firebase Cloud Messaging). A notificação é mostrada automaticamente;
// ao tocar nela, o app abre.
const cfg = self.Z7_CONFIG && self.Z7_CONFIG.firebase;
if (cfg && cfg.apiKey) {
  firebase.initializeApp(cfg);
  firebase.messaging();
}

self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if ("focus" in c) return c.focus();
      }
      return self.clients.openWindow("./");
    })
  );
});
