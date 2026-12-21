// ═════════════════════════════════════════════════════════════════════════════
//  PLANOS DA DEMONSTRAÇÃO — Prata, Ouro e Diamante (TF Solutions)
//  O cliente troca o plano no topo do painel e vê na hora o que cada um libera.
//  O que é de um plano acima fica com cadeado. Só existe na demonstração.
// ═════════════════════════════════════════════════════════════════════════════
(() => {
    const NIVEL = { prata: 1, ouro: 2, diamante: 3 };
    const CHAVE_PLANO = "usina_plano_demo";
    const WHATS_TF = "5551982165186";

    // Valores da promoção de lançamento (mensalidade + implantação)
    const PLANOS = [
        {
            id: "prata", nome: "Prata", emoji: "🥈", mensal: 67, implantacao: 197, etiqueta: "Catálogo e pedidos no WhatsApp",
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
            id: "ouro", nome: "Ouro", emoji: "🥇", mensal: 97, implantacao: 297, destaque: true, etiqueta: "Mais escolhido: avisos, impressora e post do dia",
            resumo: "Pedidos e divulgação no controle, para quem vende todo fim de semana.",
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
            id: "diamante", nome: "Diamante", emoji: "💎", mensal: 167, implantacao: 497, etiqueta: "Balcão, estoque e relatórios",
            resumo: "A loja completa na sua mão: balcão, online, estoque e relatórios.",
            itens: [
                "Tudo do plano Ouro",
                "PDV para vendas no balcão",
                "Controle de estoque",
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
    const precoTexto = (p) => `${reais(p.mensal)}/mês + implantação de ${reais(p.implantacao)}`;

    // Telas inteiras do painel (id da aba → plano mínimo e o que ela faz)
    const PAGINAS = {
        disponivel: { plano: "ouro", titulo: "Ingredientes e adicionais", texto: "Adicionais pagos, sabores e o que tem hoje: liga e desliga na hora, e o site já mostra." },
        post: { plano: "ouro", titulo: "Post do dia", texto: "Escolha o que tem no fim de semana e a imagem para os grupos e o status fica pronta sozinha, com o link do cardápio." },
        cupons: { plano: "ouro", titulo: "Cupons de desconto", texto: "Crie cupons (ex.: USINA10) para o cliente usar no carrinho do site." },
        avaliacoes: { plano: "ouro", titulo: "Avaliações dos clientes", texto: "O link de avaliação vai junto do \"Entregue\". Você escolhe quais aparecem no site e leva o cliente para avaliar no Google." },
        pdv: { plano: "diamante", titulo: "PDV: vendas no balcão", texto: "Venda de balcão com troco e várias formas de pagamento, que já baixa o estoque e entra no caixa do dia." },
        estoque: { plano: "diamante", titulo: "Controle de estoque", texto: "Carnes, frango, carvão, bebidas e embalagens: baixa sozinho com as vendas, avisa o que está acabando e monta a lista de compras." },
        painel: { plano: "diamante", titulo: "Painel do mês", texto: "Vendas, despesas, lucro, ticket médio, mais vendidos e margem de cada produto, com o relatório do mês em PDF." },
        caixa: { plano: "diamante", titulo: "Entradas e saídas", texto: "Pedidos pagos e vendas do balcão entram sozinhos. Você lança carne, carvão, gás e bebidas e vê quanto sobrou." },
        relatorio: { plano: "diamante", titulo: "Relatório", texto: "Vendas por dia, horários de pico, dia da semana × horário, clientes que mais compram e formas de pagamento." },
    };

    // Partes de telas (seletor → plano mínimo). mini = só o selo no canto.
    const PARTES = [
        // Pedidos
        { sel: "#tab-pedidos .btn-confirmar", plano: "ouro", mini: true },
        { sel: "#tab-pedidos .ped-acoes a[href*='wa.me']:not(.btn-motoboy)", plano: "ouro", mini: true },
        { sel: "#tab-pedidos .ped-acoes button[onclick^='imprimirPedido']", plano: "ouro", mini: true },
        { sel: "#btn-impressora", plano: "ouro", mini: true },
        { sel: "#tab-pedidos .btn-motoboy", plano: "diamante", mini: true },
        { sel: "#tab-pedidos .ped-pago", plano: "diamante", mini: true },
        { sel: "#tab-pedidos .ped-controles button[onclick='abrirNovoPedido()']", plano: "diamante", mini: true },
        // Produto: tamanhos/adicionais
        { sel: "#modal-produto .form-group.usina-adicionais", plano: "ouro", texto: "Sabores, opções e adicionais pagos (ex.: farofa, ponto da carne)." },
    ];
    // Blocos das Configurações, achados pelo texto do rótulo
    const CONFIG = [
        { rotulo: "Mensagens para o cliente", h3: true, plano: "ouro", texto: "Confirmação e aviso ao cliente no WhatsApp a cada etapa do pedido, com o seu jeito de escrever." },
        { rotulo: "Link de avaliação no Google", plano: "ouro", texto: "Link do seu Google na mensagem de \"Entregue\" e no site." },
        { rotulo: "Bloquear um horário do dia", plano: "ouro", texto: "Bloqueio de horários (ex.: pausa do almoço)." },
        { rotulo: "PIX para o cliente pagar", plano: "ouro", texto: "Chave Pix na mensagem de confirmação, com o código copia e cola." },
    ];

    let plano = localStorage.getItem(CHAVE_PLANO);
    if (!NIVEL[plano]) plano = "diamante";
    const liberado = (min) => NIVEL[plano] >= NIVEL[min];

    // ── Peças que não existem no HTML original ───────────────────────────────
    function prepararHtml() {
        const conf = document.getElementById("tab-config");
        if (conf) {
            CONFIG.forEach((c) => {
                let bloco = null;
                if (c.h3) bloco = [...conf.querySelectorAll("h3")].find((h) => h.textContent.includes(c.rotulo))?.parentElement;
                else bloco = [...conf.querySelectorAll(".form-group > label")].find((l) => l.textContent.includes(c.rotulo))?.parentElement;
                if (!bloco) return;
                bloco.dataset.planoMin = c.plano;
                bloco.dataset.planoTexto = c.texto;
            });
        }
        // Produto: área de tamanhos, sabores e adicionais
    }

    // ── Barra de planos no topo ──────────────────────────────────────────────
    function montarBarra() {
        const barra = document.createElement("div");
        barra.className = "barra-planos";
        barra.innerHTML = `
            <span class="bp-rotulo"><i class="fa-solid fa-eye"></i> Demonstração · veja o painel no plano:</span>
            <div class="bp-botoes" role="radiogroup" aria-label="Plano">
                ${PLANOS.map((p) => `<button type="button" role="radio" data-plano="${p.id}" class="bp-${p.id}">
                    <span class="bp-nome">${p.emoji} ${p.nome}</span>
                    <span class="bp-mensal">${reais(p.mensal)}<small>/mês</small></span>
                    <span class="bp-impl">Implantação ${reais(p.implantacao)}</span>
                </button>`).join("")}
            </div>
            <button type="button" class="bp-comparar" id="bp-comparar"><i class="fa-solid fa-table-columns"></i> Comparar planos</button>`;
        document.querySelector("#app .topbar").after(barra);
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
                <button class="cmp-fechar" type="button" data-cmp-fechar aria-label="Fechar">&times;</button>
                <h2 id="cmp-titulo">Escolha o plano do tamanho da sua loja</h2>
                <p class="cmp-sub">Mensalidade + implantação (pagamento único para deixar tudo pronto com a cara da Usina).</p>
                <div class="cmp-grade">
                    ${PLANOS.map((p) => `
                    <div class="cmp-plano cmp-${p.id}${p.destaque ? " destaque" : ""}">
                        ${p.destaque ? '<span class="cmp-selo">Mais escolhido</span>' : ""}
                        <span class="cmp-atual"><i class="fa-solid fa-eye"></i> Você está vendo este</span>
                        <h3>${p.emoji} ${p.nome}</h3>
                        <p class="cmp-etiqueta">${p.etiqueta}</p>
                        <p class="cmp-resumo">${p.resumo}</p>
                        <p class="cmp-preco">${reais(p.mensal)}<small>/mês</small></p>
                        <p class="cmp-impl">Implantação: <strong>${reais(p.implantacao)}</strong></p>
                        <ul>${p.itens.map((i) => `<li><i class="fa-solid fa-check"></i> ${i}</li>`).join("")}</ul>
                        <p class="cmp-bonus-titulo">🎁 Bônus</p>
                        <ul class="cmp-bonus">${p.bonus.map((i) => `<li><i class="fa-solid fa-gift"></i> ${i}</li>`).join("")}</ul>
                        <button type="button" class="btn btn-ghost" data-cmp-ver="${p.id}"><i class="fa-solid fa-eye"></i> Ver o painel no ${p.nome}</button>
                        <a class="btn btn-primary" target="_blank" rel="noopener" href="https://wa.me/${WHATS_TF}?text=${encodeURIComponent(`Olá! Vi a demonstração da Usina dos Assados e quero o plano ${p.nome}.`)}"><i class="fa-brands fa-whatsapp"></i> Quero o ${p.nome}</a>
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
                        <button type="button" class="btn btn-primary" data-liberar="${p.id}"><i class="fa-solid fa-unlock"></i> Ver no plano ${p.nome}</button>
                        <button type="button" class="btn btn-ghost" data-comparar>Comparar planos</button>
                    </div>
                    <small>${p.emoji} ${p.nome}: ${precoTexto(p)}</small>
               </div>`;
        d.addEventListener("click", (e) => {
            e.preventDefault(); e.stopPropagation();
            const l = e.target.closest("[data-liberar]");
            if (l) return trocarPlano(l.dataset.liberar);
            if (mini) return mostrarAvisoMini(min);
            if (e.target.closest("[data-comparar]")) abrirComparativo();
        });
        return d;
    }
    function mostrarAvisoMini(min) {
        const p = planoPor(min);
        if (confirm(`🔒 Este recurso é do plano ${p.nome} (${precoTexto(p)}).\n\nQuer ver o painel no plano ${p.nome}?`)) trocarPlano(min);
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
    const botoesDaAba = (tab) => [
        ...document.querySelectorAll(`.sidebar .side-btn[onclick*="'${tab}'"]`),
        ...document.querySelectorAll(`#bottom-nav [data-bn="${tab}"]`),
        ...document.querySelectorAll(`#tab-mais .atalho[onclick*="'${tab}'"]`),
    ];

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
        Object.entries(PAGINAS).forEach(([tab, info]) => {
            if (liberado(info.plano)) return;
            const sec = document.getElementById("tab-" + tab);
            if (sec) {
                sec.classList.add("trava", "trava-pagina");
                sec.dataset.travaPlano = info.plano;
                sec.prepend(capa(info.plano, info.titulo, info.texto));
            }
            botoesDaAba(tab).forEach((b) => {
                const i = document.createElement("i");
                i.className = "fa-solid fa-lock trava-icone trava-" + info.plano;
                b.appendChild(i);
            });
        });
        aplicarPartes();
        document.querySelectorAll("#tab-config [data-plano-min]").forEach((b) => {
            if (!liberado(b.dataset.planoMin)) travar(b, b.dataset.planoMin, "", b.dataset.planoTexto);
        });
    }
    function aplicarPartes() {
        PARTES.forEach((t) => document.querySelectorAll(t.sel).forEach((el) => {
            if (!liberado(t.plano) && !el.classList.contains("trava") && !el.closest(".trava-pagina")) travar(el, t.plano, "", t.texto, t.mini);
        }));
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

    // O painel redesenha listas (pedidos ao vivo) — os cadeados das partes voltam aqui
    const observador = new MutationObserver(() => {
        clearTimeout(observador._t);
        observador._t = setTimeout(aplicarPartes, 60);
    });

    function iniciar() {
        prepararHtml();
        montarBarra();
        montarComparativo();
        aplicar();
        observador.observe(document.getElementById("app"), { childList: true, subtree: true });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
