// ═════════════════════════════════════════════════════════════════════════════
//  PLANOS DA DEMONSTRAÇÃO — Prata, Ouro e Diamante (TF Solutions)
//  O cliente troca o plano no topo do painel e vê na hora o que cada um libera.
//  Só existe na demonstração: num cliente de verdade, o painel vem com o plano contratado.
// ═════════════════════════════════════════════════════════════════════════════
(() => {
    const NIVEL = { prata: 1, ouro: 2, diamante: 3 };
    const CHAVE_PLANO = "usina_plano_demo";
    const WHATS_TF = typeof TF_SOLUTIONS_WHATSAPP !== "undefined" ? TF_SOLUTIONS_WHATSAPP : "5551982165186";

    // Mesmos planos e valores da tabela da TF Solutions
    const PLANOS = [
        {
            id: "prata", nome: "Prata", emoji: "🥈", mensal: 97, etiqueta: "Catálogo e pedidos no WhatsApp",
            resumo: "Sua vitrine online: produtos organizados num link e pedidos prontos no WhatsApp.",
            itens: [
                "Catálogo com fotos, preços e categorias, com a cara da sua marca",
                "Carrinho que soma o total do pedido",
                "Pedido chega pronto no seu WhatsApp",
                "Link próprio de cada produto e prévia com foto no WhatsApp",
                "Painel para trocar produtos, preços, fotos, banner, textos e cores",
                "Painel de pedidos: veja cada pedido chegando e mude a etapa",
                "Horário de funcionamento e pausa rápida dos pedidos",
                "Taxa de entrega por bairro e retirada com dias e horários",
                "Suporte mensal: correção de erros e atendimento pelo WhatsApp",
            ],
            bonus: ["Painel com o seu logo, instalado no celular como aplicativo"],
        },
        {
            id: "ouro", nome: "Ouro", emoji: "🥇", mensal: 147, destaque: true, etiqueta: "Mais escolhido: avisos, impressora e post do dia",
            resumo: "Pedidos e divulgação no controle, para quem vende todo dia.",
            itens: [
                "Tudo do plano Prata",
                "Confirmação e aviso ao cliente no WhatsApp a cada etapa do pedido",
                "Impressão do pedido em impressora térmica",
                "Tamanhos, sabores, adicionais e combos",
                "Entrega grátis em ruas que você escolhe e bloqueio de horários",
                "Avaliações dos clientes, com link para o seu Google",
                "Pausa com aviso de muitos pedidos",
                "2 alterações de layout por mês feitas pela TF",
            ],
            bonus: ["Post do dia pronto para os grupos e o status", "Kit de lançamento: arte anunciando o seu catálogo novo e QR Code para imprimir, feitos pela TF"],
        },
        {
            id: "diamante", nome: "Diamante", emoji: "💎", mensal: 247, etiqueta: "Balcão, estoque e relatórios",
            resumo: "A loja completa na sua mão: balcão, online, estoque e relatórios.",
            itens: [
                "Tudo do plano Ouro",
                "PDV para vendas no balcão",
                "Controle de estoque do que aparece no site",
                "Relatórios com gráficos e clientes que mais compram",
                "Pedido marcado como pago indo direto para o caixa, endereço para o motoboy e pedidos do WhatsApp lançados no painel",
                "4 alterações de layout por mês e atendimento prioritário",
                "Um recurso sob medida para o seu ramo",
            ],
            bonus: ["Relatório do mês em PDF e planilha das vendas, prontos para o contador ou para a sua planilha", "Perfil da Empresa no Google configurado, para aparecer no Maps", "Treinamento por chamada para você e a sua equipe"],
        },
    ];
    const planoPor = (id) => PLANOS.find((p) => p.id === id);
    const reais = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0 });

    // O que cada tela do painel precisa e o que ela faz (texto do cadeado)
    const PAGINAS = {
        post: { plano: "ouro", titulo: "Post do dia", texto: "Marque o que tem no fim de semana e a imagem para os grupos e o status fica pronta sozinha, com o link do cardápio." },
        vender: { plano: "diamante", titulo: "PDV: vendas no balcão", texto: "Venda de balcão com troco, que já baixa o estoque e entra no caixa do dia." },
        caixa: { plano: "diamante", titulo: "Caixa: entradas e saídas", texto: "Vendas do site e do balcão entram sozinhas. Você anota carne, carvão, gás e bebidas e vê quanto sobrou." },
        relatorio: { plano: "diamante", titulo: "Relatório do mês", texto: "Lucro do mês, mais vendidos, dias e horários de pico e para onde foi o dinheiro, com PDF e envio pelo WhatsApp." },
    };

    // Partes de telas liberadas (seletor → plano mínimo e texto)
    const PARTES = [
        // Início
        { sel: "#pg-inicio .cartao-demanda", plano: "ouro", texto: "Pausa com aviso de muitos pedidos: o site avisa que as respostas podem demorar." },
        { sel: "#pg-inicio .chamada-post", plano: "ouro", texto: "Post do dia pronto para os grupos e o status (bônus do Ouro)." },
        { sel: "#pg-inicio .grupo-resumo-inicio", plano: "diamante", texto: "Quanto entrou, saiu e sobrou hoje, o que precisa preparar e os movimentos do dia." },
        { sel: '#pg-inicio .atalho[data-ir="vender"]', plano: "diamante", mini: true },
        { sel: "#pg-inicio #atalho-gasto", plano: "diamante", mini: true },
        // Pedidos: aviso ao cliente a cada etapa e impressão são do Ouro
        { sel: "#lista-pedidos .btn-avisar", plano: "ouro", mini: true },
        { sel: "#lista-pedidos .btn-imprimir-demo", plano: "ouro", mini: true },
        // Produtos
        { sel: "#pg-estoque .aviso-estoque-plano", plano: "diamante", texto: "Controle de quantidade: botões + e −, aviso de \"acabando\" e o produto sai do site sozinho quando acaba." },
        { sel: '#filtro-estoque [data-filtro="baixo"]', plano: "diamante", mini: true },
        { sel: "#jn-produto .linha-estoque", plano: "diamante", texto: "Quantidade em estoque e aviso de \"acabando\"." },
        { sel: "#jn-produto details.mais-opcoes", plano: "ouro", texto: "Tamanhos (P e G), sabores, adicionais, combos e produtos sob encomenda." },
        // Celular
        { sel: '#pg-mais .atalho[data-ir="post"]', plano: "ouro", mini: true },
        { sel: '#pg-mais .atalho[data-ir="relatorio"]', plano: "diamante", mini: true },
    ];
    // Blocos dos Ajustes, achados pelo título
    const AJUSTES = [
        { titulo: "Cupons", plano: "ouro", texto: "Cupons de desconto para o cliente usar no carrinho." },
        { titulo: "Mensagens para a cliente", plano: "ouro", texto: "Confirmação e aviso ao cliente no WhatsApp a cada etapa do pedido." },
        { titulo: "Período só retirada", plano: "ouro", texto: "Bloqueio de horários e datas especiais só com retirada." },
        { titulo: "Encomendas e sinal", plano: "ouro", texto: "Encomendas com data e sinal." },
        { titulo: "Vitrine de Natal", esconder: true },
    ];

    let plano = localStorage.getItem(CHAVE_PLANO);
    if (!NIVEL[plano]) plano = "diamante";
    const liberado = (min) => NIVEL[plano] >= NIVEL[min];

    // ── Monta as peças que não existem no HTML original ──────────────────────
    function prepararHtml() {
        // Início: junta as chaves num grupo só e o resumo do dia em outro
        const inicio = document.getElementById("pg-inicio");
        if (inicio && !inicio.querySelector(".grupo-chaves-inicio")) {
            const chaves = [...inicio.querySelectorAll(":scope > label.interruptor, :scope > .tele-momento-hora")];
            if (chaves.length) {
                const g = document.createElement("div");
                g.className = "grupo-chaves-inicio";
                chaves[0].before(g);
                chaves.forEach((c) => g.appendChild(c));
            }
            const sub = [...inicio.querySelectorAll(":scope > .subtitulo")].find((p) => /Resumo de hoje/.test(p.textContent));
            if (sub) {
                const g = document.createElement("div");
                g.className = "grupo-resumo-inicio";
                sub.before(g);
                const partes = [sub, inicio.querySelector(":scope > .cartoes-numeros"), inicio.querySelector(":scope > #linha-mes"),
                    ...[...inicio.querySelectorAll(":scope > .bloco")]];
                partes.filter(Boolean).forEach((c) => g.appendChild(c));
                // os atalhos ficam fora do grupo (cada um tem o seu cadeado)
                const atalhos = g.querySelector(".atalhos");
                if (atalhos) g.before(atalhos);
            }
        }
        // Produtos: faixa explicando o controle de estoque
        const est = document.getElementById("pg-estoque");
        if (est && !est.querySelector(".aviso-estoque-plano")) {
            const d = document.createElement("div");
            d.className = "aviso-estoque-plano bloco";
            d.innerHTML = '<p><b>Controle de estoque ligado.</b> Use + e − para a quantidade de cada produto. Quando acaba, ele aparece como "Acabou" no site.</p>';
            est.querySelector(".subtitulo")?.after(d);
        }
        // Janela do produto: marca as linhas de estoque e de encomenda
        document.getElementById("jp-estoque")?.closest(".linha-2")?.classList.add("linha-estoque");
        // Ajustes: marca cada bloco pelo título
        const blocos = [...document.querySelectorAll("#pg-ajustes > .bloco")];
        AJUSTES.forEach((a) => {
            const b = a.primeiro ? blocos[0] : blocos.find((x) => x.querySelector("h2")?.textContent.includes(a.titulo));
            if (!b) return;
            if (a.esconder) { b.classList.add("plano-escondido"); return; }
            b.dataset.planoMin = a.plano;
            b.dataset.planoTexto = a.texto;
        });
    }

    // ── Barra de planos no topo ──────────────────────────────────────────────
    function montarBarra() {
        const barra = document.createElement("div");
        barra.className = "barra-planos";
        barra.innerHTML = `
            <span class="bp-rotulo"><i class="fa-solid fa-eye"></i> Demonstração · veja o painel no plano:</span>
            <div class="bp-botoes" role="radiogroup" aria-label="Plano">
                ${PLANOS.map((p) => `<button type="button" role="radio" data-plano="${p.id}" class="bp-${p.id}">${p.emoji} ${p.nome}<small>${reais(p.mensal)}/mês</small></button>`).join("")}
            </div>
            <button type="button" class="bp-comparar" id="bp-comparar"><i class="fa-solid fa-table-columns"></i> Comparar planos</button>`;
        const topo = document.querySelector("#app .topo");
        topo.after(barra);
        barra.addEventListener("click", (e) => {
            const b = e.target.closest("[data-plano]");
            if (b) trocarPlano(b.dataset.plano);
            if (e.target.closest("#bp-comparar")) abrirComparativo();
        });
    }

    // ── Janela "Comparar planos" ─────────────────────────────────────────────
    function montarComparativo() {
        const j = document.createElement("div");
        j.className = "comparativo-fundo";
        j.id = "comparativo";
        j.hidden = true;
        j.innerHTML = `
            <div class="comparativo" role="dialog" aria-modal="true" aria-labelledby="cmp-titulo">
                <button class="janela-fechar" type="button" data-cmp-fechar aria-label="Fechar">&times;</button>
                <h2 id="cmp-titulo">Escolha o plano do tamanho da sua loja</h2>
                <p class="cmp-sub">Valores a partir de, por mês. A implantação é combinada na proposta, conforme o tamanho do projeto.</p>
                <div class="cmp-grade">
                    ${PLANOS.map((p) => `
                    <div class="cmp-plano cmp-${p.id}${p.destaque ? " destaque" : ""}">
                        ${p.destaque ? '<span class="cmp-selo">Mais escolhido</span>' : ""}
                        <span class="cmp-atual"><i class="fa-solid fa-eye"></i> Você está vendo este</span>
                        <h3>${p.emoji} ${p.nome}</h3>
                        <p class="cmp-etiqueta">${p.etiqueta}</p>
                        <p class="cmp-resumo">${p.resumo}</p>
                        <p class="cmp-preco"><small class="cmp-apartir">a partir de</small>${reais(p.mensal)}<small>/mês</small></p>
                        <p class="cmp-impl">+ implantação combinada na proposta</p>
                        <ul>${p.itens.map((i) => `<li><i class="fa-solid fa-check"></i> ${i}</li>`).join("")}</ul>
                        <p class="cmp-bonus-titulo">🎁 Bônus</p>
                        <ul class="cmp-bonus">${p.bonus.map((i) => `<li><i class="fa-solid fa-gift"></i> ${i}</li>`).join("")}</ul>
                        <button type="button" class="btn btn-claro" data-cmp-ver="${p.id}"><i class="fa-solid fa-eye"></i> Ver o painel no ${p.nome}</button>
                        <a class="btn btn-ouro" target="_blank" rel="noopener" href="https://wa.me/${WHATS_TF}?text=${encodeURIComponent(`Olá! Vi a demonstração da Usina dos Assados e quero o plano ${p.nome}.`)}"><i class="fa-brands fa-whatsapp"></i> Quero o ${p.nome}</a>
                    </div>`).join("")}
                </div>
                <p class="cmp-rodape">Sistema desenvolvido por TF Solutions · Cachoeirinha/RS</p>
            </div>`;
        document.body.appendChild(j);
        j.addEventListener("click", (e) => {
            if (e.target === j || e.target.closest("[data-cmp-fechar]")) fecharComparativo();
            const v = e.target.closest("[data-cmp-ver]");
            if (v) { trocarPlano(v.dataset.cmpVer); fecharComparativo(); }
        });
        document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !j.hidden) fecharComparativo(); });
    }
    const abrirComparativo = () => { document.getElementById("comparativo").hidden = false; document.body.classList.add("cmp-aberto"); };
    const fecharComparativo = () => { document.getElementById("comparativo").hidden = true; document.body.classList.remove("cmp-aberto"); };

    // ── Cadeados ─────────────────────────────────────────────────────────────
    function capa(min, titulo, texto, mini) {
        const p = planoPor(min);
        const d = document.createElement("div");
        d.className = "trava-capa" + (mini ? " mini" : "");
        d.innerHTML = mini
            ? `<span class="trava-selo trava-${p.id}"><i class="fa-solid fa-lock"></i> ${p.nome}</span>`
            : `<div class="trava-cartao">
                    <span class="trava-selo trava-${p.id}"><i class="fa-solid fa-lock"></i> Plano ${p.nome}</span>
                    ${titulo ? `<strong>${titulo}</strong>` : ""}
                    <p>${texto || ""}</p>
                    <div class="trava-botoes">
                        <button type="button" class="btn btn-ouro" data-liberar="${p.id}"><i class="fa-solid fa-unlock"></i> Ver no plano ${p.nome}</button>
                        <button type="button" class="btn btn-claro" data-comparar>Comparar planos</button>
                    </div>
                    <small>${p.emoji} ${p.nome}: ${reais(p.mensal)}/mês + implantação combinada na proposta</small>
               </div>`;
        d.addEventListener("click", (e) => {
            e.preventDefault(); e.stopPropagation();
            const l = e.target.closest("[data-liberar]");
            if (l) return trocarPlano(l.dataset.liberar);
            if (e.target.closest("[data-comparar]") || mini) return mini ? mostrarAvisoMini(min) : abrirComparativo();
        });
        return d;
    }
    function mostrarAvisoMini(min) {
        const p = planoPor(min);
        if (confirm(`🔒 Este recurso é do plano ${p.nome} (${reais(p.mensal)}/mês).\n\nQuer ver o painel no plano ${p.nome}?`)) trocarPlano(min);
    }
    function travar(el, min, titulo, texto, mini) {
        if (el.classList.contains("trava")) return;
        el.classList.add("trava", mini ? "trava-mini" : "trava-bloco");
        el.dataset.travaPlano = min;
        el.appendChild(capa(min, titulo, texto, mini));
    }
    function destravarTudo() {
        document.querySelectorAll(".trava-capa").forEach((c) => c.remove());
        document.querySelectorAll(".trava").forEach((el) => { el.classList.remove("trava", "trava-mini", "trava-bloco", "trava-pagina"); delete el.dataset.travaPlano; });
        document.querySelectorAll(".trava-icone").forEach((i) => i.remove());
    }

    function aplicar() {
        destravarTudo();
        document.body.classList.remove("pl-prata", "pl-ouro", "pl-diamante");
        document.body.classList.add("pl-" + plano);
        document.querySelectorAll(".cmp-plano").forEach((c) => c.classList.toggle("atual", c.classList.contains("cmp-" + plano)));
        document.querySelectorAll(".barra-planos [data-plano]").forEach((b) => {
            const ativo = b.dataset.plano === plano;
            b.classList.toggle("ativo", ativo);
            b.setAttribute("aria-checked", ativo ? "true" : "false");
        });
        // Telas inteiras
        Object.entries(PAGINAS).forEach(([pg, info]) => {
            if (liberado(info.plano)) return;
            const sec = document.getElementById("pg-" + pg);
            if (sec) {
                sec.classList.add("trava", "trava-pagina");
                sec.dataset.travaPlano = info.plano;
                sec.prepend(capa(info.plano, info.titulo, info.texto));
            }
            document.querySelectorAll(`#menu button[data-pagina="${pg}"]`).forEach((b) => {
                const i = document.createElement("i");
                i.className = "fa-solid fa-lock trava-icone trava-" + info.plano;
                b.appendChild(i);
            });
        });
        // Partes
        PARTES.forEach((t) => document.querySelectorAll(t.sel).forEach((el) => { if (!liberado(t.plano)) travar(el, t.plano, "", t.texto, t.mini); }));
        document.querySelectorAll("#pg-ajustes > .bloco[data-plano-min]").forEach((b) => {
            if (!liberado(b.dataset.planoMin)) travar(b, b.dataset.planoMin, "", b.dataset.planoTexto);
        });
    }

    function trocarPlano(novo) {
        if (!NIVEL[novo]) return;
        plano = novo;
        localStorage.setItem(CHAVE_PLANO, novo);
        aplicar();
        const p = planoPor(novo);
        avisar(`${p.emoji} Agora você está vendo o painel no plano ${p.nome}`);
    }

    let timerAviso = null;
    function avisar(texto) {
        let t = document.getElementById("aviso-plano");
        if (!t) { t = document.createElement("div"); t.id = "aviso-plano"; t.className = "aviso-plano"; t.setAttribute("role", "status"); document.body.appendChild(t); }
        t.textContent = texto;
        t.classList.add("visivel");
        clearTimeout(timerAviso);
        timerAviso = setTimeout(() => t.classList.remove("visivel"), 2600);
    }


    // ── Impressão do pedido (plano Ouro): cupom de 80 mm numa janela de impressão ──
    function adicionarImprimir() {
        if (typeof pedidos === "undefined") return;
        document.querySelectorAll("#lista-pedidos article.pedido").forEach((art) => {
            if (art.querySelector(".btn-imprimir-demo")) return;
            const b = document.createElement("button");
            b.type = "button";
            b.className = "btn btn-claro btn-pequeno btn-imprimir-demo";
            b.innerHTML = '<i class="fa-solid fa-print"></i> Imprimir pedido';
            b.addEventListener("click", () => imprimirPedido(art.dataset.doc));
            (art.querySelector(".pedido-corpo") || art).appendChild(b);
        });
    }
    function imprimirPedido(docId) {
        const p = (typeof pedidos !== "undefined" ? pedidos : []).find((x) => x.docId === docId);
        if (!p) return;
        const w = window.open("", "_blank", "width=380,height=640");
        if (!w) return;
        const d = w.document;
        d.title = "Pedido " + (p.codigo || "");
        const st = d.createElement("style");
        st.textContent = "body{font-family:monospace;width:72mm;margin:0 auto;padding:8px;font-size:13px}h1{font-size:16px;text-align:center;margin:4px 0}p{margin:3px 0}hr{border:0;border-top:1px dashed #000}.l{display:flex;justify-content:space-between;gap:8px}.t{font-weight:bold;font-size:15px}";
        d.head.appendChild(st);
        const add = (tag, txt, cls) => { const e = d.createElement(tag); if (txt !== undefined) e.textContent = txt; if (cls) e.className = cls; d.body.appendChild(e); return e; };
        const linha = (a, b, cls) => { const e = add("div", undefined, "l" + (cls ? " " + cls : "")); const x = d.createElement("span"); x.textContent = a; const y = d.createElement("span"); y.textContent = b; e.append(x, y); };
        const brl = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
        add("h1", "USINA DOS ASSADOS");
        add("p", "Pedido " + (p.codigo || "") + " · " + new Date(p.criadoEm || Date.now()).toLocaleString("pt-BR"));
        add("hr");
        add("p", "Cliente: " + (p.cliente || ""));
        add("p", "Telefone: " + (p.telefone || ""));
        add("p", p.tipoEntrega === "Entrega" ? "ENTREGA: " + (p.endereco || "") + " — " + (p.bairro || "") : "RETIRADA: " + (p.retirada || ""));
        add("hr");
        (p.itens || []).forEach((i) => linha(i.quantidade + "x " + i.nome, brl(i.preco * i.quantidade)));
        add("hr");
        if (Number(p.frete)) linha("Entrega", brl(p.frete));
        if (Number(p.desconto)) linha("Desconto", "- " + brl(p.desconto));
        linha("TOTAL", brl(p.total), "t");
        add("p", "Pagamento: " + (p.pagamento || ""));
        if (p.observacoes) add("p", "Obs.: " + p.observacoes);
        add("hr");
        add("p", "Sistema TF Solutions");
        w.setTimeout(() => w.print(), 300);
    }

    // O painel redesenha listas (ex.: estoque) — os cadeados de partes que somem voltam aqui
    const observador = new MutationObserver(() => {
        clearTimeout(observador._t);
        observador._t = setTimeout(() => {
            adicionarImprimir();
            PARTES.forEach((t) => document.querySelectorAll(t.sel).forEach((el) => {
                if (!liberado(t.plano) && !el.classList.contains("trava")) travar(el, t.plano, "", t.texto, t.mini);
            }));
        }, 60);
    });

    function iniciar() {
        prepararHtml();
        adicionarImprimir();
        montarBarra();
        montarComparativo();
        aplicar();
        observador.observe(document.querySelector("#app .conteudo"), { childList: true, subtree: true });
        // Na tela de login: lembrete de que é demonstração
        const dica = document.getElementById("login-dica");
        if (dica) dica.hidden = false;
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
