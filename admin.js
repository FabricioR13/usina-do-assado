// ═════════════════════════════════════════════════════════════════════════════
//  OLIMPO — Painel administrativo
//  Início · Vender · Pedidos · Estoque · Post do dia · Caixa (entradas e saídas) · Relatório · Ajustes
//  TF Solutions
// ═════════════════════════════════════════════════════════════════════════════

const $ = (id) => document.getElementById(id);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

// ─── ESTADO ──────────────────────────────────────────────────────────────────
let produtos = [], categorias = [], cupons = [], config = { ...CONFIG_PADRAO }, movs = [], pedidos = [];
let paginaAtual = "inicio";
let cesta = [];
let catVender = "";
let pagamentoCesta = "Pix";
let filtroEstoque = "todos", filtroCaixa = "todos", statusPedidos = "novo";
let diaPedidos = null; // dia escolhido em Pedidos ("" = todos os dias; null = hoje)
let pedidoDestaque = null; // pedido que acabou de mudar de etapa (a tela acompanha ele)
let mesCaixa = inicioDoMes(new Date());
let mesRel = inicioDoMes(new Date());

const CATEGORIAS_SAIDA = [
    { nome: "Carnes", icone: "fa-cow" },
    { nome: "Frango", icone: "fa-drumstick-bite" },
    { nome: "Carvão e lenha", icone: "fa-fire-flame-simple" },
    { nome: "Bebidas", icone: "fa-wine-bottle" },
    { nome: "Embalagens", icone: "fa-box" },
    { nome: "Gás", icone: "fa-kitchen-set" },
    { nome: "Luz e água", icone: "fa-lightbulb" },
    { nome: "Entregador", icone: "fa-motorcycle" },
    { nome: "Aluguel", icone: "fa-house" },
    { nome: "Outros", icone: "fa-ellipsis" },
];
const CATEGORIAS_ENTRADA = [
    { nome: "Evento / encomenda", icone: "fa-utensils" },
    { nome: "Venda por fora", icone: "fa-hand-holding-dollar" },
    { nome: "Outros", icone: "fa-ellipsis" },
];
const NOMES_DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// ─── DATAS ───────────────────────────────────────────────────────────────────
function inicioDoMes(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
const diaLocal = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };
const hojeStr = () => diaLocal(new Date());
const noMes = (iso, mes) => { const d = new Date(iso); return d.getFullYear() === mes.getFullYear() && d.getMonth() === mes.getMonth(); };
const nomeMes = (mes) => mes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const hora = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const diaExtenso = (iso) => new Date(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
const tempoAtras = (iso) => {
    const min = Math.round((Date.now() - new Date(iso)) / 60000);
    if (min < 1) return "agora mesmo";
    if (min < 60) return `há ${min} min`;
    if (min < 60 * 24) return `há ${Math.floor(min / 60)}h`;
    return new Date(iso).toLocaleDateString("pt-BR");
};

// ─── AVISOS E JANELAS ────────────────────────────────────────────────────────
function avisar(texto, ok = true) {
    const el = $("aviso");
    el.textContent = texto;
    el.className = "aviso mostrar" + (ok ? " ok" : "");
    clearTimeout(avisar._t);
    avisar._t = setTimeout(() => el.classList.remove("mostrar"), 2800);
}
let janelaAberta = null;
function abrirJanela(id) {
    if (janelaAberta) fecharJanela();
    janelaAberta = $(id);
    janelaAberta.classList.add("aberta");
    $("janela-fundo").classList.add("aberta");
    document.body.classList.add("travado");
}
function fecharJanela() {
    if (!janelaAberta) return;
    janelaAberta.classList.remove("aberta");
    $("janela-fundo").classList.remove("aberta");
    document.body.classList.remove("travado");
    janelaAberta = null;
}
function confirmar(titulo, texto, rotuloSim = "Sim") {
    return new Promise((resolve) => {
        $("jx-titulo").textContent = titulo;
        $("jx-texto").textContent = texto;
        $("jx-sim").textContent = rotuloSim;
        abrirJanela("jn-confirmar");
        $("jx-sim").onclick = () => { fecharJanela(); resolve(true); };
        $("jx-nao").onclick = () => { fecharJanela(); resolve(false); };
    });
}

// ─── CARREGAR DADOS ──────────────────────────────────────────────────────────
async function carregarTudo() {
    const desde = MODO_DEMO ? "" : new Date(Date.now() - DIAS_HISTORICO * 864e5).toISOString();
    const [p, c, cu, conf, m, pe] = await Promise.all([
        Dados.listar("produtos"), Dados.listar("categorias"), Dados.listar("cupons"), Dados.obter("configuracoes", "geral"),
        desde ? Dados.listarOnde("movimentacoes", "data", ">=", desde) : Dados.listar("movimentacoes"),
        desde ? Dados.listarOnde("pedidos", "criadoEm", ">=", desde) : Dados.listar("pedidos"),
    ]);
    historicoDesde = desde;
    produtos = p.map((x) => ({ ...x, id: Number(x.id) })).sort((a, b) => a.id - b.id);
    categorias = c.sort((a, b) => (a.ordem || 99) - (b.ordem || 99));
    cupons = cu;
    config = atualizarTextosAntigos({ ...CONFIG_PADRAO, ...(conf || {}) });
    movs = m.sort((a, b) => new Date(b.data) - new Date(a.data));
    pedidos = pe.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
}

// Itens novos do cardápio (ex.: Lembranças de Natal): entram sozinhos uma única vez
// quando o painel abre, sem mexer nos produtos que a loja já tem nem trazer de volta excluídos.
const NOVIDADES = [
    { chave: "lembrancasNatal2026", categorias: ["lembrancas-natal"], produtos: () => SEED_LEMBRANCAS },
];
// Ajustes que rodam uma única vez no painel (ex.: reorganizar categorias), sem
// mexer em nada que a loja já tenha mudado depois.
const POTE_IDS = [57, 58, 62, 63, 66, 77, 81, 87, 88, 91, 93, 96, 101, 103, 104, 105, 110, 115, 117, 119, 121];
const ehDocePote = (x) => !/^torta salgada/i.test(x.nome || "") && (POTE_IDS.includes(Number(x.id))
    || (/\b(no pote|de pote|pote|copo|marmita|individual)\b|^fatia\b|^mini\b|^tortinha\b/i.test(x.nome || "")
        && !["natal", "lembrancas-natal"].includes(x.categoria) && x.disponibilidade !== "encomenda"));

// ── Salgados: um produto por item, com os sabores dentro (pedido da Dani, nov/2026) ──
// Junta "Pastel de forno de Frango…", "Pastel de forno de Brócolis…" num só "Pastel de forno",
// com os sabores que já existiam viram caixinhas (ela pode mudar depois). Itens que ainda não
// existem entram como produto novo FORA do site, para ela pôr foto, preço e sabores.
// Mostra a lista e só faz se tocarem em "Sim".
const SALGADOS_ITENS = [
    // [nome final, como reconhecer pelo nome (sem acento), precisa ter sabor depois do nome?]
    ["Pastel de forno integral", /^pastel(zinho)? de forno integral\b/, false],
    ["Pastel de forno", /^pastel(zinho)? de forno\b/, false],
    ["Pãozinho de batata recheado", /^pao(zinho)? de batata\b/, true],
    ["Pãozinho de cenoura recheado", /^pao(zinho)? de cenoura\b/, true],
    ["Pãozinho de aipim recheado", /^pao(zinho)? de aipim\b/, true],
    ["Empada", /^empad(a|inha)s?\b/, false],
    ["Esfiha", /^esf(i|ih|ir|irr)ha?s?\b/, false],
    ["Pizza alemã", /^pizza alema\b/, false],
    ["Sanduba natural", /^sandu(ba|iche) natural\b/, false],
    ["Torta salgada na marmita", /^torta salgada\b.*\bmarmita\b/, false],
    ["Coxinha assada", /^coxinha( assada)?\b/, false],
];
const DOCE_RE = /\b(doce|leite condensado|ninho|nutella|chocolate|brigadeiro|goiabada|beijinho|morango|avela)\b/;
const capitalizar = (t) => t.charAt(0).toUpperCase() + t.slice(1);
function planoSalgados() {
    const usados = new Set(), plano = [];
    for (const [final, re, precisaSabor] of SALGADOS_ITENS) {
        const achados = produtos.filter((x) => {
            if (usados.has(x.id)) return false;
            if (["natal", "lembrancas-natal", "empadas-doces"].includes(x.categoria) || x.disponibilidade === "encomenda") return false;
            const n = semAcento(x.nome).trim();
            if (!re.test(n) || DOCE_RE.test(n)) return false;
            const resto = n.replace(re, "").trim();
            return !precisaSabor || resto.length > 0 || /recheado/.test(n);
        });
        achados.forEach((x) => usados.add(x.id));
        // Sabor = o que vem depois do nome do item ("de Frango com requeijão" → "Frango com requeijão")
        const sabores = [];
        achados.forEach((x) => {
            const palavrasBase = semAcento(final).split(" ").length;
            let resto = x.nome.trim().split(/\s+/);
            // tira do nome as palavras que batem com o item (contando "pão"/"pãozinho", "integral" etc.)
            const m = semAcento(x.nome).trim().match(re);
            resto = m ? x.nome.trim().slice(m[0].length) : resto.slice(palavrasBase).join(" ");
            resto = resto.replace(/^[\s,–-]*(recheado|recheada)?\s*(de|do|da|com|sabor)?\s+/i, "").replace(/^(recheado|recheada)\s*(de|com)?\s*/i, "").trim();
            if (resto && !sabores.some((s) => semAcento(s) === semAcento(resto))) sabores.push(capitalizar(resto));
        });
        plano.push({ final, achados, sabores });
    }
    return plano;
}
function textoPlanoSalgados(plano) {
    return plano.map(({ final, achados, sabores }) => {
        if (!achados.length) return `• ${final}: produto novo, fora do site até você pôr foto, preço e sabores`;
        if (achados.length === 1 && !sabores.length) return `• ${final}: só muda o nome ("${achados[0].nome}")`;
        return `• ${final}: junta ${achados.length === 1 ? `"${achados[0].nome}"` : `${achados.length} produtos`}${sabores.length ? ` · sabores: ${sabores.join(", ")}` : ""}`;
    }).join("\n");
}
async function juntarSalgados() {
    const plano = planoSalgados();
    const ok = await confirmar("Organizar os salgados por item?",
        "Cada salgado vira um produto só e os sabores ficam dentro dele, em caixinhas:\n\n" + textoPlanoSalgados(plano) +
        "\n\nDepois é só abrir cada um no Estoque › Editar para conferir preço e sabores.", "Sim, organizar");
    if (!ok) return null; // pergunta de novo na próxima vez que o painel abrir
    let proximoId = Math.max(0, ...produtos.map((x) => Number(x.id) || 0)) + 1;
    const catSalgados = categorias.some((c) => (c.id || c.docId) === "salgados") ? "salgados" : (categorias[0]?.id || categorias[0]?.docId || "salgados");
    const tarefas = [];
    for (const { final, achados, sabores } of plano) {
        if (!achados.length) {
            tarefas.push(Dados.salvar("produtos", proximoId, {
                id: proximoId, categoria: catSalgados, nome: final, descricao: "", imagem: IMG + "foto-em-breve.jpg",
                preco: 0, estoque: 0, estoqueMinimo: 2, ativo: false, destaque: false,
                opcaoInclusa: null,
            }));
            proximoId++;
            continue;
        }
        // Fica o que está no site e tem foto; os outros saem (os sabores deles ficam no que ficou)
        const fica = [...achados].sort((a, b) => (b.ativo !== false) - (a.ativo !== false) || (/foto-em-breve/.test(a.imagem || "") ? 1 : 0) - (/foto-em-breve/.test(b.imagem || "") ? 1 : 0))[0];
        const somaEstoque = achados.every((x) => Number.isFinite(Number(x.estoque)) && x.estoque !== null && x.estoque !== undefined)
            ? achados.reduce((t, x) => t + Number(x.estoque), 0) : fica.estoque;
        const descr = String(fica.descricao || "");
        const falaDeUmSabor = sabores.some((s) => semAcento(descr).includes(semAcento(s)));
        const dados = {
            nome: final,
            descricao: falaDeUmSabor ? `${final} artesanal, feito com muito carinho. Escolha o sabor.` : descr,
            ativo: achados.some((x) => x.ativo !== false),
            ...(somaEstoque !== undefined ? { estoque: somaEstoque } : {}),
        };
        if (sabores.length) dados.opcaoInclusa = { label: "Escolha o sabor", opcoes: sabores, desligadas: [] };
        tarefas.push(Dados.salvar("produtos", fica.id, dados));
        achados.filter((x) => x !== fica).forEach((x) => tarefas.push(Dados.excluir("produtos", x.id)));
    }
    await Promise.all(tarefas);
    return tarefas.length || 1;
}
// ── 2ª rodada (pedido do Fabrício): Empada, Esfiha, Pãozinho de cenoura/aipim recheado,
// Pizza alemã e Sanduba natural. Reconhece o nome em qualquer posição e com outras
// grafias ("Esfirra", "Empadinha", "Pão recheado de cenoura", "Sanduíche"…) e junta também
// o produto vazio que a 1ª rodada criou (esse é apagado quando há os de verdade).
const ITENS_RODADA2 = [
    // [nome final, reconhece, palavras do nome do item (saem do sabor), precisa ser pão?]
    ["Empada", /\bempad(a|as|inha|inhas|ao)\b/, ["empada", "empadas", "empadinha", "empadinhas", "empadao"]],
    ["Esfiha", /\besf[ie](h|r|rr|hr)?h?as?\b/, ["esfiha", "esfihas", "esfirra", "esfirras", "esfira", "esfiras", "esfia", "esfias", "esfirha"]],
    ["Pãozinho de cenoura recheado", /\bcenoura\b/, ["pao", "paozinho", "paes", "cenoura"], true],
    ["Pãozinho de aipim recheado", /\baipim\b/, ["pao", "paozinho", "paes", "aipim"], true],
    ["Pizza alemã", /\bpizz(a|as|inha)\b/, ["pizza", "pizzas", "pizzinha", "alema", "mini"]],
    ["Sanduba natural", /\bsandu(ba|bas|iche|iches|ichinho)\b/, ["sanduba", "sandubas", "sanduiche", "sanduiches", "sanduichinho", "natural"]],
];
const PALAVRAS_LIGA = new Set(["de", "do", "da", "dos", "das", "com", "e", "recheado", "recheada", "recheados", "sabor", "-", "–"]);
function saborDoNome(nome, palavrasItem) {
    const tokens = nome.trim().split(/\s+/).filter((t) => !palavrasItem.includes(semAcento(t).replace(/[^a-z]/g, "")));
    while (tokens.length && PALAVRAS_LIGA.has(semAcento(tokens[0]))) tokens.shift();
    while (tokens.length && PALAVRAS_LIGA.has(semAcento(tokens[tokens.length - 1]))) tokens.pop();
    return tokens.length ? capitalizar(tokens.join(" ").replace(/^[,.\s]+|[,.\s]+$/g, "")) : "";
}
const ehVazioCriado = (x, final) => x.nome === final && x.ativo === false && !Number(x.preco) && /foto-em-breve/.test(x.imagem || "");
function planoRodada2() {
    const usados = new Set(), plano = [];
    for (const [final, re, palavras, ehPao] of ITENS_RODADA2) {
        const achados = produtos.filter((x) => {
            if (usados.has(x.id)) return false;
            if (["natal", "lembrancas-natal", "empadas-doces"].includes(x.categoria) || x.disponibilidade === "encomenda") return false;
            const n = semAcento(x.nome).trim();
            if (!re.test(n)) return false;
            if (x.nome === final) return true;
            if (final !== "Pizza alemã" && DOCE_RE.test(n)) return false;
            if (ehPao) {
                if (!/\bpao(zinho|zinhos|es)?\b/.test(n) || /\b(bolo|torta|cuca|creme|sopa|escondidinho)\b/.test(n)) return false;
                if (!saborDoNome(x.nome, palavras) ) return false; // "Pão de aipim" simples fica como está
            }
            return true;
        });
        achados.forEach((x) => usados.add(x.id));
        const reais = achados.filter((x) => !ehVazioCriado(x, final));
        const sabores = [];
        reais.forEach((x) => {
            (x.opcaoInclusa?.opcoes || []).forEach((o) => { if (!sabores.some((s) => semAcento(s) === semAcento(o))) sabores.push(o); });
            const sb = x.nome === final ? "" : saborDoNome(x.nome, palavras);
            if (sb && !sabores.some((s) => semAcento(s) === semAcento(sb))) sabores.push(sb);
        });
        const precisaMudar = reais.length > 1 || (reais.length === 1 && (reais[0].nome !== final || achados.length > 1));
        plano.push({ final, achados, reais, sabores, precisaMudar });
    }
    return plano;
}
async function juntarRodada2() {
    const plano = planoRodada2().filter((x) => x.precisaMudar);
    if (!plano.length) return 0; // já está tudo certo
    const texto = plano.map(({ final, reais, sabores }) =>
        `• ${final}: junta ${reais.length === 1 ? `"${reais[0].nome}"` : `${reais.length} produtos (${reais.map((x) => x.nome).join("; ")})`}${sabores.length ? `\n   sabores: ${sabores.join(", ")}` : ""}`).join("\n");
    const ok = await confirmar("Organizar mais salgados?",
        "Estes viram um produto só, com os sabores em caixinhas:\n\n" + texto + "\n\nDepois confira preço e sabores em Estoque › Editar.", "Sim, organizar");
    if (!ok) return null;
    const tarefas = [];
    for (const { final, achados, reais, sabores } of plano) {
        const fica = [...reais].sort((a, b) => (b.ativo !== false) - (a.ativo !== false)
            || (/foto-em-breve/.test(a.imagem || "") ? 1 : 0) - (/foto-em-breve/.test(b.imagem || "") ? 1 : 0))[0];
        const comEstoque = reais.filter((x) => x.estoque !== null && x.estoque !== undefined && Number.isFinite(Number(x.estoque)));
        const descr = String(fica.descricao || "");
        const falaDeUmSabor = sabores.some((sb) => semAcento(descr).includes(semAcento(sb)));
        const dados = {
            nome: final,
            descricao: falaDeUmSabor ? `${final} artesanal, feito com muito carinho. Escolha o sabor.` : descr,
            ativo: reais.some((x) => x.ativo !== false),
        };
        if (comEstoque.length === reais.length) dados.estoque = comEstoque.reduce((t, x) => t + Number(x.estoque), 0);
        if (sabores.length) dados.opcaoInclusa = { label: fica.opcaoInclusa?.label || "Escolha o sabor", opcoes: sabores, desligadas: fica.opcaoInclusa?.desligadas || [] };
        tarefas.push(Dados.salvar("produtos", fica.id, dados));
        achados.filter((x) => x !== fica).forEach((x) => tarefas.push(Dados.excluir("produtos", x.id)));
    }
    await Promise.all(tarefas);
    return tarefas.length;
}
const AJUSTES_UNICOS = [
    {
        chave: "salgadosPorItemNov2026",
        aviso: "Salgados organizados! Cada um virou um produto só, com os sabores dentro. Os novos estão no Estoque, fora do site, esperando foto, preço e sabores.",
        fazer: juntarSalgados,
    },
    {
        chave: "salgadosRodada2Nov2026",
        aviso: "Pronto! Empada, Esfiha, Pãozinhos recheados, Pizza alemã e Sanduba natural organizados, com os sabores dentro.",
        fazer: juntarRodada2,
    },
    {
        chave: "categoriasNov2026",
        aviso: "Categorias atualizadas: \"Natal por encomenda\" e \"Doces de pote e porções individuais\".",
        async fazer() {
            const temCat = new Set(categorias.map((c) => c.id || c.docId));
            const tarefas = [];
            if (temCat.has("natal")) tarefas.push(Dados.salvar("categorias", "natal", { nome: "Natal por encomenda" }));
            if (!temCat.has("doces-pote")) tarefas.push(Dados.salvar("categorias", "doces-pote", SEED_CATEGORIAS.find((c) => c.id === "doces-pote")));
            produtos.filter((x) => x.categoria !== "doces-pote" && ehDocePote(x))
                .forEach((x) => tarefas.push(Dados.salvar("produtos", x.id, { categoria: "doces-pote" })));
            await Promise.all(tarefas);
            return tarefas.length;
        },
    },
];
async function incluirNovidades() {
    for (const a of AJUSTES_UNICOS) {
        if (config[a.chave]) continue;
        const feitos = await a.fazer();
        if (feitos === null) continue; // não quiseram agora: pergunta de novo depois
        await Dados.salvar("configuracoes", "geral", { [a.chave]: true });
        config[a.chave] = true;
        if (feitos) { await carregarTudo(); avisar(a.aviso); }
    }
    for (const n of NOVIDADES) {
        if (config[n.chave]) continue;
        const temCat = new Set(categorias.map((c) => c.id || c.docId));
        const temProd = new Set(produtos.map((x) => Number(x.id)));
        const tarefas = [
            ...SEED_CATEGORIAS.filter((c) => n.categorias.includes(c.id) && !temCat.has(c.id)).map((c) => Dados.salvar("categorias", c.id, c)),
            ...n.produtos().filter((x) => !temProd.has(x.id)).map((x) => Dados.salvar("produtos", x.id, Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)))),
        ];
        await Promise.all(tarefas);
        await Dados.salvar("configuracoes", "geral", { [n.chave]: true });
        if (tarefas.length) { await carregarTudo(); avisar("Novos produtos incluídos no cardápio: Lembranças de Natal 🎁"); }
        config[n.chave] = true;
    }
}

// Junta as antigas categorias de congelados (vindas do iFood) em uma só: "Congelados".
// Roda uma única vez quando o painel abre; só troca a categoria dos produtos,
// sem mexer em preço, estoque ou fotos que a Dani já ajustou.
const CATEGORIAS_UNIDAS_EM_CONGELADOS = ["almondegas-congeladas", "escondidinho-congelado", "sopas-e-cremes-congelados"];
async function unificarCongelados() {
    if (config.congeladosUnificados2026) return;
    const tarefas = [];
    if (!categorias.some((c) => (c.id || c.docId) === "congelados")) {
        tarefas.push(Dados.salvar("categorias", "congelados", SEED_CATEGORIAS.find((c) => c.id === "congelados")));
    } else {
        tarefas.push(Dados.salvar("categorias", "congelados", { ordem: 12, icone: "fa-snowflake", nome: "Congelados" }));
    }
    produtos.filter((x) => CATEGORIAS_UNIDAS_EM_CONGELADOS.includes(x.categoria))
        .forEach((x) => tarefas.push(Dados.salvar("produtos", x.id, { categoria: "congelados" })));
    categorias.filter((c) => CATEGORIAS_UNIDAS_EM_CONGELADOS.includes(c.id || c.docId))
        .forEach((c) => tarefas.push(Dados.excluir("categorias", c.docId || c.id)));
    await Promise.all(tarefas);
    await Dados.salvar("configuracoes", "geral", { congeladosUnificados2026: true });
    config.congeladosUnificados2026 = true;
    await carregarTudo();
}

// Conferência automática de pedidos (a cada 15 s): atualiza só o aviso de pedidos
// e as telas que mostram pedidos. Telas com formulário (Ajustes, Estoque, Vender...)
// não são redesenhadas, para não apagar o que a Dani está digitando.
function atualizarAposConferir() {
    if (paginaAtual === "inicio" || paginaAtual === "pedidos") { atualizarTela(); return; }
    const novos = pedidos.filter((x) => x.status === "novo").length;
    $("badge-pedidos").hidden = !novos;
    $("badge-pedidos").textContent = novos;
    $("atalho-pedidos").textContent = novos || "";
}

function atualizarTela() {
    const novos = pedidos.filter((x) => x.status === "novo").length;
    $("badge-pedidos").hidden = !novos;
    $("badge-pedidos").textContent = novos;
    $("atalho-pedidos").textContent = novos || "";
    const render = { inicio: renderInicio, vender: renderVender, pedidos: renderPedidos, estoque: renderEstoque, caixa: renderCaixa, relatorio: renderRelatorio, ajustes: renderAjustes, post: renderPost, categorias: renderCategorias };
    render[paginaAtual]?.();
}

function irPara(pagina, guardarHistorico = true) {
    if (paginaAtual === "estoque" && pagina !== "estoque" && pendentes.size) {
        if (confirm(`Você alterou ${pendentes.size === 1 ? "1 produto" : pendentes.size + " produtos"} e ainda não salvou.\n\nToque em OK para SALVAR agora.\n(Cancelar = continuar aqui)`)) {
            salvarPendentes().then((ok) => { if (ok) irPara(pagina, guardarHistorico); });
        } else if (!guardarHistorico) { try { history.pushState({ pagina: "estoque" }, "", "#estoque"); } catch (e) { /* ignora */ } }
        return;
    }
    // Guarda no histórico do navegador: o "voltar" do celular/tablet volta para a tela anterior do painel
    if (guardarHistorico && pagina !== paginaAtual) {
        try { history.pushState({ pagina }, "", "#" + pagina); } catch (e) { /* ignora */ }
    }
    paginaAtual = pagina;
    if (TELAS_COM_ESTOQUE.includes(pagina)) recarregarProdutos();
    $$(".pagina").forEach((s) => s.classList.toggle("ativa", s.id === "pg-" + pagina));
    $$("#menu button").forEach((b) => b.classList.toggle("ativo", b.dataset.pagina === pagina || ["relatorio", "ajustes", "post", "categorias"].includes(pagina) && b.dataset.pagina === "mais" && window.innerWidth <= 900));
    window.scrollTo({ top: 0 });
    atualizarTela();
}

// ─── Cardápio resumido (folha única que o site lê) ──────────────────────────
// Toda gravação em produtos/categorias agenda a folha nova (junta várias seguidas).
let timerCardapio = null;
function agendarCardapio() {
    clearTimeout(timerCardapio);
    timerCardapio = setTimeout(atualizarCardapio, 1500);
}
async function atualizarCardapio() {
    if (!produtos.length) return;
    try { await salvarDadosOriginal("configuracoes", "cardapio", montarCardapio(produtos, categorias)); }
    catch (e) { console.error("Cardápio resumido:", e); }
}
const salvarDadosOriginal = Dados.salvar.bind(Dados);
const excluirDadosOriginal = Dados.excluir.bind(Dados);
Dados.salvar = async (col, id, dados) => { await salvarDadosOriginal(col, id, dados); if (col === "produtos" || col === "categorias") agendarCardapio(); };
Dados.excluir = async (col, id) => { await excluirDadosOriginal(col, id); if (col === "produtos" || col === "categorias") agendarCardapio(); };

// ─── Histórico: ao abrir, só os últimos 60 dias de pedidos e caixa ─────────────
// O mais antigo é buscado na hora em que a Dani escolhe um mês/dia antigo.
const DIAS_HISTORICO = 60;
let historicoDesde = null; // ISO a partir de quando está carregado ("" = tudo)
async function garantirHistorico(desde) {
    if (MODO_DEMO || historicoDesde === "" || historicoDesde === null) return false;
    if (desde && desde >= historicoDesde) return false;
    avisar("Buscando o histórico…");
    try {
        const [pe, m] = await Promise.all(desde
            ? [Dados.listarOnde("pedidos", "criadoEm", ">=", desde), Dados.listarOnde("movimentacoes", "data", ">=", desde)]
            : [Dados.listar("pedidos"), Dados.listar("movimentacoes")]);
        const juntar = (atual, novos) => { const ids = new Set(atual.map((x) => x.docId)); return [...atual, ...novos.filter((x) => !ids.has(x.docId))]; };
        pedidos = juntar(pedidos, pe).sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
        movs = juntar(movs, m).sort((a, b) => new Date(b.data) - new Date(a.data));
        historicoDesde = desde || "";
        return true;
    } catch (e) { console.error("Histórico:", e); avisar("Não consegui buscar o histórico. Confira a internet.", false); return false; }
}
const inicioMesAnteriorISO = (mes) => new Date(mes.getFullYear(), mes.getMonth() - 1, 1).toISOString();

// ─── Ao vivo (aviso automático do banco) ─────────────────────────────────────
let aoVivoLigado = false;
// Se o aviso automático cair (internet ou limite do banco), religa sozinho e pega o que
// mudou enquanto estava fora — nenhum pedido novo passa despercebido.
let aoVivoUltimoOk = Date.now(), aoVivoEspera = 30000;
function religarAoVivo() {
    if (!aoVivoLigado) return;
    aoVivoLigado = false;
    (aoVivoParar || []).forEach((f) => { try { f(); } catch (e) { /* já parou */ } });
    setTimeout(() => { ligarAoVivo(); }, aoVivoEspera);
    aoVivoEspera = Math.min(aoVivoEspera * 2, 5 * 60 * 1000);
}
let aoVivoParar = [];
function ligarAoVivo() {
    if (aoVivoLigado) return;
    aoVivoLigado = true;
    const desde = new Date(aoVivoUltimoOk - 10 * 60 * 1000).toISOString(); // margem para relógios diferentes
    const ok = () => { aoVivoUltimoOk = Date.now(); aoVivoEspera = 30000; faixaConexao(false); };
    const erro = () => { faixaConexao(true); religarAoVivo(); };
    aoVivoParar = [];
    aoVivoParar.push(Dados.ouvir("pedidos", (mudados) => {
        ok();
        mudados.forEach((d) => {
            const i = pedidos.findIndex((x) => x.docId === d.docId);
            if (i >= 0) pedidos[i] = { ...pedidos[i], ...d }; else pedidos.unshift(d);
        });
        pedidos.sort((a, b) => new Date(b.criadoEm) - new Date(a.criadoEm));
        verificarPedidosNovos();
        atualizarAposConferir();
    }, desde, erro));
    aoVivoParar.push(Dados.ouvir("produtos", (mudados) => {
        ok();
        mudados.forEach((d) => {
            const novo = { ...d, id: Number(d.id ?? d.docId) };
            const i = produtos.findIndex((x) => x.id === novo.id);
            if (i >= 0) produtos[i] = { ...produtos[i], ...novo }; else produtos.push(novo);
        });
        produtos.sort((a, b) => a.id - b.id);
        redesenharEstoqueSePuder();
    }, desde, erro));
}
// Faixa no topo quando o painel não está conseguindo falar com o banco
function faixaConexao(mostrar, texto) {
    let f = document.getElementById("faixa-conexao");
    if (!f) {
        f = document.createElement("div"); f.id = "faixa-conexao"; f.className = "faixa-conexao"; f.hidden = true;
        f.innerHTML = `<span id="faixa-conexao-texto"></span> <button type="button" class="btn btn-claro btn-pequeno" onclick="location.reload()">Atualizar</button>`;
        document.body.prepend(f);
    }
    f.hidden = !mostrar;
    if (mostrar) $("faixa-conexao-texto").textContent = texto || "⚠️ Sem conexão com o banco agora (internet ou limite do dia). Os pedidos na tela continuam valendo; tentando de novo sozinho…";
}
function redesenharEstoqueSePuder() {
    const digitando = document.activeElement && document.activeElement.matches("input, textarea, select");
    if (!TELAS_COM_ESTOQUE.includes(paginaAtual) || janelaAberta || digitando) return;
    ({ inicio: renderInicio, estoque: renderEstoque, vender: renderVender, post: renderPost })[paginaAtual]();
}

// ─── Estoque sempre atualizado na tela ──────────────────────────────────────
// Busca os produtos de novo no banco (ao abrir Estoque/Vender/Post/Início, ao voltar para
// o painel e a cada 30 s). Assim um pedido aceito em outro aparelho aparece sem recarregar.
// Não redesenha enquanto a Dani digita ou com uma janela aberta.
const TELAS_COM_ESTOQUE = ["inicio", "estoque", "vender", "post"];
let recarregandoProdutos = false;
async function recarregarProdutos() {
    if (!MODO_DEMO) { redesenharEstoqueSePuder(); return; } // Firebase: o "ao vivo" já traz as mudanças
    if (recarregandoProdutos) return;
    recarregandoProdutos = true;
    try {
        const lista = await Dados.listar("produtos");
        produtos = lista.map((x) => ({ ...x, id: Number(x.id) })).sort((a, b) => a.id - b.id);
        const digitando = document.activeElement && document.activeElement.matches("input, textarea, select");
        if (TELAS_COM_ESTOQUE.includes(paginaAtual) && !janelaAberta && !digitando) {
            ({ inicio: renderInicio, estoque: renderEstoque, vender: renderVender, post: renderPost })[paginaAtual]();
        }
    } catch (e) { console.error("Atualizar produtos:", e); }
    finally { recarregandoProdutos = false; }
}

// ─── ESTOQUE (núcleo) ────────────────────────────────────────────────────────
const controlaEstoque = (p) => p.estoque !== undefined && p.estoque !== null && p.estoque !== "";
const tamanhosDe = (p) => Array.isArray(p.tamanhos) && p.tamanhos.length ? p.tamanhos : [{ nome: null, preco: Number(p.preco) || 0 }];
const precoBase = (p) => Number(tamanhosDe(p)[0].preco) || 0;

// sabor: quando o produto controla quantidade por sabor, mexe só nesse sabor
// e o estoque do produto vira a soma de todos os sabores.
async function mudarEstoque(id, delta, sabor = null) {
    const p = produtos.find((x) => x.id === Number(id));
    if (!p) return;
    // Pega a quantidade atual do banco antes de mexer: outro aparelho pode ter mudado
    try {
        const atual = await Dados.obter("produtos", p.id);
        if (atual) { p.estoque = atual.estoque; if (atual.opcaoInclusa !== undefined) p.opcaoInclusa = atual.opcaoInclusa; }
    } catch (e) { /* sem internet: usa o que tem na tela */ }
    if (sabor && temEstoquePorSabor(p) && (p.opcaoInclusa.opcoes || []).includes(sabor)) {
        const estoques = { ...p.opcaoInclusa.estoques, [sabor]: Math.max(0, estoqueDoSabor(p, sabor) + delta) };
        p.opcaoInclusa = { ...p.opcaoInclusa, estoques };
        p.estoque = somaEstoqueSabores(p);
        await Dados.salvar("produtos", p.id, { estoque: p.estoque, opcaoInclusa: p.opcaoInclusa });
        return;
    }
    if (!controlaEstoque(p)) return;
    p.estoque = Math.max(0, Number(p.estoque) + delta);
    await Dados.salvar("produtos", p.id, { estoque: p.estoque });
}

// Descobre o sabor de um item de pedido/venda (pedidos antigos só têm o sabor no nome: "Esfiha (Frango)")
function saborDoItem(item) {
    if (item.opcao) return item.opcao;
    const p = produtos.find((x) => x.id === Number(item.id));
    const nome = item.nome || "";
    return (p?.opcaoInclusa?.opcoes || []).find((o) => nome.endsWith(`(${o})`) || nome.endsWith(`· ${o})`)) || null;
}

async function registrarMovimento(dados) {
    const mov = { data: new Date().toISOString(), ...dados, valor: Math.round(Number(dados.valor) * 100) / 100 };
    const id = await Dados.adicionar("movimentacoes", mov);
    movs.unshift({ ...mov, docId: id });
    movs.sort((a, b) => new Date(b.data) - new Date(a.data));
}

// ─── INÍCIO ──────────────────────────────────────────────────────────────────
function htmlMov(m, comApagar = false) {
    const icone = m.tipo === "entrada" ? (m.categoria === "Pedido do site" ? "fa-globe" : "fa-arrow-down") : (CATEGORIAS_SAIDA.find((c) => c.nome === m.categoria)?.icone || "fa-arrow-up");
    return `
        <div class="linha-lista">
            <span class="icone-mov ${m.tipo}"><i class="fa-solid ${icone}"></i></span>
            <div class="info"><strong>${escaparHtml(m.categoria || (m.tipo === "entrada" ? "Entrada" : "Gasto"))}</strong>
            <small>${hora(m.data)}${m.pagamento ? " · " + escaparHtml(m.pagamento) : ""}${m.descricao ? " · " + escaparHtml(m.descricao) : ""}</small></div>
            <span class="valor-mov ${m.tipo}">${m.tipo === "entrada" ? "+" : "−"} ${formatarMoeda(m.valor)}</span>
            ${comApagar ? `<button class="btn-icone" data-apagar-mov="${m.docId}" aria-label="Apagar"><i class="fa-regular fa-trash-can"></i></button>` : ""}
        </div>`;
}

function renderInicio() {
    const h = new Date().getHours();
    const nome = config.nomeDona || "";
    $("saudacao").textContent = `${h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"}${nome ? ", " + nome : ""}!`;
    const deHoje = movs.filter((m) => diaLocal(m.data) === hojeStr());
    const ent = deHoje.filter((m) => m.tipo === "entrada").reduce((a, m) => a + m.valor, 0);
    const sai = deHoje.filter((m) => m.tipo === "saida").reduce((a, m) => a + m.valor, 0);
    $("hoje-entradas").textContent = formatarMoeda(ent);
    $("hoje-saidas").textContent = formatarMoeda(sai);
    $("hoje-saldo").textContent = formatarMoeda(ent - sai);
    $("hoje-saldo").classList.toggle("negativo", ent - sai < 0);

    const mes = inicioDoMes(new Date());
    const doMes = movs.filter((m) => noMes(m.data, mes));
    const entM = doMes.filter((m) => m.tipo === "entrada").reduce((a, m) => a + m.valor, 0);
    const saiM = doMes.filter((m) => m.tipo === "saida").reduce((a, m) => a + m.valor, 0);
    $("linha-mes").innerHTML = `<i class="fa-solid fa-calendar" style="color:var(--ouro)"></i> Neste mês: vendeu <b style="color:var(--verde)">${formatarMoeda(entM)}</b>, gastou <b style="color:var(--vermelho)">${formatarMoeda(saiM)}</b> e sobrou <b>${formatarMoeda(entM - saiM)}</b>.`;

    atualizarChavesChuva();
    const saboresAcabados = (p) => temEstoquePorSabor(p) ? opcoesLigadas(p).filter((o) => estoqueDoSabor(p, o) === 0) : [];
    const produzir = produtos.filter((p) => p.ativo !== false && controlaEstoque(p) && (Number(p.estoque) <= Number(p.estoqueMinimo ?? 3) || saboresAcabados(p).length))
        .sort((a, b) => a.estoque - b.estoque);
    $("lista-produzir").innerHTML = produzir.length ? produzir.map((p) => {
        const acabados = saboresAcabados(p);
        const situacao = Number(p.estoque) === 0 ? '<span class="pilula acabou">Acabou</span>'
            : `Restam ${p.estoque}${acabados.length ? ` · acabou: ${escaparHtml(acabados.join(", "))}` : ""}`;
        // Produto com quantidade por sabor: o botão leva para a tela de Estoque, onde dá para escolher o sabor
        const botao = temEstoquePorSabor(p)
            ? `<button class="btn btn-claro btn-editar" data-ver-estoque="${p.id}">Sabores</button>`
            : `<div class="contador"><button data-estoque="${p.id}" data-delta="1" class="mais" aria-label="Produzi mais um">+</button></div>`;
        return `
        <div class="linha-lista">
            <img ${Fotos.attr(p)} alt="">
            <div class="info"><strong>${escaparHtml(p.nome)}</strong><small>${situacao}</small></div>
            ${botao}
        </div>`;
    }).join("") : `<p class="vazio">Tudo certo! Nenhum produto acabando. 🎉</p>`;

    $("lista-hoje").innerHTML = deHoje.length ? deHoje.slice(0, 8).map((m) => htmlMov(m)).join("") : `<p class="vazio">Nenhum movimento hoje ainda.</p>`;
}

// ─── VENDER (BALCÃO) ─────────────────────────────────────────────────────────
function renderVender() {
    const termo = $("vender-busca").value.trim().toLowerCase();
    $("cat-vender").innerHTML = `<button data-cat="" class="${catVender ? "" : "ativo"}">Tudo</button>` +
        categorias.map((c) => `<button data-cat="${c.id}" class="${catVender === c.id ? "ativo" : ""}">${escaparHtml(c.nome)}</button>`).join("");
    const lista = produtos.filter((p) => p.ativo !== false && (!termo || p.nome.toLowerCase().includes(termo)) && (termo || !catVender || p.categoria === catVender));
    $("grade-vender").innerHTML = lista.map((p) => {
        const naCesta = cesta.filter((i) => i.id === p.id).reduce((a, i) => a + i.quantidade, 0);
        const zerado = controlaEstoque(p) && Number(p.estoque) - naCesta <= 0;
        return `
            <button class="tile${zerado ? " zerado" : ""}${naCesta ? " na-cesta" : ""}" data-vender="${p.id}">
                <img ${Fotos.attr(p)} alt="" loading="lazy">
                ${naCesta ? `<b class="tile-qtd">${naCesta}</b>` : ""}
                ${controlaEstoque(p) ? `<b class="tile-estoque">${Math.max(0, p.estoque - naCesta)} disp.</b>` : ""}
                <span>${escaparHtml(p.nome)}</span>
                <em>${formatarMoeda(precoBase(p))}</em>
            </button>`;
    }).join("") || `<p class="vazio">Nenhum produto encontrado.</p>`;
    renderCesta();
}

function totalCesta() { return cesta.reduce((a, i) => a + i.preco * i.quantidade, 0); }

function renderCesta() {
    $("cesta-itens").innerHTML = cesta.length ? cesta.map((i, idx) => `
        <div class="cesta-item">
            <div><strong>${escaparHtml(i.nome)}</strong><small>${i.detalhe ? escaparHtml(i.detalhe) + " · " : ""}${formatarMoeda(i.preco)} cada</small></div>
            <div class="contador">
                <button data-cesta="${idx}" data-delta="-1" aria-label="Menos">−</button>
                <span>${i.quantidade}</span>
                <button data-cesta="${idx}" data-delta="1" aria-label="Mais">+</button>
            </div>
        </div>`).join("") : `<p class="vazio">Toque nos produtos para adicionar.</p>`;
    const total = totalCesta();
    $("cesta-total").textContent = formatarMoeda(total);
    $("cesta-concluir").disabled = !cesta.length;
    $("cesta-troco-campo").hidden = pagamentoCesta !== "Dinheiro";
    const recebido = Number($("cesta-recebido").value);
    $("cesta-troco").textContent = recebido > 0
        ? (recebido >= total ? `Troco: ${formatarMoeda(recebido - total)}` : `Faltam ${formatarMoeda(total - recebido)}`)
        : "";
    const qtd = cesta.reduce((a, i) => a + i.quantidade, 0);
    $("barra-cesta").hidden = !qtd || paginaAtual !== "vender";
    $("barra-cesta-qtd").textContent = `${qtd} ${qtd === 1 ? "item" : "itens"}`;
    $("barra-cesta-total").textContent = formatarMoeda(total);
}

const saborNaCesta = (id, sabor) => cesta.filter((i) => i.id === id && i.opcao === sabor).reduce((a, i) => a + i.quantidade, 0);
function colocarNaCesta(p, tamanho, opcao) {
    const naCesta = cesta.filter((i) => i.id === p.id).reduce((a, i) => a + i.quantidade, 0);
    if (controlaEstoque(p) && naCesta + 1 > Number(p.estoque)) {
        avisar(`"${p.nome}" está sem estoque. Atualize em Estoque se tiver mais.`, false);
        return;
    }
    const estSabor = opcao ? estoqueDoSabor(p, opcao) : null;
    if (estSabor !== null && saborNaCesta(p.id, opcao) + 1 > estSabor) {
        avisar(`${opcao} está sem estoque. Atualize em Estoque se tiver mais.`, false);
        return;
    }
    const detalhe = [tamanho?.nome, opcao].filter(Boolean).join(" · ");
    const existente = cesta.find((i) => i.id === p.id && i.detalhe === detalhe);
    if (existente) existente.quantidade++;
    else cesta.push({ id: p.id, nome: p.nome, detalhe, opcao: opcao || null, preco: Number(tamanho?.preco ?? precoBase(p)), quantidade: 1 });
    renderVender();
}

function escolherOpcao(p) {
    const tam = tamanhosDe(p);
    const ops = opcoesLigadas(p);
    let tSel = tam.length > 1 ? null : tam[0];
    let oSel = ops.length ? null : "";
    $("jo-titulo").textContent = p.nome;
    const desenhar = () => {
        $("jo-conteudo").innerHTML = `
            ${tam.length > 1 ? `<p class="rotulo">Tamanho</p><div class="opcao-lista">${tam.map((t, i) => `<button data-t="${i}" style="${tSel === t ? "border-color:var(--ouro);background:#fdf3dc" : ""}"><span>${escaparHtml(t.nome)}</span><b>${formatarMoeda(t.preco)}</b></button>`).join("")}</div>` : ""}
            ${ops.length ? `<p class="rotulo" style="margin-top:1rem">${escaparHtml(p.opcaoInclusa.label || "Opção")}</p><div class="opcao-lista">${ops.map((o) => {
                const est = estoqueDoSabor(p, o);
                const resta = est === null ? null : Math.max(0, est - saborNaCesta(p.id, o));
                return `<button data-o="${escaparHtml(o)}" ${resta === 0 ? "disabled" : ""} style="${oSel === o ? "border-color:var(--ouro);background:#fdf3dc" : ""}${resta === 0 ? ";opacity:.5" : ""}"><span>${escaparHtml(o)}</span>${resta === null ? "" : `<b>${resta === 0 ? "acabou" : resta + " disp."}</b>`}</button>`;
            }).join("")}</div>` : ""}
            <div class="janela-botoes"><button class="btn btn-ouro btn-grande" id="jo-ok" ${tSel && oSel !== null ? "" : "disabled"}><i class="fa-solid fa-plus"></i> Colocar na venda</button></div>`;
    };
    desenhar();
    $("jo-conteudo").onclick = (e) => {
        const bt = e.target.closest("button[data-t]"), bo = e.target.closest("button[data-o]");
        if (bt) { tSel = tam[Number(bt.dataset.t)]; desenhar(); }
        else if (bo) { oSel = bo.dataset.o; desenhar(); }
        else if (e.target.closest("#jo-ok")) { fecharJanela(); colocarNaCesta(p, tSel, oSel); }
    };
    abrirJanela("jn-opcao");
}

async function concluirVenda() {
    if (!cesta.length) return;
    const total = totalCesta();
    const cliente = $("cesta-cliente").value.trim();
    $("cesta-concluir").disabled = true;
    try {
        for (const i of cesta) await mudarEstoque(i.id, -i.quantidade, i.opcao);
        await registrarMovimento({
            tipo: "entrada", categoria: "Venda no balcão", valor: total, pagamento: pagamentoCesta,
            descricao: (cliente ? cliente + ": " : "") + cesta.map((i) => `${i.quantidade}x ${i.nome}${i.detalhe ? " (" + i.detalhe + ")" : ""}`).join(", "),
            itens: cesta.map((i) => ({ id: i.id, nome: i.nome, quantidade: i.quantidade, preco: i.preco, ...(i.opcao ? { opcao: i.opcao } : {}) })),
        });
        cesta = [];
        $("cesta-cliente").value = ""; $("cesta-recebido").value = "";
        avisar(`Venda de ${formatarMoeda(total)} registrada!`);
        renderVender();
        window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
        console.error(e); avisar("Não foi possível registrar a venda. Tente de novo.", false);
    } finally { $("cesta-concluir").disabled = !cesta.length; }
}

// ─── PEDIDOS DO SITE ─────────────────────────────────────────────────────────
// Etapas como no painel da Açaí da Bru: Recebido → Em preparo → Saiu para entrega
// (ou Pronto para retirada) → Entregue. "Saiu para entrega"/"Pronto p/ retirada" já abre o
// WhatsApp com o aviso; nas outras etapas aparece o botão "Avisar a cliente" (entregue não avisa).
const ETAPAS_PED = ["novo", "confirmado", "saiu", "entregue"];
const ehEntrega = (p) => p.tipoEntrega === "Entrega";
const ehPix = (p) => /pix/i.test(p.pagamento || "");
const rotuloEtapa = (s, p) => ({
    novo: "Novo", confirmado: "Em preparo",
    saiu: p && !ehEntrega(p) ? "Pronto p/ retirada" : "Saiu p/ entrega",
    entregue: "Entregue", cancelado: "Cancelado",
}[s] || s);

function linkCliente(p, texto) {
    let num = (p.telefone || "").replace(/\D/g, "");
    if (num.length <= 11) num = "55" + num;
    return `https://wa.me/${num}?text=${encodeURIComponent(texto)}`;
}

// ── Mensagens para a cliente (a Dani pode mudar em Ajustes › Mensagens) ──
const MSG_PADRAO = {
    recebidoPix: "Olá, {nome}! Aqui é da {loja} 😊 Recebemos seu pedido nº {pedido}!\n\nSegue nossa chave Pix para o pagamento:\n\n{pix}\n\n{link_pix}\n\nDepois de pagar, manda o comprovante aqui, por favor. Obrigada! 🥰",
    recebido: "Olá, {nome}! Aqui é da {loja} 😊 Recebemos seu pedido nº {pedido} e já estamos preparando com muito carinho! 🍰",
    pixRecebido: "Pix recebido, muito obrigada, {nome}! 🥰 Seu pedido nº {pedido} já está sendo preparado.",
    saiu: "{nome}, seu pedido nº {pedido} saiu para entrega! 🛵 Já já chega aí. 🍰",
    retirada: "{nome}, seu pedido nº {pedido} está pronto! 🍰 Pode vir buscar. Quando chegar, me avisa aqui no WhatsApp, por favor. Não precisa buzinar: temos câmeras e já vemos quando você chega. 💛",
    remarcar: "Oi, {nome}! Aqui é da {loja} 😊 Sobre o seu pedido nº {pedido}: no horário que você escolheu não vamos conseguir deixar pronto. 😕 Podemos combinar a retirada para {retirada}? Se não der para você, me fala qual horário fica melhor. 💛",
    naoAtendeu: "Oi, {nome}! Nosso entregador passou aí com o seu pedido nº {pedido}, mas ninguém atendeu. 😕 Ele precisou voltar com o pedido.\n\nPara uma nova entrega, é cobrada uma taxa de retorno de {taxa_retorno} (o total fica {total}). Me avisa quando puder receber, ou se prefere vir buscar! 💛",
    entregue: "Pedido entregue! Muito obrigada pela preferência, {nome} 🥰 Esperamos que goste! Qualquer coisa, é só chamar aqui.",
    cancelado: "Olá, {nome}. Infelizmente seu pedido nº {pedido} foi cancelado. Qualquer dúvida, é só chamar a gente por aqui.",
    encomenda: "Olá, {nome}! Aqui é da {loja} 😊 Recebemos sua encomenda nº {pedido} para {data}.\n\nPara garantir, falta o sinal de {sinal} no Pix:\n\n{pix}\n\n{link_pix}\n\nPode mandar o comprovante aqui! 🥰",
    sinalRecebido: "Sinal recebido, obrigada, {nome}! 🎉 Sua encomenda nº {pedido} está confirmada para {data}. Falta {restante}, que você paga no dia.",
};
// Taxa quando o entregador volta porque ninguém atendeu (Ajustes > Entrega)
const taxaRetorno = () => Math.max(0, Number(config.taxaRetorno ?? 3) || 0);
// Texto do botão "Avisar a cliente: …" conforme a etapa
const ROTULO_AVISO = {
    naoAtendeu: "ninguém atendeu (taxa de retorno)",
    recebido: "pedido aceito", recebidoPix: "pedido aceito + Pix", pixRecebido: "Pix recebido",
    saiu: "saiu para entrega", retirada: "pronto para retirada", cancelado: "pedido cancelado", remarcar: "outro horário de retirada",
    encomenda: "encomenda aceita (pedir o sinal)", sinalRecebido: "sinal recebido", entregue: "entregue",
};
const MSG_CAMPOS = [
    ["recebidoPix", "Pedido recebido · pagamento no Pix", "Abre no botão \"Avisar a cliente\" depois de aceitar, quando a cliente escolheu Pix. {pix} manda a chave e o valor."],
    ["recebido", "Pedido recebido · cartão ou dinheiro", "Abre no botão \"Avisar a cliente\" depois de aceitar o pedido."],
    ["pixRecebido", "Pix recebido", "Abre no botão \"Avisar a cliente\" depois de marcar o Pix como recebido."],
    ["saiu", "Saiu para entrega", "Abre sozinha ao tocar em \"Saiu para entrega\"."],
    ["retirada", "Pronto para retirada", "Abre sozinha ao tocar em \"Pronto p/ retirada\"."],
    ["remarcar", "Retirada · combinar outro horário", "Abre no botão \"Combinar outro horário\" de um pedido de retirada. {retirada} = o dia e o horário novos."],
    ["naoAtendeu", "Ninguém atendeu na entrega", "Abre no botão \"Avisar a cliente\" depois de marcar \"Ninguém atendeu\". {taxa_retorno} = valor da taxa de retorno."],
    ["cancelado", "Cancelado", "Abre no botão \"Avisar\" de um pedido cancelado."],
    ["encomenda", "Encomenda recebida · pedir o sinal", "Abre ao aceitar uma encomenda que ainda não pagou o sinal."],
    ["sinalRecebido", "Sinal da encomenda recebido", "Abre no botão \"Avisar a cliente\" depois de marcar o sinal como pago."],
];
// Avisos do site editáveis (o padrão fica em AVISOS_PADRAO, no dados.js)
const AVISOS_CAMPOS = [
    ["teleEncerrada", "🚲 Tele-entrega encerrada (alta demanda)", "Aparece quando você liga \"Encerrar a tele-entrega de hoje\".", 2],
    ["teleMomento", "🛵 No momento não temos tele", "Aparece quando você liga \"No momento não temos tele\". A previsão de volta entra sozinha depois.", 1],
    ["chuvaTitulo", "🌧️ Chuva · título do aviso", "Título da caixinha azul que aparece para quem pede entrega em dia de chuva.", 1],
    ["chuvaAviso", "🌧️ Chuva · texto do aviso", "Texto da caixinha azul (também aparece depois que o pedido é enviado).", 3],
    ["chuvaCiente", "🌧️ Chuva · frase para a cliente marcar", "A cliente precisa marcar essa frase para continuar.", 1],
    ["retiradaTitulo", "⏳ Retirada · título do aviso", "Aparece para quem escolhe \"Vou buscar\".", 1],
    ["retiradaAviso", "⏳ Retirada · texto do aviso", "Use {tempo} para o tempo de preparo e {nome} para o seu nome.", 3],
    ["retiradaCiente", "⏳ Retirada · frase para a cliente marcar", "A cliente precisa marcar essa frase para continuar.", 1],
    ["seloPagamento", "🔒 Pagamento · aviso de segurança", "Aparece na etapa de pagamento do carrinho. Use {nome} para o seu nome.", 3],
    ["altaDemanda", "🚨 Alta demanda · aviso no site", "Aparece no topo do site quando você liga \"Alta demanda\".", 2],
    ["altaDemandaPedido", "🚨 Alta demanda · frase na mensagem de pedido aceito", "Vai no fim da mensagem de pedido aceito, só com \"Alta demanda\" ligada.", 2],
    ["pausa", "⏸️ Pausa", "Aparece no topo do site quando você liga \"Pausar pedidos agora\".", 2],
];
const modeloMsg = (k) => {
    const t = (config.mensagens || {})[k];
    return typeof t === "string" && t.trim() ? t : MSG_PADRAO[k];
};
const primeiroNome = (p) => {
    const partes = String(p.cliente || "").trim().split(/\s+/);
    return /^(seu|dona|sr\.?|sra\.?)$/i.test(partes[0]) && partes[1] ? partes[0] + " " + partes[1] : partes[0] || "";
};
// Valor a pagar no Pix agora: na encomenda é o sinal; no resto, o total
const valorPix = (p) => (p.encomenda && !p.encomenda.sinalPago ? Number(p.encomenda.sinal) : p.pixParte ? Number(p.pixParte) : Number(p.total)) || 0;
function linkPagPix(p) {
    if (!config.chavePix || !config.pixNome) return "";
    const base = location.href.split("#")[0].split("?")[0].replace(/[^/]*$/, "");
    return `Pague fácil (QR Code ou copia e cola): ${base}pix.html?c=${encodeURIComponent(p.codigo || "")}&v=${valorPix(p).toFixed(2)}`;
}
function blocoPix(p) {
    if (!config.chavePix) return "";
    return [
        `Chave Pix: ${config.chavePix}`,
        config.pixNome ? `Nome: ${config.pixNome}${config.pixBanco ? ` (${config.pixBanco})` : ""}` : "",
        `Valor: ${formatarMoeda(valorPix(p))}`,
    ].filter(Boolean).join("\n");
}
function montarMensagem(chave, p) {
    const e = p.encomenda || {};
    const vals = {
        nome: primeiroNome(p), pedido: p.codigo || "", loja: config.nomeLoja || "Usina dos Assados",
        total: formatarMoeda(p.total), pix: blocoPix(p), link_pix: linkPagPix(p),
        data: e.data ? dataEncomendaBR(e.data).replace(/ \(.*\)$/, "") : "",
        sinal: e.sinal ? formatarMoeda(e.sinal) : "", restante: e.restante !== undefined ? formatarMoeda(e.restante) : "",
        taxa_retorno: formatarMoeda(p.ultimaTaxaRetorno || taxaRetorno()),
        retirada: p.retirada || "",
    };
    let modelo = String(modeloMsg(chave));
    // Alta demanda ligada: a mensagem de pedido aceito avisa que pode demorar
    if (altaDemandaHoje(config) && ["recebido", "recebidoPix"].includes(chave)) modelo += "\n\n" + avisoSite(config, "altaDemandaPedido");
    // Retirada: a mensagem de pedido aceito já deixa o horário combinado por escrito
    if (["recebido", "recebidoPix"].includes(chave) && !ehEntrega(p) && p.retirada && !/\{retirada\}/.test(modelo)) modelo += "\n\n🕐 Retirada confirmada: {retirada}.";
    return modelo
        .replace(/\{(\w+)\}/g, (m, k) => (k in vals ? vals[k] : m))
        .replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
}
// Qual mensagem vale para o pedido nesta etapa
function chaveMensagem(p, etapa = p.status) {
    if (etapa === "confirmado" && p.aguardandoRetorno) return "naoAtendeu";
    if (etapa === "novo" || etapa === "confirmado") {
        if (p.encomenda) return p.encomenda.sinalPago ? "sinalRecebido" : "encomenda";
        if (etapa === "confirmado" && p.pago) return "pixRecebido";
        return ehPix(p) && !p.pago ? "recebidoPix" : "recebido";
    }
    if (etapa === "saiu") return ehEntrega(p) ? "saiu" : "retirada";
    return etapa;
}
// ── Combinar outro horário de retirada ──
// Mesmos horários do site: faixas de "Ajustes > Horário de retirada", sem o intervalo de almoço.
function faixasRetirada(isoDia) {
    const hm = (m) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const ini = minutosDe(config.retiradaHoraInicio || "09:00");
    let fim = minutosDe(config.retiradaHoraFim || "18:00");
    if (fim <= ini) fim += 1440;
    const passo = Number(config.retiradaIntervalo) || 60;
    const iIni = config.intervaloInicio, iFim = config.intervaloFim;
    const temAlmoco = iIni && iFim && minutosDe(iFim) > minutosDe(iIni);
    const agora = new Date();
    const hojeIso = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
    const minAgora = agora.getHours() * 60 + agora.getMinutes();
    const lista = [];
    for (let m = ini; m + Math.min(passo, 30) <= fim; m += passo) {
        const h = m % 1440;
        const liberado = isoDia === hojeIso && intervaloRetiradaHoje(config) && m < 1440 && h >= minutosDe(retiradaNoIntervaloDesde(config));
        if (temAlmoco && h >= minutosDe(iIni) && h < minutosDe(iFim) && !liberado) continue;
        if (isoDia === hojeIso && m < minAgora) continue;
        let f = Math.min(m + passo, fim);
        if (temAlmoco && h < minutosDe(iIni) && h + (f - m) > minutosDe(iIni)) f = m + (minutosDe(iIni) - h);
        lista.push(`${hm(m)} às ${hm(f)}${m >= 1440 ? " (madrugada)" : ""}`);
    }
    return lista;
}
let remarcando = null;
function preencherHorasRemarcar() {
    const l = faixasRetirada($("rm-dia").value);
    $("rm-hora").innerHTML = l.length ? l.map((x) => `<option>${x}</option>`).join("") : `<option value="">Sem horário nesse dia</option>`;
}
function abrirRemarcar(p) {
    remarcando = p;
    const d = new Date();
    $("rm-dia").value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    $("rm-antes").innerHTML = `${escaparHtml(p.cliente)} escolheu: <b>${escaparHtml(p.retirada || "-")}</b>${p.retiradaObs ? `<br>Observação: ${escaparHtml(p.retiradaObs)}` : ""}`;
    preencherHorasRemarcar();
    abrirJanela("jn-remarcar");
}
async function salvarRemarcar() {
    const p = remarcando;
    if (!p || !$("rm-dia").value || !$("rm-hora").value) { avisar("Escolha o dia e o horário.", false); return; }
    const [a, m, d] = $("rm-dia").value.split("-");
    const novo = `${d}/${m}/${a} das ${$("rm-hora").value}`;
    const agora = new Date().toISOString();
    const antes = p.retirada || "";
    p.retirada = novo; p.retiradaRemarcada = true;
    p.avisos = { ...(p.avisos || {}), remarcar: agora };
    abrirWhats(p, "remarcar"); // no toque, antes de salvar (senão o celular bloqueia)
    fecharJanela();
    try {
        await Dados.salvar("pedidos", p.docId, { retirada: novo, retiradaRemarcada: true, retiradaAntes: p.retiradaAntes || antes, avisos: p.avisos });
        avisar(`Horário combinado: ${novo}.`);
    } catch (e) {
        console.error("Remarcar:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    }
    atualizarTela();
}

const abrirWhats = (p, chave) => { if ((p.telefone || "").replace(/\D/g, "")) window.open(linkCliente(p, montarMensagem(chave, p)), "_blank"); };

// Encomendas: pedidos com data marcada e sinal (vêm do site)
const encomendasAbertas = () => pedidos.filter((p) => p.encomenda && ["novo", "confirmado", "saiu"].includes(p.status))
    .sort((a, b) => (a.encomenda.data || "").localeCompare(b.encomenda.data || ""));
const dataEncomendaBR = (iso) => {
    if (!iso) return "";
    const [a, m, d] = iso.split("-");
    const dt = new Date(+a, +m - 1, +d);
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const dias = Math.round((dt - hoje) / 86400000);
    const quando = dias === 0 ? " (hoje)" : dias === 1 ? " (amanhã)" : dias > 1 ? ` (daqui a ${dias} dias)` : " (já passou)";
    const sem = dt.toLocaleDateString("pt-BR", { weekday: "long" });
    return `${sem.charAt(0).toUpperCase() + sem.slice(1)}, ${d}/${m}${quando}`;
};
function blocoEncomenda(p) {
    const e = p.encomenda;
    if (!e) return "";
    return `
        <div class="pedido-encomenda ${e.sinalPago ? "pago" : "aguardando"}">
            <div><b>${e.tipo === "natal" ? "🎄 Encomenda de Natal" : "📦 Encomenda"}</b> · ${escaparHtml(dataEncomendaBR(e.data))}</div>
            ${e.folga ? `<div class="enc-folga-tag">⚠️ Dia de folga: confirmar se dá para fazer</div>` : ""}
            <div class="enc-linha"><span>Sinal ${e.percentual}%</span><b>${formatarMoeda(e.sinal)}</b>
                <span class="etiqueta-sinal">${e.sinalPago ? "✅ Sinal pago" : "⏳ Aguardando o Pix"}</span></div>
            <div class="enc-linha"><span>Falta receber</span><b>${formatarMoeda(e.sinalPago ? e.restante : p.total)}</b></div>
        </div>`;
}


function trilhaEtapas(p) {
    if (p.status === "cancelado") return `<div class="trilha-etapas cancelada"><i class="fa-solid fa-ban"></i> Pedido cancelado</div>`;
    const atual = ETAPAS_PED.indexOf(p.status);
    const icones = { novo: "fa-bell", confirmado: "fa-kitchen-set", saiu: ehEntrega(p) ? "fa-motorcycle" : "fa-bag-shopping", entregue: "fa-circle-check" };
    const nomes = { novo: "Recebido", confirmado: "Em preparo", saiu: ehEntrega(p) ? "Saiu" : "Pronto", entregue: "Entregue" };
    return `<ol class="trilha-etapas">${ETAPAS_PED.map((s, i) =>
        `<li class="${i < atual ? "feita" : i === atual ? "atual" : ""}"><span><i class="fa-solid ${icones[s]}"></i></span><small>${nomes[s]}</small></li>`).join("")}</ol>`;
}

// Regra "1ª tele do dia grátis": acha os pedidos com tele do mesmo WhatsApp no mesmo dia.
// O site cobra sozinho quando a cliente pede de novo pelo mesmo celular; se ela pedir de outro
// aparelho, o painel avisa a Dani para combinar a tele.
const soDigitos = (t) => String(t || "").replace(/\D/g, "").slice(-9);
const diaDoPedido = (p) => { const d = new Date(p.criadoEm); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
function ordemTeleNoDia(p) {
    if (!ehEntrega(p) || !soDigitos(p.telefone) || (p.encomenda && p.encomenda.data > hojeStr())) return 0;
    const mesmos = pedidos.filter((x) => ehEntrega(x) && x.status !== "cancelado" && soDigitos(x.telefone) === soDigitos(p.telefone)
        && diaDoPedido(x) === diaDoPedido(p) && !(x.encomenda && x.encomenda.data > hojeStr()))
        .sort((a, b) => String(a.criadoEm).localeCompare(String(b.criadoEm)));
    return mesmos.findIndex((x) => x.docId === p.docId) + 1;
}
function avisoSegundaTele(p) {
    const ordem = ordemTeleNoDia(p);
    if (ordem < 2 || p.teleTerceirizada) return "";
    const valor = valorSegundaTele(config);
    if (p.segundaTele) return `<div class="aviso-segunda-tele ok">🛵 ${ordem}º pedido com tele hoje desta cliente: tele de ${formatarMoeda(p.segundaTele)} já cobrada.</div>`;
    if (!valor || Number(p.frete) > 0) return `<div class="aviso-segunda-tele ok">🛵 ${ordem}º pedido com tele hoje desta cliente.</div>`;
    return `<div class="aviso-segunda-tele">⚠️ ${ordem}º pedido com tele hoje deste WhatsApp, mas o site <b>não cobrou</b> os ${formatarMoeda(valor)} (ela pediu de outro celular). Combine a tele com ela.</div>`;
}

function renderPedidos() {
    // Filtro por dia (pelo dia em que a cliente fez o pedido). Padrão: hoje.
    if (diaPedidos === null) diaPedidos = hojeStr();
    const doDia = (p) => !diaPedidos || diaLocal(p.criadoEm) === diaPedidos;
    $("ped-dia").value = diaPedidos;
    $("ped-dia-nome").textContent = !diaPedidos ? "Todos os dias" : diaPedidos === hojeStr() ? "Hoje" : diaExtenso(diaPedidos + "T12:00:00");
    $("ped-hoje").hidden = diaPedidos === hojeStr();
    $("ped-todos").classList.toggle("ativo", !diaPedidos);
    // Pedidos em aberto de outros dias: avisa, para nenhum ficar esquecido
    const abertosFora = pedidos.filter((p) => ["novo", "confirmado", "saiu"].includes(p.status) && !p.encomenda && !doDia(p));
    $("ped-outros-dias").hidden = !abertosFora.length;
    if (abertosFora.length) $("ped-outros-dias").innerHTML = `⚠️ ${abertosFora.length === 1 ? "1 pedido em aberto" : abertosFora.length + " pedidos em aberto"} de outro dia. <button type="button" class="link-botao" id="ped-ver-abertos">Ver todos os dias</button>`;
    // Quantidade em todas as etapas (mostra 0 também). Vermelho = tem pedido esperando a Dani.
    // Encomenda já aceita sai de "Em preparo"/"A caminho" e fica só na aba Encomendas (separada por data)
    const soNaEncomenda = (p) => p.encomenda && ["confirmado", "saiu"].includes(p.status);
    const qtd = { encomendas: encomendasAbertas().length };
    ["novo", "confirmado", "saiu", "entregue", "cancelado"].forEach((s) => { qtd[s] = pedidos.filter((p) => p.status === s && doDia(p) && !soNaEncomenda(p)).length; });
    Object.entries(qtd).forEach(([s, n]) => {
        const el = $("qtd-" + s); if (!el) return;
        el.textContent = n;
        el.classList.toggle("zero", !n || s === "entregue" || s === "cancelado");
    });
    $$("#abas-pedidos button").forEach((b) => b.classList.toggle("ativo", b.dataset.status === statusPedidos));
    const lista = statusPedidos === "encomendas" ? encomendasAbertas() : pedidos.filter((p) => p.status === statusPedidos && doDia(p) && !soNaEncomenda(p));
    const vazio = { novo: "Nenhum pedido novo agora. Quando chegar, ele aparece aqui.", confirmado: "Nenhum pedido em preparo.", saiu: "Nenhum pedido a caminho ou esperando retirada.", entregue: "Nenhum pedido entregue ainda.", cancelado: "Nenhum pedido cancelado.", encomendas: "Nenhuma encomenda marcada. Quando uma cliente encomendar pelo site, ela aparece aqui, por data." };
    let diaAnterior = null;
    $("lista-pedidos").innerHTML = lista.length ? lista.map((p) => {
        let cabecalhoDia = "";
        if (statusPedidos === "encomendas" && p.encomenda.data !== diaAnterior) {
            diaAnterior = p.encomenda.data;
            cabecalhoDia = `<p class="dia-cabecalho dia-encomenda"><span>${escaparHtml(dataEncomendaBR(p.encomenda.data))}</span><span>${lista.filter((x) => x.encomenda.data === p.encomenda.data).length}</span></p>`;
        }
        const nome1 = primeiroNome(p);
        const temTel = !!(p.telefone || "").replace(/\D/g, "");
        const w = "";  // as etapas não abrem mais o WhatsApp sozinhas (botão "Avisar a cliente")
        const aberto = ["novo", "confirmado", "saiu"].includes(p.status);
        const b = (acao, classe, icone, texto) => `<button class="btn ${classe}" data-pedido="${p.docId}" data-acao="${acao}"><i class="fa-solid ${icone}"></i> ${texto}</button>`;
        // Botão principal: a próxima etapa (só muda a etapa, não manda mensagem)
        const principal = {
            novo: b("aceitar", "btn-verde btn-grande", "fa-check", `Aceitar pedido${temTel ? ` e avisar <i class="fa-brands fa-whatsapp"></i>` : ""}`),
            confirmado: b("saiu", "btn-verde btn-grande", ehEntrega(p) ? "fa-motorcycle" : "fa-bag-shopping", `${ehEntrega(p) ? "Saiu para entrega" : "Pronto p/ retirada"}${temTel ? ` e avisar <i class="fa-brands fa-whatsapp"></i>` : ""}`),
            saiu: b("entregar", "btn-verde btn-grande", "fa-circle-check", `Entregue${w}`),
        }[p.status] || "";
        const pagamento = p.encomenda && aberto && !p.encomenda.sinalPago
            ? b("sinal", "btn-ouro btn-grande", "fa-money-bill-wave", `Sinal pago (${formatarMoeda(p.encomenda.sinal)})${w}`)
            : !p.encomenda && ehPix(p) && !p.pago && aberto && p.status !== "novo"
            ? b("pix", "btn-ouro btn-grande", "fa-money-bill-wave", `Pix recebido${w}`) : "";
        // Avisar a cliente: só quando a Dani quiser (não abre mais sozinho). Pedido entregue não avisa.
        const chaveAviso = chaveMensagem(p);
        const jaAvisou = (p.avisos || {})[chaveAviso];
        const avisoBtn = temTel && ["confirmado", "saiu", "cancelado"].includes(p.status)
            ? `<button class="btn ${jaAvisou ? "btn-claro btn-pequeno" : "btn-whats-contorno"} btn-avisar" data-pedido="${p.docId}" data-acao="reenviar"><i class="fa-brands fa-whatsapp"></i> ${jaAvisou ? `Cliente avisada ✓ · mandar de novo` : `Avisar a cliente: ${ROTULO_AVISO[chaveAviso] || "mensagem"}`}</button>`
            : "";
        const telProblema = p.telefone ? problemaWhats(p.telefone) : "Sem número";
        const extras = `
            ${p.status !== "cancelado" || temTel ? b("corrigirtel", "btn-claro btn-pequeno", "fa-pen", "Corrigir WhatsApp") : ""}
            ${aberto && p.taxaRetorno ? b("tirartaxa", "btn-claro btn-pequeno", "fa-eraser", `Tirar taxa de retorno (${formatarMoeda(p.taxaRetorno)})`) : ""}
            ${!ehEntrega(p) && ["novo", "confirmado"].includes(p.status) && !p.encomenda ? b("remarcar", "btn-claro btn-pequeno", "fa-clock-rotate-left", "Combinar outro horário") : ""}
            ${p.status === "saiu" && ehEntrega(p) ? b("naoatendeu", "btn-claro btn-pequeno btn-nao-atendeu", "fa-door-closed", "Ninguém atendeu") : ""}
            ${aberto && p.status !== "novo" ? b("voltar", "btn-claro btn-pequeno", "fa-rotate-left", "Voltar etapa") : ""}
            ${aberto ? b("cancelar", "btn-claro btn-pequeno btn-perigo", "fa-xmark", p.status === "novo" ? "Recusar" : "Cancelar") : ""}`;
        const situacaoPag = p.encomenda ? "" : ehPix(p)
            ? (p.pago ? `<span class="pag-ok">✅ Pix recebido</span>` : `<span class="pag-espera">⏳ Aguardando o Pix</span>`)
            : "";
        return `${cabecalhoDia}
            <article class="pedido ${p.status}${p.encomenda ? " tem-encomenda" : ""}${p.docId === pedidoDestaque ? " destaque" : ""}" data-doc="${p.docId}">
                <div class="pedido-topo">
                    <div><strong>${escaparHtml(p.cliente)}</strong><small>Pedido ${escaparHtml(p.codigo)} · ${tempoAtras(p.criadoEm)}</small></div>
                    <span class="etiqueta ${p.status}">${rotuloEtapa(p.status, p)}</span>
                </div>
                ${trilhaEtapas(p)}
                ${p.naoAtendeu ? `<div class="aviso-nao-atendeu${p.aguardandoRetorno ? "" : " ok"}">🚪 Ninguém atendeu na entrega${p.naoAtendeu > 1 ? ` (${p.naoAtendeu}x)` : ""}${p.aguardandoRetorno ? " — aguardando nova entrega" : ""}${p.taxaRetorno ? ` · taxa de retorno ${formatarMoeda(p.taxaRetorno)}` : ""}</div>` : ""}
                ${avisoSegundaTele(p)}
                ${blocoEncomenda(p)}
                <div class="pedido-corpo">
                    <ul>${(p.itens || []).map((i) => `<li><span><b>${i.quantidade}x</b> ${escaparHtml(i.nome)}</span><span>${formatarMoeda(i.preco * i.quantidade)}</span></li>`).join("")}</ul>
                    <div class="pedido-info">
                        ${ehEntrega(p)
                ? `<span><i class="fa-solid fa-motorcycle"></i> Entregar em: <b>${escaparHtml(p.endereco)}</b> — ${escaparHtml(p.bairro)}</span>`
                : `<span><i class="fa-solid fa-house"></i> Vai buscar: <b>${escaparHtml(p.retirada)}</b>${p.retiradaRemarcada ? ` <small class="tel-corrigido">(horário combinado de novo)</small>` : ""}</span>`}
                        ${p.retiradaObs ? `<span><i class="fa-solid fa-clock"></i> Sobre a retirada: <b>${escaparHtml(p.retiradaObs)}</b></span>` : ""}
                        ${p.enderecoCliente ? `<span><i class="fa-solid fa-location-dot"></i> Endereço da cliente: <b>${escaparHtml(p.enderecoCliente)}</b></span>` : ""}
                        <span><i class="fa-solid fa-wallet"></i> ${escaparHtml(p.pagamento)} ${situacaoPag}</span>
                        <span><i class="fa-solid fa-phone"></i> ${temTel ? `<a href="${linkCliente(p, "")}" target="_blank" rel="noopener">${escaparHtml(p.telefone)}</a>` : escaparHtml(p.telefone || "")}${p.telefoneCorrigido ? ` <small class="tel-corrigido">(corrigido)</small>` : ""}</span>
                        ${telProblema ? `<span class="tel-suspeito">⚠️ Número suspeito (${escaparHtml(telProblema.replace(/\.$/, "").replace(/^\S/, (c) => c.toLowerCase()).replace("ddd", "DDD"))}). Responda pela conversa em que o pedido chegou e toque em "Corrigir WhatsApp".</span>` : ""}
                        ${p.observacao ? `<span><i class="fa-solid fa-comment"></i> ${escaparHtml(p.observacao)}</span>` : ""}
                    </div>
                    ${p.frete ? `<div style="display:flex;justify-content:space-between;margin-top:.5rem;color:var(--suave)"><span>Entrega${p.teleTerceirizada ? " (tele terceirizada)" : p.segundaTele ? " (2º pedido do dia)" : ""}</span><span>${formatarMoeda(p.frete)}</span></div>` : ""}
                    ${p.taxaRetorno ? `<div style="display:flex;justify-content:space-between;color:var(--suave)"><span>Taxa de retorno (ninguém atendeu)</span><span>${formatarMoeda(p.taxaRetorno)}</span></div>` : ""}
                    ${p.desconto ? `<div style="display:flex;justify-content:space-between;color:var(--verde)"><span>Desconto</span><span>- ${formatarMoeda(p.desconto)}</span></div>` : ""}
                    <div class="pedido-total"><span>Total</span><span>${formatarMoeda(p.total)}</span></div>
                </div>
                ${avisoBtn ? `<div class="pedido-avisar">${avisoBtn}</div>` : ""}
                <div class="pedido-botoes">${pagamento}${principal}</div>
                <div class="pedido-extras">${extras}</div>
            </article>`;
    }).join("") : `<div class="bloco"><p class="vazio">${vazio[statusPedidos]}</p></div>`;
}

async function acaoPedido(docId, acao) {
    const p = pedidos.find((x) => x.docId === docId);
    if (!p) return;
    const agora = new Date().toISOString();
    // As etapas NÃO abrem mais o WhatsApp: a Dani escolhe quando avisar, no botão "Avisar a cliente".
    // O WhatsApp abre já no toque (antes de salvar), senão o celular bloqueia a janela.
    // "Saiu para entrega" / "Pronto p/ retirada": já abre o WhatsApp da cliente com o aviso (no toque)
    // "Aceitar pedido": já abre o WhatsApp da cliente com a mensagem de pedido aceito (no toque)
    if (acao === "aceitar" && (p.telefone || "").replace(/\D/g, "")) {
        const chaveAceito = chaveMensagem(p, "novo");
        abrirWhats(p, chaveAceito);
        p.avisos = { ...(p.avisos || {}), [chaveAceito]: agora };
    }
    if (acao === "saiu") {
        const chaveSaiu = ehEntrega(p) ? "saiu" : "retirada";
        abrirWhats(p, chaveSaiu);
        p.avisos = { ...(p.avisos || {}), [chaveSaiu]: agora };
    }
    if (acao === "reenviar") {
        const chave = chaveMensagem(p);
        abrirWhats(p, chave);
        p.avisos = { ...(p.avisos || {}), [chave]: agora };
        try { await Dados.salvar("pedidos", docId, { avisos: p.avisos }); } catch (e) { console.error("Aviso:", e); }
        atualizarTela(); return;
    }

    if (acao === "aceitar") {
        for (const i of p.itens || []) await mudarEstoque(i.id, -i.quantidade, saborDoItem(i));
        p.status = "confirmado"; p.confirmadoEm = agora;
        await Dados.salvar("pedidos", docId, { status: p.status, confirmadoEm: agora, avisos: p.avisos || {} });
        avisar((p.telefone || "").replace(/\D/g, "") ? "Pedido aceito! O WhatsApp da cliente abriu com o aviso." : "Pedido aceito!");
    } else if (acao === "naoatendeu") {
        const taxa = taxaRetorno();
        const ok = await confirmar("Ninguém atendeu?",
            `O pedido de ${p.cliente} volta para "Em preparo", esperando uma nova entrega${taxa ? `, e soma a taxa de retorno de ${formatarMoeda(taxa)} ao total` : ""}. Depois, toque em "Avisar a cliente" para mandar a mensagem.`, "Sim, ninguém atendeu");
        if (!ok) { atualizarTela(); return; }
        p.status = "confirmado"; p.aguardandoRetorno = true;
        p.naoAtendeu = (Number(p.naoAtendeu) || 0) + 1;
        p.taxaRetorno = Math.round(((Number(p.taxaRetorno) || 0) + taxa) * 100) / 100;
        p.ultimaTaxaRetorno = taxa;
        p.total = Math.round(((Number(p.total) || 0) + taxa) * 100) / 100;
        const { naoAtendeu: _, ...outrosAvisos } = p.avisos || {};  // nova tentativa: o aviso volta a ficar pendente
        p.avisos = outrosAvisos;
        await Dados.salvar("pedidos", docId, { avisos: outrosAvisos, status: "confirmado", aguardandoRetorno: true, naoAtendeu: p.naoAtendeu, taxaRetorno: p.taxaRetorno, ultimaTaxaRetorno: taxa, total: p.total, naoAtendeuEm: agora });
        avisar(`Marcado: ninguém atendeu${taxa ? ` (+ ${formatarMoeda(taxa)})` : ""}. Toque em "Avisar a cliente" para mandar a mensagem.`);
    } else if (acao === "remarcar") {
        abrirRemarcar(p); atualizarTela(); return;
    } else if (acao === "corrigirtel") {
        const novo = prompt(`WhatsApp de ${p.cliente}\n\nCopie o número da conversa em que o pedido chegou e cole aqui:`, p.telefone || "");
        if (novo === null) { atualizarTela(); return; }
        const prob = problemaWhats(novo);
        if (prob) { avisar(prob, false); atualizarTela(); return; }
        const anterior = p.telefone || "";
        p.telefone = formatarWhats(novo); p.telefoneCorrigido = true;
        await Dados.salvar("pedidos", docId, { telefone: p.telefone, telefoneCorrigido: true, telefoneDigitado: p.telefoneDigitado || anterior });
        avisar(`WhatsApp corrigido: ${p.telefone}. Os avisos deste pedido vão para esse número.`);
    } else if (acao === "tirartaxa") {
        const ok = await confirmar("Tirar a taxa de retorno?", `O total de ${p.cliente} volta para ${formatarMoeda((Number(p.total) || 0) - (Number(p.taxaRetorno) || 0))}.`, "Sim, tirar a taxa");
        if (!ok) { atualizarTela(); return; }
        p.total = Math.round(((Number(p.total) || 0) - (Number(p.taxaRetorno) || 0)) * 100) / 100;
        p.taxaRetorno = 0;
        await Dados.salvar("pedidos", docId, { total: p.total, taxaRetorno: 0 });
        avisar("Taxa de retorno retirada.");
    } else if (acao === "saiu") {
        p.status = "saiu"; p.saiuEm = agora; p.aguardandoRetorno = false;
        await Dados.salvar("pedidos", docId, { status: "saiu", saiuEm: agora, aguardandoRetorno: false, avisos: p.avisos || {} });
        avisar(ehEntrega(p) ? "Pedido saiu para entrega! O WhatsApp da cliente abriu com o aviso." : "Pedido pronto para retirada! O WhatsApp da cliente abriu com o aviso.");
    } else if (acao === "voltar") {
        const anterior = { confirmado: "novo", saiu: "confirmado" }[p.status];
        if (!anterior) return;
        if (anterior === "novo") for (const i of p.itens || []) await mudarEstoque(i.id, i.quantidade, saborDoItem(i));
        p.status = anterior;
        await Dados.salvar("pedidos", docId, { status: anterior });
        avisar(`Pedido voltou para "${rotuloEtapa(anterior, p)}". Nenhuma mensagem foi enviada.`);
    } else if (acao === "pix") {
        p.pago = true; p.pagoEm = agora;
        await Dados.salvar("pedidos", docId, { pago: true, pagoEm: agora });
        avisar("Pix marcado como recebido!");
    } else if (acao === "sinal") {
        const e = { ...p.encomenda, sinalPago: true, sinalPagoEm: agora };
        p.encomenda = e;
        await Dados.salvar("pedidos", docId, { encomenda: e });
        await registrarMovimento({
            tipo: "entrada", categoria: "Sinal de encomenda", valor: e.sinal, pagamento: "Pix",
            descricao: `Sinal ${e.percentual}% · ${p.cliente} · encomenda ${p.codigo}`, pedido: p.codigo,
        });
        avisar(`Sinal de ${formatarMoeda(e.sinal)} registrado no caixa. A encomenda está garantida!`);
    } else if (acao === "entregar") {
        p.status = "entregue"; p.entregueEm = agora;
        await Dados.salvar("pedidos", docId, { status: p.status, entregueEm: agora });
        // Se o sinal já entrou no caixa, agora entra só o restante
        const jaRecebido = p.encomenda?.sinalPago ? Number(p.encomenda.sinal) || 0 : 0;
        const valor = Math.max(0, Math.round((p.total - jaRecebido) * 100) / 100);
        // Entra no caixa na data em que a cliente fez o pedido (assim cai no dia e no mês certos)
        const dataPed = p.criadoEm || agora;
        if (p.pixParte && !p.encomenda) {
            // Pago em duas formas: entra no caixa separado (Pix e Cartão), para o relatório bater
            const pix = Math.min(valor, Number(p.pixParte) || 0);
            await registrarMovimento({ data: dataPed, tipo: "entrada", categoria: "Pedido do site", valor: pix, pagamento: "Pix",
                descricao: `${p.cliente} · pedido ${p.codigo} (parte no Pix)`, itens: p.itens, pedido: p.codigo });
            await registrarMovimento({ data: dataPed, tipo: "entrada", categoria: "Pedido do site", valor: Math.round((valor - pix) * 100) / 100, pagamento: "Cartão",
                descricao: `${p.cliente} · pedido ${p.codigo} (parte no cartão)`, pedido: p.codigo });
        } else await registrarMovimento({
            data: dataPed, tipo: "entrada", categoria: "Pedido do site", valor, pagamento: (p.pagamento || "").split(" (")[0],
            descricao: `${p.cliente} · pedido ${p.codigo}${jaRecebido ? " (restante, sinal já recebido)" : ""}`, itens: p.itens, pedido: p.codigo,
        });
        avisar(`Pedido entregue! ${formatarMoeda(valor)} entrou no caixa.`);
    } else if (acao === "cancelar") {
        const ok = await confirmar(p.status === "novo" ? "Recusar este pedido?" : "Cancelar este pedido?",
            `O pedido de ${p.cliente} vai para "Cancelados". Depois, se quiser, use o botão "Avisar a cliente".`, "Sim, cancelar");
        if (!ok) { atualizarTela(); return; }
        if (p.status === "confirmado" || p.status === "saiu") for (const i of p.itens || []) await mudarEstoque(i.id, i.quantidade, saborDoItem(i));
        p.status = "cancelado";
        await Dados.salvar("pedidos", docId, { status: "cancelado" });
        avisar("Pedido cancelado.");
    }
    // A tela acompanha o pedido: vai para a aba da nova etapa e mostra o botão "Avisar a cliente"
    if (["aceitar", "saiu", "naoatendeu", "cancelar", "pix", "sinal"].includes(acao) && p.status && p.status !== "entregue" && paginaAtual === "pedidos" && statusPedidos !== "encomendas") {
        statusPedidos = p.encomenda && ["confirmado", "saiu"].includes(p.status) ? "encomendas" : p.status;
        if (diaPedidos && p.criadoEm && diaLocal(p.criadoEm) !== diaPedidos) diaPedidos = diaLocal(p.criadoEm);
        pedidoDestaque = docId;
        clearTimeout(acaoPedido._t);
        acaoPedido._t = setTimeout(() => { pedidoDestaque = null; document.querySelectorAll("article.pedido.destaque").forEach((el) => el.classList.remove("destaque")); }, 6000);
    }
    atualizarTela();
    if (pedidoDestaque === docId) {
        const card = document.querySelector(`article.pedido[data-doc="${docId}"]`);
        if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
    }
}

// ─── CARDÁPIO INICIAL (Firebase) ─────────────────────────────────────────────
// No Firebase o banco começa vazio: este botão envia o cardápio pronto do dados.js.
async function carregarCardapioInicial(botao) {
    const jaTem = produtos.length > 0;
    if (jaTem && !MODO_DEMO) { avisar("A loja já tem produtos cadastrados: o cardápio inicial não pode ser carregado de novo.", false); return; }
    const ok = await confirmar(
        jaTem ? "Carregar o cardápio de novo?" : "Carregar o cardápio inicial?",
        jaTem
            ? `Vou enviar ${SEED_PRODUTOS.length} produtos. Os que tiverem o mesmo número serão substituídos e as mudanças feitas neles voltam ao original.`
            : `Vou enviar ${SEED_PRODUTOS.length} produtos, ${SEED_CATEGORIAS.length} categorias e os ajustes da loja. Leva alguns segundos.`,
        jaTem ? "Sim, substituir" : "Sim, carregar");
    if (!ok) return;
    const textoOriginal = botao.innerHTML;
    $$("[data-carregar-cardapio]").forEach((b) => { b.disabled = true; });
    const tarefas = [
        ...SEED_CATEGORIAS.map((c) => () => Dados.salvar("categorias", c.id, c)),
        ...SEED_PRODUTOS.map((p) => () => Dados.salvar("produtos", p.id, Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)))),
        ...SEED_CUPONS.map((c) => () => Dados.salvar("cupons", c.id, c)),
    ];
    // Ajustes da loja: só completa o que ainda não existe (não apaga o que já foi configurado)
    tarefas.push(() => Dados.salvar("configuracoes", "geral", { ...SEED_CONFIG, ...(jaTem ? config : {}) }));
    let feitas = 0;
    try {
        for (let i = 0; i < tarefas.length; i += 20) {
            await Promise.all(tarefas.slice(i, i + 20).map((t) => t()));
            feitas = Math.min(tarefas.length, i + 20);
            botao.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Enviando ${feitas} de ${tarefas.length}...`;
        }
        await carregarTudo();
        avisar("Cardápio carregado! Já aparece no site.");
        atualizarTela();
    } catch (e) {
        console.error(e);
        avisar("Não consegui enviar tudo. Confira a internet e se as regras do Firestore foram publicadas, e tente de novo.", false);
    } finally {
        $$("[data-carregar-cardapio]").forEach((b) => { b.disabled = false; });
        botao.innerHTML = textoOriginal;
    }
}

// ─── TAMANHOS E SABORES EM CAIXINHAS ─────────────────────────────────────────
// Uma linha por tamanho (nome + preço) e uma caixinha por sabor, com botão para
// adicionar e remover — mais fácil de preencher do que escrever "nome | preço".
const linhaTamanhoHtml = (t = {}) => `
    <div class="linha-editavel linha-tamanho">
        <input type="text" class="lt-nome" placeholder="Ex.: Média" value="${escaparHtml(t.nome || "")}" aria-label="Nome do tamanho">
        <input type="text" class="lt-preco" placeholder="0,00" inputmode="decimal" value="${t.preco !== undefined && t.preco !== "" ? String(t.preco).replace(".", ",") : ""}" aria-label="Preço">
        <input type="text" class="lt-peso" placeholder="—" inputmode="decimal" value="${t.peso ? String(t.peso).replace(".", ",") : ""}" aria-label="Peso aproximado deste tamanho">
        <button type="button" class="btn-remover-linha" data-remover-linha aria-label="Remover"><i class="fa-solid fa-xmark"></i></button>
    </div>`;
const linhaSaborHtml = (s = "", ligado = true, qtd = "") => `
    <div class="linha-editavel linha-sabor${ligado ? "" : " desligado"}">
        <input type="text" class="ls-nome" placeholder="Ex.: Chocolate" value="${escaparHtml(s)}" aria-label="Opção">
        <label class="ls-qtd-rotulo"><span>Quantos tem</span><input type="number" class="ls-qtd" min="0" step="1" inputmode="numeric" placeholder="—" value="${qtd === null || qtd === undefined ? "" : qtd}" aria-label="Quantos tem deste sabor"></label>
        <label class="chave-sabor" title="Mostrar ou esconder este sabor no site">
            <input type="checkbox" class="ls-ligado" ${ligado ? "checked" : ""}>
            <span class="trilha"></span><span class="chave-texto">${ligado ? "No site" : "Fora"}</span>
        </label>
        <button type="button" class="btn-remover-linha" data-remover-linha aria-label="Remover"><i class="fa-solid fa-xmark"></i></button>
    </div>`;
// Adicionais (marcar até N): { titulo, max, opcoes: [{ nome, preco }] }
const linhaAdicionalHtml = (a = {}) => `
    <div class="linha-editavel linha-adicional">
        <input type="text" class="la-nome" placeholder="Ex.: Morango" value="${escaparHtml(a.nome || "")}" aria-label="Adicional">
        <input type="text" class="la-preco" placeholder="incluso" inputmode="decimal" value="${Number(a.preco) > 0 ? String(a.preco).replace(".", ",") : ""}" aria-label="Preço do adicional">
        <button type="button" class="btn-remover-linha" data-remover-linha aria-label="Remover"><i class="fa-solid fa-xmark"></i></button>
    </div>`;
function renderLinhasAdicional(ad) {
    $("jp-adicionais-linhas").innerHTML = ((ad?.opcoes || []).length ? ad.opcoes : [{}]).map(linhaAdicionalHtml).join("");
    $("jp-adic-titulo").value = ad?.titulo || "";
    $("jp-adic-max").value = ad?.max || "";
}
function lerAdicionais() {
    const opcoes = $$("#jp-adicionais-linhas .linha-adicional").map((l) => ({
        nome: l.querySelector(".la-nome").value.trim(),
        preco: Number(l.querySelector(".la-preco").value.replace(/[^\d,.]/g, "").replace(",", ".")) || 0,
    })).filter((x) => x.nome);
    if (!opcoes.length) return null;
    const max = Math.max(1, Math.floor(Number($("jp-adic-max").value)) || 2);
    return { titulo: $("jp-adic-titulo").value.trim() || `Escolha até ${max} adicionais`, max, opcoes };
}
function renderLinhasTamanho(lista) {
    $("jp-tamanhos-linhas").innerHTML = (lista.length ? lista : [{}, {}]).map(linhaTamanhoHtml).join("");
}
function renderLinhasSabor(lista, desligadas = [], estoques = null) {
    $("jp-sabores-linhas").innerHTML = (lista.length ? lista : [""])
        .map((s) => linhaSaborHtml(s, !desligadas.includes(s), estoques && s ? estoques[s] : "")).join("");
    atualizarEstoquePorSabor();
}
const lerSabores = () => $$("#jp-sabores-linhas .linha-sabor")
    .map((l) => ({ nome: l.querySelector(".ls-nome").value.trim(), ligado: l.querySelector(".ls-ligado").checked, qtd: l.querySelector(".ls-qtd").value.trim() }))
    .filter((x) => x.nome);
// Se alguma quantidade de sabor foi preenchida, o "Quantos tem agora?" vira a soma (só leitura)
function atualizarEstoquePorSabor() {
    const sabores = lerSabores();
    const porSabor = sabores.some((x) => x.qtd !== "");
    const campo = $("jp-estoque");
    if (porSabor) {
        if (!campo.disabled) campo.dataset.antes = campo.value;
        campo.value = sabores.reduce((t, x) => t + (Math.max(0, Math.floor(Number(x.qtd))) || 0), 0);
        campo.disabled = true;
    } else if (campo.disabled) {
        campo.disabled = false;
        campo.value = campo.dataset.antes ?? "";
    }
    $("jp-estoque-dica").hidden = !porSabor;
}

// Liga/desliga um sabor: muda na hora e, se o produto já existe, já salva só essa parte
async function trocarSabor(chk) {
    const linha = chk.closest(".linha-sabor");
    linha.classList.toggle("desligado", !chk.checked);
    linha.querySelector(".chave-texto").textContent = chk.checked ? "No site" : "Fora";
    const nome = linha.querySelector(".ls-nome").value.trim();
    if (!produtoEditando || !nome || !(produtoEditando.opcaoInclusa?.opcoes || []).includes(nome)) return;
    const desligadas = lerSabores().filter((x) => !x.ligado).map((x) => x.nome)
        .filter((n) => produtoEditando.opcaoInclusa.opcoes.includes(n));
    const opcaoInclusa = { ...produtoEditando.opcaoInclusa, desligadas };
    try {
        await Dados.salvar("produtos", produtoEditando.id, { opcaoInclusa });
        produtoEditando.opcaoInclusa = opcaoInclusa;
        const p = produtos.find((x) => x.id === produtoEditando.id); if (p) p.opcaoInclusa = opcaoInclusa;
        const ligados = opcoesLigadas(produtoEditando).length;
        avisar(chk.checked ? `${nome} voltou para o site.` : ligados ? `${nome} saiu do site por hoje.` : `${nome} saiu do site. Nenhum sabor ligado: o produto aparece como "Acabou por hoje".`);
    } catch (e) { console.error(e); avisar("Não consegui salvar. Verifique a internet.", false); }
}

// ─── SEM GLÚTEN / SEM LACTOSE ────────────────────────────────────────────────
// Ficam na lista "tags" do produto: aparecem como selo no site e na categoria
// "Sem glúten e sem lactose" do catálogo.
const TAG_GLUTEN = "Sem glúten", TAG_LACTOSE = "Sem lactose";
const temTag = (p, t) => (p?.tags || []).some((x) => semAcento(x) === semAcento(t));
const montarTags = (p, gluten, lactose) => {
    const outras = (p?.tags || []).filter((x) => !temTag({ tags: [x] }, TAG_GLUTEN) && !temTag({ tags: [x] }, TAG_LACTOSE));
    return [...(gluten ? [TAG_GLUTEN] : []), ...(lactose ? [TAG_LACTOSE] : []), ...outras];
};

// ─── ESTOQUE / PRODUTOS ──────────────────────────────────────────────────────
// Busca sem se preocupar com acento nem maiúscula: "pao" acha "Pão"
const semAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Guia de busca: mostra até 8 sugestões enquanto digita (começo do nome primeiro)
function sugestoesEstoque() {
    const caixa = $("estoque-sugestoes");
    const termo = semAcento($("estoque-busca").value.trim());
    if (!termo) { caixa.hidden = true; caixa.innerHTML = ""; return; }
    const pontua = (p) => {
        const n = semAcento(p.nome);
        if (n.startsWith(termo)) return 0;
        if (n.split(/[\s(),-]+/).some((w) => w.startsWith(termo))) return 1;
        return n.includes(termo) ? 2 : 9;
    };
    const achados = produtos.map((p) => ({ p, s: pontua(p) })).filter((x) => x.s < 9)
        .sort((a, b) => a.s - b.s || a.p.nome.localeCompare(b.p.nome, "pt-BR")).slice(0, 8);
    if (!achados.length) {
        caixa.innerHTML = `<p class="sugestao-vazia">Nenhum produto com "${escaparHtml($("estoque-busca").value.trim())}"</p>`;
        caixa.hidden = false; return;
    }
    const nomeCat = (id) => (categorias.find((c) => c.id === id) || {}).nome || "";
    // Igual à lista: quem está fora do site ou sem estoque aparece apagado, com o motivo
    const situacao = (p) => p.ativo === false ? { fora: true, txt: "Fora do site" }
        : controlaEstoque(p) && Number(p.estoque) <= 0 ? { fora: true, txt: "Sem estoque" }
        : controlaEstoque(p) ? { fora: false, txt: `Tem ${p.estoque}` } : { fora: false, txt: "No site" };
    caixa.innerHTML = achados.map(({ p }) => { const st = situacao(p); return `
        <button type="button" class="sugestao${st.fora ? " fora" : ""}" role="option" data-sugestao="${p.id}">
            <img ${Fotos.attr(p)} alt="" loading="lazy">
            <span><strong>${escaparHtml(p.nome)}</strong><small>${escaparHtml(nomeCat(p.categoria))} · <em class="sugestao-situacao${st.fora ? " fora" : ""}">${st.txt}</em></small></span>
            <b>${formatarMoeda(precoBase(p))}</b>
        </button>`; }).join("");
    caixa.hidden = false;
}
function escolherSugestao(id) {
    const p = produtos.find((x) => x.id === Number(id));
    if (!p) return;
    $("estoque-busca").value = p.nome;
    $("estoque-categoria").value = "";
    $("estoque-sugestoes").hidden = true;
    renderEstoque();
}
function renderEstoque() {
    $$("#filtro-estoque button").forEach((b) => b.classList.toggle("ativo", b.dataset.filtro === filtroEstoque));
    const termo = semAcento($("estoque-busca").value.trim());
    const catFiltro = $("estoque-categoria").value;
    $("estoque-limpar").hidden = !termo;
    // Preenche o filtro de categorias (mantém a escolha atual)
    const opcoesCat = `<option value="">Todas as categorias</option>` + categorias.map((c) => `<option value="${escaparHtml(c.id)}">${escaparHtml(c.nome)}</option>`).join("");
    if ($("estoque-categoria").dataset.montado !== String(categorias.length)) {
        $("estoque-categoria").innerHTML = opcoesCat;
        $("estoque-categoria").value = catFiltro;
        $("estoque-categoria").dataset.montado = String(categorias.length);
    }
    let lista = produtos.filter((p) => !termo || semAcento(p.nome).includes(termo));
    if (catFiltro) lista = lista.filter((p) => p.categoria === catFiltro);
    if (filtroEstoque === "baixo") lista = lista.filter((p) => controlaEstoque(p) && Number(p.estoque) <= Number(p.estoqueMinimo ?? 3));
    if (filtroEstoque === "fora") lista = lista.filter((p) => p.ativo === false);

    const grupos = categorias.map((c) => ({ c, itens: lista.filter((p) => p.categoria === c.id).sort((x, y) => ordemProduto(x) - ordemProduto(y)) })).filter((g) => g.itens.length);
    const semCat = lista.filter((p) => !categorias.some((c) => c.id === p.categoria));
    if (semCat.length) grupos.push({ c: { nome: "Sem categoria" }, itens: semCat });
    $("estoque-contagem").textContent = lista.length === 1 ? "1 produto" : `${lista.length} produtos`;
    $("estoque-vazio").hidden = MODO_DEMO || produtos.length > 0;

    $("lista-estoque").innerHTML = grupos.length ? grupos.map((g) => `
        <p class="dia-cabecalho"><span>${escaparHtml(g.c.nome)}</span><span>${g.itens.length}</span></p>
        ${g.itens.map((p0) => {
        const p = comPendente(p0);
        const alterado = pendentes.has(p0.id);
        const est = controlaEstoque(p);
        const pilulas = [
            p.ativo === false ? `<span class="pilula fora">Fora do site</span>` : "",
            est && Number(p.estoque) === 0 ? `<span class="pilula acabou">Acabou</span>` : est && Number(p.estoque) <= Number(p.estoqueMinimo ?? 3) ? `<span class="pilula pouco">Acabando</span>` : "",
            p.disponibilidade === "encomenda" ? `<span class="pilula encomenda">Encomenda</span>` : "",
        ].join("");
        return `
            <div class="produto-linha${p.ativo === false ? " fora" : ""}${alterado ? " alterado" : ""}">
                <img ${Fotos.attr(p)} alt="" loading="lazy">
                <div>
                    <div class="nome">${escaparHtml(p.nome)}</div>
                    <div class="detalhes">${Array.isArray(p.tamanhos) && p.tamanhos.length
                        ? `<span class="preco">${formatarMoeda(precoBase(p))}</span>`
                        : `<label class="preco-editar"><span>R$</span><input type="text" inputmode="decimal" data-preco="${p.id}" value="${(Number(p.preco) || 0).toFixed(2).replace(".", ",")}" aria-label="Preço de ${escaparHtml(p.nome)}"></label>`}${pilulas}</div>
                    ${alterado ? `<div class="aviso-alterado"><i class="fa-solid fa-pen"></i> Alterado — falta salvar</div>` : ""}
                </div>
                <div class="estoque-controle">
                    ${temEstoquePorSabor(p) ? `<div class="total-sabores"><small>Total</small><b>${p.estoque}</b></div>` : est ? `<div class="contador">
                        <button data-estoque="${p.id}" data-delta="-1" aria-label="Tirar um">−</button>
                        <input type="number" class="qtd-input" inputmode="numeric" min="0" data-qtd="${p.id}" value="${p.estoque}" aria-label="Quantidade de ${escaparHtml(p.nome)}">
                        <button data-estoque="${p.id}" data-delta="1" class="mais" aria-label="Pôr mais um">+</button>
                    </div>` : `<small style="color:var(--suave);text-align:center">Não controla <br>quantidade</small>`}
                </div>
                <div class="produto-acoes">
                    <label class="interruptor"><input type="checkbox" data-ativo="${p.id}" ${p.ativo !== false ? "checked" : ""}><span class="trilha"></span><span>No site</span></label>
                    <div class="restricoes">
                        <label class="caixinha"><input type="checkbox" data-restricao="gluten" data-produto="${p.id}" ${temTag(p, TAG_GLUTEN) ? "checked" : ""}><span>Sem glúten</span></label>
                        <label class="caixinha"><input type="checkbox" data-restricao="lactose" data-produto="${p.id}" ${temTag(p, TAG_LACTOSE) ? "checked" : ""}><span>Sem lactose</span></label>
                    </div>
                    <div class="botoes-produto">
                        <button class="btn btn-claro btn-editar" data-duplicar="${p.id}" title="Criar um produto igual para só mudar o que precisa"><i class="fa-regular fa-copy"></i> Duplicar</button>
                        <button class="btn btn-claro btn-editar" data-editar="${p.id}"><i class="fa-solid fa-pen"></i> Editar</button>
                    </div>
                </div>
                ${temEstoquePorSabor(p) ? `<div class="sabores-estoque">${(p.opcaoInclusa.opcoes || []).map((o) => {
            const q = estoqueDoSabor(p, o);
            const fora = (p.opcaoInclusa.desligadas || []).includes(o);
            return `<div class="sabor-estoque${q === 0 ? " zerado" : ""}${fora ? " fora" : ""}">
                        <span>${escaparHtml(o)}${fora ? ` <small>(fora do site)</small>` : q === 0 ? ` <small class="acabou">acabou</small>` : ""}</span>
                        <div class="contador">
                            <button data-estoque="${p.id}" data-sabor="${escaparHtml(o)}" data-delta="-1" aria-label="Tirar um de ${escaparHtml(o)}">−</button>
                            <input type="number" class="qtd-input" inputmode="numeric" min="0" data-qtd="${p.id}" data-sabor="${escaparHtml(o)}" value="${q}" aria-label="Quantidade de ${escaparHtml(o)}">
                            <button data-estoque="${p.id}" data-sabor="${escaparHtml(o)}" data-delta="1" class="mais" aria-label="Pôr mais um de ${escaparHtml(o)}">+</button>
                        </div>
                    </div>`;
        }).join("")}</div>` : ""}
            </div>`;
    }).join("")}`).join("") : `<div class="bloco"><p class="vazio">Nenhum produto aqui.</p></div>`;
}

// ─── Alterações do Estoque com botão "Salvar alterações" (igual ao iFood) ─────
// Na tela de Estoque, +/−, quantidade digitada e preço ficam pendentes até tocar em Salvar.
const pendentes = new Map(); // id → { estoque?, estoques?, preco? }
function comPendente(p) {
    const pend = pendentes.get(p.id);
    if (!pend) return p;
    const q = { ...p };
    if (pend.preco !== undefined) q.preco = pend.preco;
    if (pend.estoques) { q.opcaoInclusa = { ...p.opcaoInclusa, estoques: pend.estoques }; q.estoque = somaEstoqueSabores(q); }
    else if (pend.estoque !== undefined) q.estoque = pend.estoque;
    return q;
}
function marcarPendente(id, mudanca) {
    const p = produtos.find((x) => x.id === Number(id));
    if (!p) return;
    const pend = { ...(pendentes.get(p.id) || {}), ...mudanca };
    // Se voltou ao que estava salvo, não é mais alteração
    const igual = (pend.preco === undefined || Number(pend.preco) === Number(p.preco))
        && (pend.estoque === undefined || Number(pend.estoque) === Number(p.estoque))
        && (!pend.estoques || JSON.stringify(pend.estoques) === JSON.stringify(p.opcaoInclusa?.estoques || {}));
    if (igual) pendentes.delete(p.id); else pendentes.set(p.id, pend);
    atualizarBarraSalvar();
}
function mudarEstoquePendente(id, novo, sabor = null) {
    const p = produtos.find((x) => x.id === Number(id));
    if (!p) return;
    const atual = comPendente(p);
    const valor = Math.max(0, Math.round(Number(novo) || 0));
    if (sabor && temEstoquePorSabor(p)) marcarPendente(p.id, { estoques: { ...atual.opcaoInclusa.estoques, [sabor]: valor } });
    else if (controlaEstoque(p)) marcarPendente(p.id, { estoque: valor });
}
function atualizarBarraSalvar() {
    const n = pendentes.size;
    $("barra-salvar").hidden = !n;
    $("barra-salvar-texto").textContent = n === 1 ? "1 produto alterado" : `${n} produtos alterados`;
}
async function salvarPendentes() {
    if (!pendentes.size) return true;
    const btn = $("salvar-estoque");
    btn.disabled = true;
    let ok = 0, erro = 0;
    for (const [id, pend] of [...pendentes]) {
        const p = produtos.find((x) => x.id === id);
        if (!p) { pendentes.delete(id); continue; }
        const novo = comPendente(p);
        const dados = {};
        if (pend.preco !== undefined) dados.preco = novo.preco;
        if (pend.estoques) { dados.opcaoInclusa = novo.opcaoInclusa; dados.estoque = novo.estoque; }
        else if (pend.estoque !== undefined) dados.estoque = novo.estoque;
        try { await Dados.salvar("produtos", id, dados); Object.assign(p, dados); pendentes.delete(id); ok++; }
        catch (e) { console.error("Salvar produto:", e); erro++; }
    }
    btn.disabled = false;
    atualizarBarraSalvar();
    if (erro) avisar(`Salvei ${ok}, mas ${erro} não foram. Confira a internet e toque em Salvar de novo.`, false);
    else avisar(`${ok === 1 ? "Alteração salva" : ok + " alterações salvas"}! Já está no site.`);
    atualizarTela();
    return !erro;
}
function desfazerPendentes() {
    pendentes.clear();
    atualizarBarraSalvar();
    avisar("Alterações desfeitas.");
    atualizarTela();
}

let produtoEditando = null, fotoNova = null, fotoArquivo = null;
let produtoBase = null; // produto de onde veio a cópia (botão Duplicar)

function abrirProduto(id) {
    produtoEditando = id ? produtos.find((x) => x.id === Number(id)) : null;
    const p = produtoEditando || { ativo: true, estoqueMinimo: 3, categoria: categorias[0]?.id };
    fotoNova = null; fotoArquivo = null; produtoBase = null;
    $("jp-foto").value = "";
    $(p.fotoRecortada ? "jp-foto-recortada" : "jp-foto-inteira").checked = true;
    $("jp-previa-moldura").classList.toggle("recortada", !!p.fotoRecortada);
    $("jp-titulo").textContent = produtoEditando ? "Editar produto" : "Novo produto";
    mostrarPrevia(p.fotoV ? FOTO_CARREGANDO : Fotos.padrao(p));
    if (p.fotoV) Fotos.grande(p).then((src) => { if (!fotoNova && (produtoEditando || p) === p) mostrarPrevia(src); });
    $("jp-nome").value = p.nome || "";
    $("jp-preco").value = p.preco ?? "";
    $("jp-categoria").innerHTML = categorias.map((c) => `<option value="${c.id}">${escaparHtml(c.nome)}</option>`).join("");
    $("jp-categoria").value = p.categoria || "";
    $("jp-descricao").value = p.descricao || "";
    $("jp-peso").value = p.peso ? String(p.peso).replace(".", ",") : "";
    $("jp-peso-unidade").value = UNIDADES_PESO.includes(p.pesoUnidade) ? p.pesoUnidade : "g";
    $("jp-estoque").value = controlaEstoque(p) ? p.estoque : "";
    $("jp-minimo").value = p.estoqueMinimo ?? 3;
    renderLinhasTamanho(p.tamanhos || []);
    document.querySelector("#jn-produto .mais-opcoes").open = !!(p.tamanhos?.length || p.opcaoInclusa?.opcoes?.length);
    $("jp-estoque").disabled = false;
    renderLinhasSabor(p.opcaoInclusa?.opcoes || [], p.opcaoInclusa?.desligadas || [], temEstoquePorSabor(p) ? p.opcaoInclusa.estoques : null);
    $("jp-sabores-titulo").value = p.opcaoInclusa?.label && p.opcaoInclusa.label !== "Escolha o sabor" ? p.opcaoInclusa.label : "";
    $("jp-tamanhos-titulo").value = p.tamanhosLabel || "";
    renderLinhasAdicional(p.adicionais);
    if (p.adicionais?.opcoes?.length) document.querySelector("#jn-produto .mais-opcoes").open = true;
    $("jp-encomenda").checked = p.disponibilidade === "encomenda";
    $("jp-prazo").value = p.prazoDias || "";
    $("jp-prazo-campo").hidden = !$("jp-encomenda").checked;
    $("jp-destaque").checked = !!p.destaque;
    $("jp-sem-gluten").checked = temTag(p, TAG_GLUTEN);
    $("jp-sem-lactose").checked = temTag(p, TAG_LACTOSE);
    $("jp-ativo").checked = p.ativo !== false;
    $("jp-excluir").hidden = !produtoEditando;
    $("jp-duplicar").hidden = !produtoEditando;
    abrirJanela("jn-produto");
}

// Duplicar: a janela continua com tudo preenchido (foto, preço, sabores, tamanhos...),
// mas passa a ser um produto NOVO. A Dani muda só o que precisa e toca em Salvar;
// o produto original fica como estava.
function duplicarProduto() {
    if (!produtoEditando) return;
    produtoBase = produtoEditando;
    produtoEditando = null;
    const nome = $("jp-nome").value.trim();
    $("jp-nome").value = nome.endsWith("(cópia)") ? nome : `${nome} (cópia)`;
    $("jp-titulo").textContent = "Novo produto (cópia)";
    $("jp-excluir").hidden = true;
    $("jp-duplicar").hidden = true;
    $("jp-nome").focus();
    $("jp-nome").select();
    avisar("Cópia pronta! Mude o que precisar e toque em Salvar.");
}

function mostrarPrevia(src) { $("jp-foto-previa").src = src; $("jp-foto-previa-fundo").src = src; }

// Guarda a foto INTEIRA (sem cortar), só diminuindo o tamanho para o site carregar rápido.
// Se ela aparece inteira ou recortada é escolhido no produto e decidido na hora de mostrar,
// então dá para trocar depois sem precisar enviar a foto de novo.
function reduzirFoto(arquivo) {
    return new Promise((resolve, reject) => {
        const leitor = new FileReader();
        leitor.onload = () => {
            const img = new Image();
            img.onload = () => {
                const cv = document.createElement("canvas");
                const ctx = cv.getContext("2d");
                const escala = Math.min(1, 1000 / Math.max(img.width, img.height));
                cv.width = Math.round(img.width * escala);
                cv.height = Math.round(img.height * escala);
                ctx.imageSmoothingQuality = "high";
                ctx.drawImage(img, 0, 0, cv.width, cv.height);
                resolve(cv.toDataURL("image/jpeg", 0.85));
            };
            img.onerror = reject;
            img.src = leitor.result;
        };
        leitor.onerror = reject;
        leitor.readAsDataURL(arquivo);
    });
}

async function salvarProduto() {
    const nome = $("jp-nome").value.trim();
    const preco = Number(String($("jp-preco").value).replace(",", "."));
    if (!nome) { avisar("Coloque o nome do produto.", false); $("jp-nome").focus(); return; }
    if (!(preco >= 0) || $("jp-preco").value === "") { avisar("Coloque o preço.", false); $("jp-preco").focus(); return; }
    const listaSabores = lerSabores();
    const sabores = listaSabores.map((x) => x.nome);
    const desligadas = listaSabores.filter((x) => !x.ligado).map((x) => x.nome);
    // Quantidade por sabor: se preencheu em algum, os vazios contam como 0
    const porSabor = listaSabores.some((x) => x.qtd !== "");
    const estoques = porSabor ? Object.fromEntries(listaSabores.map((x) => [x.nome, Math.max(0, Math.floor(Number(x.qtd))) || 0])) : null;
    const tamanhos = [];
    for (const linha of $$("#jp-tamanhos-linhas .linha-editavel")) {
        const nomeT = linha.querySelector(".lt-nome").value.trim();
        const precoTxt = linha.querySelector(".lt-preco").value.trim();
        if (!nomeT && !precoTxt) continue;
        if (!nomeT) { avisar("Falta o nome de um tamanho.", false); linha.querySelector(".lt-nome").focus(); return; }
        if (!precoTxt) { avisar(`Falta o preço de "${nomeT}".`, false); linha.querySelector(".lt-preco").focus(); return; }
        const pesoT = numeroPeso(linha.querySelector(".lt-peso").value.replace(/[^\d,.]/g, ""));
        tamanhos.push({ nome: nomeT, preco: Number(precoTxt.replace(/[^\d,.]/g, "").replace(",", ".")) || 0, ...(pesoT ? { peso: pesoT } : {}) });
    }
    const id = produtoEditando ? produtoEditando.id : Math.max(0, ...produtos.map((x) => x.id)) + 1;
    const dados = {
        id, nome, preco, categoria: $("jp-categoria").value, descricao: $("jp-descricao").value.trim(),
        peso: numeroPeso($("jp-peso").value.replace(/[^\d,.]/g, "")) || null, pesoUnidade: $("jp-peso-unidade").value,
        estoque: porSabor ? Object.values(estoques).reduce((t, v) => t + v, 0)
            : $("jp-estoque").value === "" ? null : Math.max(0, Number($("jp-estoque").value)),
        estoqueMinimo: Number($("jp-minimo").value) || 0,
        opcaoInclusa: sabores.length ? { label: $("jp-sabores-titulo").value.trim() || "Escolha o sabor", opcoes: sabores, desligadas, estoques } : null,
        tamanhosLabel: $("jp-tamanhos-titulo").value.trim() || null,
        tamanhos: tamanhos.length > 1 ? tamanhos : null,
        adicionais: lerAdicionais(),
        disponibilidade: $("jp-encomenda").checked ? "encomenda" : "pronta",
        prazoDias: $("jp-encomenda").checked ? Number($("jp-prazo").value) || null : null,
        destaque: $("jp-destaque").checked, ativo: $("jp-ativo").checked,
        // Foto: fica separada do produto (original + miniatura), o produto guarda só a versão
        ...(fotoNova ? {} : (produtoEditando || produtoBase)?.fotoV
            ? { imagem: "", fotoV: (produtoEditando || produtoBase).fotoV }
            : { imagem: produtoEditando?.imagem || produtoBase?.imagem || "assets/logo-usina.png" }),
        fotoRecortada: $("jp-foto-recortada").checked,
        tags: montarTags(produtoEditando || produtoBase, $("jp-sem-gluten").checked, $("jp-sem-lactose").checked),
    };
    if (dados.tamanhos) dados.preco = dados.tamanhos[0].preco;
    $("jp-salvar").disabled = true;
    try {
        if (fotoNova) Object.assign(dados, await Fotos.gravar(id, fotoNova));
        else if (!produtoEditando && produtoBase?.fotoV) {
            // Cópia de produto: copia as fotos para o produto novo
            const [g, m] = await Promise.all([Dados.obter("configuracoes", `foto-${produtoBase.id}`), Dados.obter("configuracoes", `mini-${produtoBase.id}`)]);
            if (g?.img) await Dados.salvar("configuracoes", `foto-${id}`, { img: g.img });
            if (m?.img) await Dados.salvar("configuracoes", `mini-${id}`, { img: m.img });
        }
        await Dados.salvar("produtos", id, dados);
    } catch (e) {
        console.error("Salvar produto:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
        return;
    } finally { $("jp-salvar").disabled = false; }
    const idx = produtos.findIndex((x) => x.id === id);
    if (idx >= 0) produtos[idx] = { ...produtos[idx], ...dados }; else produtos.push(dados);
    fecharJanela();
    avisar(produtoEditando ? "Produto salvo!" : produtoBase ? "Cópia criada!" : "Produto criado!");
    produtoBase = null;
    atualizarTela();
}

async function excluirProduto() {
    if (!produtoEditando) return;
    const ok = await confirmar("Apagar produto?", `"${produtoEditando.nome}" some do site e do painel. Se for só por uns dias, prefira desligar "No site".`, "Sim, apagar");
    if (!ok) { abrirJanela("jn-produto"); return; }
    await Dados.excluir("produtos", produtoEditando.id);
    produtos = produtos.filter((x) => x.id !== produtoEditando.id);
    avisar("Produto apagado.");
    atualizarTela();
}

// ─── CAIXA ───────────────────────────────────────────────────────────────────
function renderCaixa() {
    $("caixa-mes-nome").textContent = nomeMes(mesCaixa);
    $$("#filtro-caixa button").forEach((b) => b.classList.toggle("ativo", b.dataset.filtro === filtroCaixa));
    const doMes = movs.filter((m) => noMes(m.data, mesCaixa));
    const ent = doMes.filter((m) => m.tipo === "entrada").reduce((a, m) => a + m.valor, 0);
    const sai = doMes.filter((m) => m.tipo === "saida").reduce((a, m) => a + m.valor, 0);
    $("caixa-entradas").textContent = formatarMoeda(ent);
    $("caixa-saidas").textContent = formatarMoeda(sai);
    $("caixa-saldo").textContent = formatarMoeda(ent - sai);
    $("caixa-saldo").classList.toggle("negativo", ent - sai < 0);

    const lista = doMes.filter((m) => filtroCaixa === "todos" || m.tipo === filtroCaixa);
    const porDia = {};
    lista.forEach((m) => { (porDia[diaLocal(m.data)] = porDia[diaLocal(m.data)] || []).push(m); });
    const dias = Object.keys(porDia).sort().reverse();
    $("lista-caixa").innerHTML = dias.length ? dias.map((d) => {
        const itens = porDia[d];
        const saldoDia = itens.reduce((a, m) => a + (m.tipo === "entrada" ? m.valor : -m.valor), 0);
        return `
            <p class="dia-cabecalho"><span>${d === hojeStr() ? "Hoje" : diaExtenso(itens[0].data)}</span><span>${filtroCaixa === "todos" ? "Sobrou " : ""}${formatarMoeda(Math.abs(saldoDia))}</span></p>
            <div class="bloco" style="padding:.3rem 1rem">${itens.map((m) => htmlMov(m, true)).join("")}</div>`;
    }).join("") : `<div class="bloco"><p class="vazio">Nada anotado neste mês.</p></div>`;
}

let tipoMov = "saida", categoriaMov = null;
function abrirMovimento(tipo) {
    tipoMov = tipo; categoriaMov = null;
    $("jm-titulo").textContent = tipo === "saida" ? "Anotar gasto" : "Anotar entrada";
    $("jm-valor").value = ""; $("jm-descricao").value = "";
    $("jm-data").value = hojeStr();
    $("jm-salvar").className = "btn btn-grande " + (tipo === "saida" ? "btn-vermelho" : "btn-verde");
    const cats = tipo === "saida" ? CATEGORIAS_SAIDA : CATEGORIAS_ENTRADA;
    $("jm-categorias").innerHTML = cats.map((c) => `<button type="button" data-cat="${c.nome}"><i class="fa-solid ${c.icone}"></i>${c.nome}</button>`).join("");
    abrirJanela("jn-movimento");
    setTimeout(() => $("jm-valor").focus(), 250);
}
async function salvarMovimento() {
    const valor = Number(String($("jm-valor").value).replace(",", "."));
    if (!(valor > 0)) { avisar("Digite o valor.", false); $("jm-valor").focus(); return; }
    if (!categoriaMov) { avisar("Toque em uma das opções (com o quê?).", false); return; }
    const [a, m, d] = $("jm-data").value.split("-").map(Number);
    const agora = new Date();
    const data = $("jm-data").value === hojeStr() ? agora : new Date(a, m - 1, d, 12, 0);
    await registrarMovimento({ tipo: tipoMov, categoria: categoriaMov, descricao: $("jm-descricao").value.trim(), pagamento: $("jm-pagamento").value, valor, data: data.toISOString() });
    fecharJanela();
    avisar(tipoMov === "saida" ? `Gasto de ${formatarMoeda(valor)} anotado.` : `Entrada de ${formatarMoeda(valor)} anotada.`);
    atualizarTela();
}
async function apagarMovimento(docId) {
    const m = movs.find((x) => x.docId === docId);
    if (!m) return;
    const ok = await confirmar("Apagar este movimento?", `${m.categoria}: ${formatarMoeda(m.valor)}. Use só se foi anotado errado.`, "Sim, apagar");
    if (!ok) return;
    await Dados.excluir("movimentacoes", docId);
    movs = movs.filter((x) => x.docId !== docId);
    avisar("Movimento apagado.");
    atualizarTela();
}

// ─── RELATÓRIO ───────────────────────────────────────────────────────────────
function dadosRelatorio(mes) {
    const doMes = movs.filter((m) => noMes(m.data, mes));
    const entradas = doMes.filter((m) => m.tipo === "entrada");
    const saidas = doMes.filter((m) => m.tipo === "saida");
    const ent = entradas.reduce((a, m) => a + m.valor, 0);
    const sai = saidas.reduce((a, m) => a + m.valor, 0);
    const top = {};
    entradas.forEach((m) => (m.itens || []).forEach((i) => {
        const chave = i.nome.split(" (")[0];
        top[chave] = top[chave] || { nome: chave, qtd: 0, valor: 0 };
        top[chave].qtd += i.quantidade; top[chave].valor += i.quantidade * i.preco;
    }));
    const gastos = {}; saidas.forEach((m) => { gastos[m.categoria] = (gastos[m.categoria] || 0) + m.valor; });
    const pags = {}; entradas.forEach((m) => { const k = m.pagamento || "Outro"; pags[k] = (pags[k] || 0) + m.valor; });
    const diasNoMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    const porDia = Array.from({ length: diasNoMes }, (_, i) => ({ dia: i + 1, e: 0, s: 0 }));
    doMes.forEach((m) => { const d = new Date(m.data).getDate() - 1; porDia[d][m.tipo === "entrada" ? "e" : "s"] += m.valor; });
    return {
        ent, sai, lucro: ent - sai, qtdVendas: entradas.length,
        top: Object.values(top).sort((a, b) => b.qtd - a.qtd).slice(0, 8),
        gastos: Object.entries(gastos).sort((a, b) => b[1] - a[1]),
        pags: Object.entries(pags).sort((a, b) => b[1] - a[1]),
        porDia,
    };
}

const barraH = (rotulo, valorTxt, pct, vermelha = false) => `
    <div class="barra-h${vermelha ? " vermelha" : ""}"><div class="topo-barra"><span>${escaparHtml(rotulo)}</span><b>${valorTxt}</b></div>
    <div class="fundo"><div class="cheio" style="width:${Math.max(2, pct)}%"></div></div></div>`;

function renderRelatorio() {
    $("rel-mes-nome").textContent = nomeMes(mesRel);
    const r = dadosRelatorio(mesRel);
    $("rel-entradas").textContent = formatarMoeda(r.ent);
    $("rel-saidas").textContent = formatarMoeda(r.sai);
    $("rel-lucro").textContent = formatarMoeda(r.lucro);
    $("rel-lucro").classList.toggle("negativo", r.lucro < 0);
    $("rel-frase").innerHTML = r.qtdVendas
        ? `<i class="fa-solid fa-lightbulb" style="color:var(--ouro)"></i> Foram <b>${r.qtdVendas} vendas</b>, em média <b>${formatarMoeda(r.ent / r.qtdVendas)}</b> cada. ${r.ent > 0 ? `De cada R$ 10 que entraram, sobraram <b>${formatarMoeda(Math.max(0, r.lucro) / r.ent * 10)}</b>.` : ""}`
        : "Ainda não há vendas neste mês.";

    const max = Math.max(1, ...r.porDia.map((d) => Math.max(d.e, d.s)));
    $("rel-grafico").innerHTML = r.porDia.map((d) => `
        <div class="dia" title="Dia ${d.dia}: entrou ${formatarMoeda(d.e)}, saiu ${formatarMoeda(d.s)}">
            <div class="barras"><div class="b e" style="height:${d.e / max * 100}%"></div><div class="b s" style="height:${d.s / max * 100}%"></div></div>
            ${d.dia % 5 === 1 ? `<span class="rot">${d.dia}</span>` : ""}
        </div>`).join("") ;
    $("rel-grafico").insertAdjacentHTML("afterend", $("rel-grafico").nextElementSibling?.classList.contains("grafico-espaco") ? "" : `<div class="grafico-espaco"></div>`);

    const maxTop = Math.max(1, ...r.top.map((t) => t.qtd));
    $("rel-top").innerHTML = r.top.length ? r.top.map((t) => barraH(t.nome, `${t.qtd} un.`, t.qtd / maxTop * 100)).join("") : `<p class="vazio">Sem vendas no mês.</p>`;
    const maxG = Math.max(1, ...r.gastos.map((g) => g[1]));
    $("rel-gastos").innerHTML = r.gastos.length ? r.gastos.map(([c, v]) => barraH(c, formatarMoeda(v), v / maxG * 100, true)).join("") : `<p class="vazio">Nenhum gasto anotado.</p>`;
    const maxP = Math.max(1, ...r.pags.map((g) => g[1]));
    $("rel-pagamentos").innerHTML = r.pags.length ? r.pags.map(([c, v]) => barraH(c, `${formatarMoeda(v)} (${Math.round(v / r.ent * 100)}%)`, v / maxP * 100)).join("") : `<p class="vazio">Sem vendas no mês.</p>`;
}

function resumoTexto() {
    const r = dadosRelatorio(mesRel);
    let t = `*${config.nomeLoja} — Resumo de ${nomeMes(mesRel)}*\n\n`;
    t += `💰 Vendeu: ${formatarMoeda(r.ent)} (${r.qtdVendas} vendas)\n🧾 Gastou: ${formatarMoeda(r.sai)}\n✨ Lucro: ${formatarMoeda(r.lucro)}\n\n`;
    if (r.top.length) t += `*Mais vendidos:*\n${r.top.slice(0, 5).map((x, i) => `${i + 1}. ${x.nome} — ${x.qtd} un.`).join("\n")}\n\n`;
    if (r.gastos.length) t += `*Gastos:*\n${r.gastos.map(([c, v]) => `• ${c}: ${formatarMoeda(v)}`).join("\n")}`;
    return t;
}

function imprimirRelatorio() {
    const r = dadosRelatorio(mesRel);
    const linhas = movs.filter((m) => noMes(m.data, mesRel)).slice().reverse();
    $("area-impressao").innerHTML = `
        <h1>${escaparHtml(config.nomeLoja)} — Relatório de ${nomeMes(mesRel)}</h1>
        <p>Vendeu: <b>${formatarMoeda(r.ent)}</b> · Gastou: <b>${formatarMoeda(r.sai)}</b> · Lucro: <b>${formatarMoeda(r.lucro)}</b> · ${r.qtdVendas} vendas</p>
        <h3 style="margin-top:14px">Mais vendidos</h3>
        <table><tr><th>Produto</th><th class="v">Qtd.</th><th class="v">Valor</th></tr>${r.top.map((t) => `<tr><td>${escaparHtml(t.nome)}</td><td class="v">${t.qtd}</td><td class="v">${formatarMoeda(t.valor)}</td></tr>`).join("")}</table>
        <h3>Gastos por tipo</h3>
        <table>${r.gastos.map(([c, v]) => `<tr><td>${escaparHtml(c)}</td><td class="v">${formatarMoeda(v)}</td></tr>`).join("")}</table>
        <h3>Todos os movimentos</h3>
        <table><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th class="v">Valor</th></tr>
        ${linhas.map((m) => `<tr><td>${new Date(m.data).toLocaleDateString("pt-BR")}</td><td>${escaparHtml(m.categoria)}</td><td>${escaparHtml(m.descricao || "")}</td><td class="v">${m.tipo === "entrada" ? "+" : "−"} ${formatarMoeda(m.valor)}</td></tr>`).join("")}</table>
        <p style="margin-top:10px;color:#666">Gerado em ${new Date().toLocaleString("pt-BR")} · Sistema TF Solutions</p>`;
    window.print();
}

// ─── AJUSTES ─────────────────────────────────────────────────────────────────
let fretesEdit = [];
function renderAjustes() {
    $("aj-aberta").checked = config.lojaAberta !== false;
    $("aj-nome").value = config.nomeLoja || "";
    $("aj-dona").value = config.nomeDona || "";
    $("aj-whats").value = config.whatsapp || "";
    $("aj-endereco").value = config.endereco || "";
    $("aj-aviso").value = config.aviso || "";
    $("aj-entrega").checked = config.entregaDisponivel !== false;
    $("aj-retirada").checked = config.retiradaDisponivel !== false;
    $("aj-minimo").value = config.pedidoMinimo ?? 0;
    $("aj-gratis").value = config.freteGratisAcima ?? 0;
    $("aj-hora-ini").value = config.retiradaHoraInicio || "09:00";
    $("aj-hora-fim").value = config.retiradaHoraFim || "18:00";
    const rt = regrasTele(config);
    $("aj-tele1-ini").value = rt.janelas[0]?.inicio || "";
    $("aj-tele1-fim").value = rt.janelas[0]?.fim || "";
    $("aj-tele2-ini").value = rt.janelas[1]?.inicio || "";
    $("aj-tele2-fim").value = rt.janelas[1]?.fim || "";
    $("aj-tele-chuva").value = rt.fimChuva;
    $("aj-tele-taxa").value = rt.valorTaxa;
    $("aj-tele-segunda").value = valorSegundaTele(config);
    $("aj-taxa-retorno").value = taxaRetorno();
    $("aj-tempo-preparo").value = config.tempoPreparo || "15 a 30 minutos";
    atualizarDicaMadrugada();
    atualizarChavesChuva();
    $("aj-tag").value = config.heroTag || "";
    renderSiteImgs();
    $("aj-titulo").value = config.heroTitulo || "";
    $("aj-subtitulo").value = config.heroSubtitulo || "";
    $("aj-sobre").value = config.sobreTexto || "";
    $("aj-ifood").value = config.ifood || "";
    // "Carregar cardápio inicial de novo" só aparece com a loja vazia: com produtos cadastrados,
    // ele substituiria preços, nomes e fotos que a Dani já mudou.
    $("aj-banco").hidden = MODO_DEMO || produtos.length > 0;
    $("aj-natal").checked = config.vitrineNatal !== false;
    $("aj-natal-titulo").value = config.natalTitulo || "";
    $("aj-natal-aviso").value = config.natalAviso || "";
    $("aj-pix").value = config.chavePix || "";
    $("aj-pix-nome").value = config.pixNome || "";
    $("aj-pix-banco").value = config.pixBanco || "";
    $("aj-pix-cidade").value = config.pixCidade || "Cachoeirinha";
    $("aj-avisos-site").innerHTML = AVISOS_CAMPOS.map(([k, titulo, dica, linhas]) => `
        <div class="campo msg-campo">
            <label for="av-${k}">${titulo}</label><small>${escaparHtml(dica)}</small>
            <textarea id="av-${k}" rows="${linhas}">${escaparHtml(((config.avisosSite || {})[k] || "").trim() || AVISOS_PADRAO[k])}</textarea>
            <button type="button" class="btn btn-claro btn-pequeno" data-aviso-padrao="${k}"><i class="fa-solid fa-rotate-left"></i> Voltar ao texto padrão</button>
        </div>`).join("");
    $("aj-mensagens").innerHTML = MSG_CAMPOS.map(([k, titulo, dica]) => `
        <div class="campo msg-campo">
            <label for="msg-${k}">${titulo}</label><small>${escaparHtml(dica)}</small>
            <textarea id="msg-${k}" rows="4">${escaparHtml(modeloMsg(k))}</textarea>
            <button type="button" class="btn btn-claro btn-pequeno" data-msg-padrao="${k}"><i class="fa-solid fa-rotate-left"></i> Voltar ao texto padrão</button>
        </div>`).join("");
    // Período só retirada
    const psr = { ...SEED_CONFIG.periodoSoRetirada, ...(config.periodoSoRetirada || {}) };
    $("aj-psr-ativo").checked = psr.ativo !== false;
    $("aj-psr-de").value = psr.inicio || "";
    $("aj-psr-ate").value = psr.fim || "";
    $("aj-psr-motivo").value = psr.motivo || "";
    $("aj-psr-avisar").value = psr.avisarAntes ?? 3;
    $("aj-psr-hini").value = psr.retiradaInicio || "";
    $("aj-psr-hfim").value = psr.retiradaFim || "";
    $("aj-psr-aviso").value = psr.aviso || "";
    previaPeriodo();
    $("aj-natal-de").value = config.natalDe || "2026-12-20";
    $("aj-natal-ate").value = config.natalAte || "2026-12-25";
    $("aj-sinal-natal").value = config.sinalNatal ?? 30;
    $("aj-natal-retirada").checked = config.natalSomenteRetirada !== false;
    $("aj-antecedencia").value = config.encomendaAntecedencia ?? 2;
    $("aj-sinal-encomenda").value = config.sinalEncomenda ?? 50;
    $("aj-tele-dias").innerHTML = NOMES_DIAS.map((n, i) => `<label><input type="checkbox" value="${i}" ${diasTele(config).includes(i) ? "checked" : ""}><span>${n}</span></label>`).join("");
    $("aj-dias").innerHTML = NOMES_DIAS.map((n, i) => `<label><input type="checkbox" value="${i}" ${(config.retiradaDias || []).includes(i) ? "checked" : ""}><span>${n}</span></label>`).join("");
    fretesEdit = (config.fretes || []).map((f) => ({ ...f }));
    renderFretes();
    renderCupons();
    $("aj-resetar").hidden = !MODO_DEMO;
}
function renderFretes() {
    $("aj-fretes").innerHTML = fretesEdit.map((f, i) => `
        <div class="frete-linha">
            <input type="text" value="${escaparHtml(f.bairro)}" data-frete="${i}" data-campo="bairro" placeholder="Bairro" aria-label="Bairro">
            <input type="number" value="${f.valor}" data-frete="${i}" data-campo="valor" min="0" step="0.5" inputmode="decimal" aria-label="Valor da entrega">
            <button class="btn-icone" data-remover-frete="${i}" aria-label="Remover bairro"><i class="fa-regular fa-trash-can"></i></button>
        </div>`).join("");
}
function renderCupons() {
    $("aj-cupons").innerHTML = cupons.length ? cupons.map((c) => `
        <div class="linha-lista">
            <span class="icone-mov entrada"><i class="fa-solid fa-ticket"></i></span>
            <div class="info"><strong>${escaparHtml(c.codigo)}</strong><small>${c.tipo === "fixo" ? formatarMoeda(c.valor) : c.valor + "%"} de desconto${c.valorMinimo ? ` · pedidos a partir de ${formatarMoeda(c.valorMinimo)}` : ""}${c.validade ? ` · até ${new Date(c.validade + "T12:00").toLocaleDateString("pt-BR")}` : ""}</small></div>
            <button class="btn btn-claro btn-editar" data-cupom="${c.docId}"><i class="fa-solid fa-pen"></i></button>
        </div>`).join("") : `<p class="vazio">Nenhum cupom criado.</p>`;
}
// ─── DIA DE CHUVA ────────────────────────────────────────────────────────────
// Liga só para HOJE (no dia seguinte volta ao normal sozinho). Salva na hora, sem precisar do botão Salvar.
function atualizarChavesChuva() {
    const chove = choveHoje(config);
    const rt = regrasTele(config);
    $$(".chave-chuva").forEach((c) => { c.checked = chove; });
    atualizarChavesTerceirizada();
    atualizarChavesPausa();
    atualizarChavesUltimas();
    atualizarChavesEncerrar();
    atualizarChavesTeleMomento();
    atualizarChavesDemanda();
    atualizarChavesLoja();
    atualizarChavesAlmoco();
    $$(".texto-chuva").forEach((t) => {
        t.textContent = chove
            ? `Ligado: hoje a tele-entrega vai até as ${horaTexto(rt.fimChuva)}. Amanhã desliga sozinho.`
            : `Ligue nos dias de chuva: a tele-entrega passa a ir só até as ${horaTexto(rt.fimChuva)}.`;
    });
}
// Mostra "fecha na madrugada" quando o fechamento é depois da meia-noite
function atualizarDicaMadrugada() {
    const ini = $("aj-hora-ini").value, fim = $("aj-hora-fim").value;
    const vira = ini && fim && minutosDe(fim) < minutosDe(ini);
    $("aj-dica-madrugada").hidden = !vira;
    if (vira) $("aj-dica-madrugada").textContent = `🌙 Fecha na madrugada: a cliente pode escolher buscar até as ${fim} do dia seguinte.`;
}

// ─── Fotos do topo e logo do site ───
const SITE_SLOTS = [["topo1", "Foto grande"], ["topo2", "Foto da direita"], ["topo3", "Foto de baixo"], ["logo", "Logo"]];
let siteSlotEscolhido = null;
function renderSiteImgs() {
    const cx = $("aj-site-imgs"); if (!cx) return;
    cx.innerHTML = SITE_SLOTS.map(([slot, nome]) => `
        <div class="site-img${slot === "logo" ? " logo" : ""}">
            <img alt="${nome}" data-site-prev="${slot}" src="${FOTO_CARREGANDO}">
            <strong>${nome}</strong>
            <button type="button" class="btn btn-claro btn-pequeno" data-site-trocar="${slot}"><i class="fa-solid fa-camera"></i> Trocar</button>
            ${config.siteImgs?.[slot] ? `<button type="button" class="btn-link" data-site-original="${slot}">Voltar ao original</button>` : ""}
        </div>`).join("");
    SITE_SLOTS.forEach(([slot]) => siteImg(config, slot).then((src) => { const i = cx.querySelector(`[data-site-prev="${slot}"]`); if (i) i.src = src; }));
    siteImg(config, "logo").then((src) => { if ($("topo-logo")) $("topo-logo").src = src; });
}
function reduzirSiteImg(dataUrl, slot) {
    // Topo: até 1000 px em JPG; logo: até 500 px em PNG (mantém o fundo transparente)
    return new Promise((ok, erro) => {
        const img = new Image();
        img.onload = () => {
            const max = slot === "logo" ? 500 : 1000;
            const e = Math.min(1, max / Math.max(img.width, img.height));
            const cv = document.createElement("canvas");
            cv.width = Math.round(img.width * e); cv.height = Math.round(img.height * e);
            const ctx = cv.getContext("2d"); ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, 0, 0, cv.width, cv.height);
            ok(slot === "logo" ? cv.toDataURL("image/png") : cv.toDataURL("image/jpeg", 0.82));
        };
        img.onerror = () => erro(new Error("foto"));
        img.src = dataUrl;
    });
}
async function salvarSiteImg(slot, v) {
    const siteImgs = { ...(config.siteImgs || {}) };
    siteImgs[slot] = v || ""; // "" = volta ao original (com merge, apagar a chave não apagaria no banco)
    await Dados.salvar("configuracoes", "geral", { siteImgs });
    config.siteImgs = siteImgs;
    renderSiteImgs();
}
function ligarSiteImgs() {
    $("aj-site-imgs").addEventListener("click", async (e) => {
        const t = e.target.closest("[data-site-trocar]");
        if (t) { siteSlotEscolhido = t.dataset.siteTrocar; $("aj-site-arquivo").value = ""; $("aj-site-arquivo").click(); return; }
        const o = e.target.closest("[data-site-original]");
        if (o) {
            if (!(await confirmar("Voltar para a foto original do site?"))) return;
            try { await salvarSiteImg(o.dataset.siteOriginal, ""); avisar("Pronto: voltou a foto original."); }
            catch (err) { avisar("Não consegui salvar. Confira a internet e tente de novo.", false); }
        }
    });
    $("aj-site-arquivo").addEventListener("change", () => {
        const f = $("aj-site-arquivo").files[0], slot = siteSlotEscolhido;
        if (!f || !slot) return;
        const r = new FileReader();
        r.onload = async () => {
            try {
                avisar("Enviando a foto…");
                const img = await reduzirSiteImg(r.result, slot);
                const v = await gravarSiteImg(slot, img);
                await salvarSiteImg(slot, v);
                avisar("Foto trocada! Já aparece no site.");
            } catch (err) {
                console.error("Foto do site:", err);
                avisar("Não consegui salvar a foto. Confira a internet e tente de novo.", false);
            }
        };
        r.readAsDataURL(f);
    });
}

// "Fechar a loja" (dias sem atendimento): o site mostra o cardápio com o aviso de loja fechada e não deixa pedir.
// Fica fechada até a Dani desligar (não volta sozinha). É a mesma chave de Ajustes > "Aceitando pedidos pelo site".
function atualizarChavesLoja() {
    const fechada = config.lojaAberta === false;
    $$(".chave-loja-fechada").forEach((c) => { c.checked = fechada; });
    if ($("aj-aberta")) $("aj-aberta").checked = !fechada;
    $$(".texto-loja-fechada").forEach((t) => {
        t.textContent = fechada
            ? "LOJA FECHADA: as clientes veem o cardápio com o aviso de loja fechada e não conseguem pedir. Desligue para abrir de novo."
            : "Loja aberta. Ligue nos dias em que não for atender (fica fechada até você desligar).";
    });
}
async function marcarLojaFechada(fechar) {
    try {
        await Dados.salvar("configuracoes", "geral", { lojaAberta: !fechar });
        config.lojaAberta = !fechar;
        avisar(fechar ? "Loja fechada: o site mostra o aviso e não aceita pedidos." : "Loja aberta! O site voltou a aceitar pedidos.");
    } catch (e) {
        console.error("Loja fechada:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    }
    atualizarChavesLoja();
}

// Pausa (botão) e intervalo de todo dia: o site mostra o cardápio, mas não aceita pedido.
function atualizarChavesPausa() {
    const pausado = config.pausado === true;
    const ini = config.intervaloInicio || "", fim = config.intervaloFim || "";
    const temIntervalo = ini && fim && minutosDe(fim) > minutosDe(ini);
    $$(".chave-pausa").forEach((c) => { c.checked = pausado; });
    $$(".texto-pausa").forEach((t) => {
        t.textContent = pausado
            ? "PAUSADO: as clientes veem o cardápio, mas não conseguem pedir. Desligue quando voltar."
            : situacaoPausa(config).soRetirada
                ? `No intervalo agora (até as ${horaTexto(fim)}): o site está aceitando só pedidos para retirada.`
            : situacaoPausa(config).pausado
                ? `No intervalo agora (até as ${horaTexto(fim)}): o site está fechado para pedidos.`
                : `Atendendo. Ligue quando for dar uma pausa${temIntervalo ? ` · Intervalo de todo dia: ${horaTexto(ini)} às ${horaTexto(fim)}` : ""}.`;
    });
    if ($("aj-intervalo-ini") && document.activeElement !== $("aj-intervalo-ini") && document.activeElement !== $("aj-intervalo-fim")) {
        $("aj-intervalo-ini").value = ini; $("aj-intervalo-fim").value = fim;
    }
    if ($("aj-dica-intervalo")) $("aj-dica-intervalo").textContent = temIntervalo
        ? `⏸️ Todo dia das ${horaTexto(ini)} às ${horaTexto(fim)} o site fica fechado para pedidos e volta sozinho.`
        : "Sem intervalo fixo. Use o botão de pausa quando precisar.";
}
async function marcarPausa(ligar) {
    try {
        await Dados.salvar("configuracoes", "geral", { pausado: !!ligar });
        config.pausado = !!ligar;
        avisar(ligar ? "Pedidos pausados. Lembre de desligar quando voltar." : "Pronto! O site voltou a aceitar pedidos.");
    } catch (e) {
        console.error("Pausa:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    }
    atualizarChavesPausa();
}
async function salvarIntervalo() {
    const ini = $("aj-intervalo-ini").value, fim = $("aj-intervalo-fim").value;
    if ((ini && !fim) || (!ini && fim)) return; // espera preencher os dois
    if (ini && fim && minutosDe(fim) <= minutosDe(ini)) { avisar("Intervalo: o fim precisa ser depois do começo.", false); return; }
    try {
        await Dados.salvar("configuracoes", "geral", { intervaloInicio: ini, intervaloFim: fim });
        config.intervaloInicio = ini; config.intervaloFim = fim;
        avisar(ini ? `Intervalo salvo: ${horaTexto(ini)} às ${horaTexto(fim)}.` : "Intervalo tirado.");
    } catch (e) {
        console.error("Intervalo:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    }
    atualizarChavesPausa();
}
function atualizarChavesUltimas() {
    const liga = mostrarUltimas(config);
    $$(".chave-ultimas").forEach((c) => { c.checked = liga; });
    $$(".texto-ultimas").forEach((t) => {
        t.textContent = liga ? "Ligado: aparece no site e no Post do dia quando sobra pouco." : "Desligado: não aparece no site nem no Post do dia.";
    });
}
async function marcarUltimas(ligar) {
    try {
        await Dados.salvar("configuracoes", "geral", { mostrarUltimas: !!ligar });
        config.mostrarUltimas = !!ligar;
        avisar(ligar ? "\"Últimas unidades\" vai aparecer." : "\"Últimas unidades\" escondido.");
    } catch (e) {
        console.error("Últimas unidades:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    }
    atualizarChavesUltimas();
    if (typeof renderPost === "function") try { renderPost(); } catch (e) { /* tela do post fechada */ }
}

// Botão "Alta demanda" (pânico): aviso no site + frase extra na mensagem de pedido aceito.
// Vale só no dia em que foi ligado.
function atualizarChavesDemanda() {
    const liga = altaDemandaHoje(config);
    $$(".chave-alta-demanda").forEach((c) => { c.checked = liga; });
    $$(".texto-alta-demanda").forEach((t) => {
        t.textContent = liga
            ? "Ligado: o site avisa as clientes e a mensagem de pedido aceito avisa que pode demorar. Amanhã desliga sozinho."
            : "Ligue quando estiver com muitos pedidos: o site avisa que as respostas podem demorar.";
    });
}
async function marcarAltaDemanda(ligar) {
    try {
        await Dados.salvar("configuracoes", "geral", { altaDemandaDia: ligar ? diaDeHoje() : "" });
        config.altaDemandaDia = ligar ? diaDeHoje() : "";
        avisar(ligar ? "Alta demanda ligada: o site já está avisando as clientes." : "Alta demanda desligada.");
    } catch (e) {
        console.error("Alta demanda:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    }
    atualizarChavesDemanda();
}

// Intervalo de almoço só para retirada (botão do dia): o site não fecha no intervalo,
// mas só aceita retirada (a partir do fim do intervalo). Amanhã volta a fechar sozinho.
function atualizarChavesAlmoco() {
    const liga = intervaloRetiradaHoje(config);
    const ini = config.intervaloInicio, fim = config.intervaloFim;
    const tem = ini && fim && minutosDe(fim) > minutosDe(ini);
    $$(".chave-almoco-retirada").forEach((c) => { c.checked = liga; c.disabled = !tem && !liga; });
    if ($("aj-almoco-desde") && document.activeElement !== $("aj-almoco-desde")) $("aj-almoco-desde").value = retiradaNoIntervaloDesde(config);
    $$(".texto-almoco-retirada").forEach((t) => {
        t.textContent = !tem ? "Precisa ter o intervalo de todo dia configurado em Ajustes."
            : liga ? `Ligado: hoje, das ${horaTexto(ini)} às ${horaTexto(fim)}, o site continua aberto só para retirada, para buscar a partir das ${horaTexto(retiradaNoIntervaloDesde(config))}. Amanhã desliga sozinho.`
            : `Desligado: das ${horaTexto(ini)} às ${horaTexto(fim)} o site fecha para pedidos. Ligue se hoje quiser receber pedidos de retirada no intervalo.`;
    });
}
async function marcarAlmocoRetirada(ligar) {
    try {
        await Dados.salvar("configuracoes", "geral", { intervaloRetiradaDia: ligar ? diaDeHoje() : "" });
        config.intervaloRetiradaDia = ligar ? diaDeHoje() : "";
        avisar(ligar ? "Hoje o site aceita pedidos no intervalo, só para retirada." : "Desligado: no intervalo o site fecha para pedidos.");
    } catch (e) {
        console.error("Intervalo só retirada:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    }
    atualizarChavesAlmoco();
    atualizarChavesPausa();
}

// "No momento não temos tele" + previsão: vale igual ao "Encerrar a tele-entrega" até o horário; depois a tele volta sozinha.
// Ligar um desliga o outro.
function atualizarChavesTeleMomento() {
    const liga = config.teleVoltaDia === diaDeHoje() && !!config.teleVoltaHora;
    const ativo = !!teleVoltaHoje(config);
    $$(".chave-tele-momento").forEach((c) => { c.checked = liga; });
    $$(".tele-volta-hora").forEach((i) => { if (document.activeElement !== i) i.value = liga ? config.teleVoltaHora : (i.value || ""); });
    $$(".texto-tele-momento").forEach((t) => {
        t.textContent = ativo
            ? `Ligado: o site avisa "no momento não temos tele, previsão de volta: ${horaTexto(config.teleVoltaHora)}" e oferece "Vou buscar"${config.ifood ? " e o iFood" : ""}. Às ${horaTexto(config.teleVoltaHora)} a tele-entrega volta sozinha.`
            : liga ? `A tele-entrega já voltou (previsão era ${horaTexto(config.teleVoltaHora)}).`
            : "Escolha a previsão de volta e ligue quando a tele parar por um tempo. No horário, volta sozinha.";
    });
}
function previsaoPadrao() {
    const d = new Date(Date.now() + 60 * 60000);
    return `${String(d.getHours()).padStart(2, "0")}:${d.getMinutes() < 30 ? "00" : "30"}`;
}
async function marcarTeleMomento(ligar, hora) {
    if (ligar) {
        hora = hora || [...$$(".tele-volta-hora")].map((i) => i.value).find(Boolean) || previsaoPadrao();
        const agora = new Date();
        if (minutosDe(hora) <= agora.getHours() * 60 + agora.getMinutes()) { avisar("Escolha uma previsão de volta depois de agora.", false); atualizarChavesTeleMomento(); return; }
    }
    const dados = ligar ? { teleVoltaDia: diaDeHoje(), teleVoltaHora: hora, teleEncerradaDia: "" } : { teleVoltaDia: "", teleVoltaHora: "" };
    try {
        await Dados.salvar("configuracoes", "geral", dados);
        Object.assign(config, dados);
        avisar(ligar ? `Sem tele no momento. Às ${horaTexto(hora)} a tele-entrega volta sozinha.` : "Tele liberada de novo.");
    } catch (e) {
        console.error("Sem tele no momento:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    }
    atualizarChavesTeleMomento();
    atualizarChavesEncerrar();
}

// Encerrar a tele-entrega de HOJE (dia de muito pedido): no dia seguinte volta sozinho.
function atualizarChavesEncerrar() {
    const liga = teleEncerradaHoje(config);
    const rt = regrasTele(config);
    $$(".chave-encerrar-tele").forEach((c) => { c.checked = liga; });
    $$(".texto-encerrar-tele").forEach((t) => {
        t.textContent = liga
            ? `Ligado: o site avisa "devido à alta demanda, a tele-entrega de hoje encerrou"${rt.taxa ? ` e cobra a tele terceirizada (${formatarMoeda(rt.taxa)})` : config.ifood ? " e oferece o iFood" : ""}. Amanhã volta sozinho.`
            : "Ligue nos dias de muito pedido, quando não dá mais tempo de entregar.";
    });
}
async function marcarEncerrarTele(ligar) {
    try {
        const dados = ligar ? { teleEncerradaDia: diaDeHoje(), teleVoltaDia: "", teleVoltaHora: "" } : { teleEncerradaDia: "" };
        await Dados.salvar("configuracoes", "geral", dados);
        Object.assign(config, dados);
        atualizarChavesTeleMomento();
        avisar(ligar ? "Tele-entrega de hoje encerrada. Amanhã volta sozinho." : "Tele-entrega de hoje liberada de novo.");
    } catch (e) {
        console.error("Encerrar tele:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    }
    atualizarChavesEncerrar();
}

// Tele terceirizada (depois do horário da tele-entrega): fica DESLIGADA até a Dani ligar.
// Desligada: depois do horário, o site não aceita entrega (só "Vou buscar").
function atualizarChavesTerceirizada() {
    const ativa = config.teleTerceirizadaAtiva === true;
    const rt = regrasTele(config);
    $$(".chave-terceirizada").forEach((c) => { c.checked = ativa; });
    $$(".texto-terceirizada").forEach((t) => {
        t.textContent = ativa
            ? `Ligada: depois das ${horaTexto(minParaHora(rt.limite))} a cliente paga ${formatarMoeda(rt.valorTaxa)} de tele.`
            : `Desligada: depois das ${horaTexto(minParaHora(rt.limite))} o site só aceita "Vou buscar". Ligue quando tiver entregador.`;
    });
}
async function marcarTerceirizada(ligar) {
    try {
        await Dados.salvar("configuracoes", "geral", { teleTerceirizadaAtiva: !!ligar });
        config.teleTerceirizadaAtiva = !!ligar;
        avisar(ligar ? "Tele terceirizada ligada." : "Tele terceirizada desligada: depois do horário, só retirada.");
    } catch (e) {
        console.error("Tele terceirizada:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    }
    atualizarChavesTerceirizada();
}

async function marcarDiaDeChuva(ligar) {
    const valor = ligar ? diaDeHoje() : "";
    try {
        await Dados.salvar("configuracoes", "geral", { diaDeChuva: valor });
        config.diaDeChuva = valor;
        avisar(ligar ? `Dia de chuva ligado: tele-entrega até as ${horaTexto(regrasTele(config).fimChuva)} hoje.` : "Dia de chuva desligado.");
    } catch (e) {
        console.error("Dia de chuva:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    }
    atualizarChavesChuva();
}

// Período só retirada: lê o formulário e mostra como a cliente vai ver
function lerPeriodoForm() {
    return {
        ativo: $("aj-psr-ativo").checked,
        inicio: $("aj-psr-de").value, fim: $("aj-psr-ate").value,
        motivo: $("aj-psr-motivo").value.trim().slice(0, 60),
        avisarAntes: Math.min(30, Math.max(0, Number($("aj-psr-avisar").value) || 0)),
        retiradaInicio: $("aj-psr-hini").value, retiradaFim: $("aj-psr-hfim").value,
        aviso: $("aj-psr-aviso").value.trim().slice(0, 200),
    };
}
function previaPeriodo() {
    const el = $("aj-psr-previa");
    if (!el) return;
    const c = { ...config, periodoSoRetirada: lerPeriodoForm() };
    const p = periodoSoRetirada(c);
    if (!c.periodoSoRetirada.ativo) { el.innerHTML = "Desligado: a tele funciona normalmente."; return; }
    if (!p) { el.innerHTML = "⚠️ Preencha as duas datas (a data final não pode ser antes da inicial)."; return; }
    const horas = p.retiradaInicio ? `Retirada das ${horaTexto(p.retiradaInicio)} às ${horaTexto(p.retiradaFim)}.` : "Retirada no horário de sempre.";
    el.innerHTML = `<b>Como a cliente vai ver:</b> ${escaparHtml(textoPeriodoSoRetirada(c))} ${escaparHtml(horas)}${p.aviso ? `<br>${escaparHtml(p.aviso)}` : ""}`;
}
async function salvarAjustes() {
    const whats = $("aj-whats").value.replace(/\D/g, "");
    if (whats.length < 12) { avisar("Confira o WhatsApp: precisa ter 55 + DDD + número.", false); $("aj-whats").focus(); return; }
    if (!$("aj-entrega").checked && !$("aj-retirada").checked) { avisar("Deixe pelo menos entrega ou retirada ligada.", false); return; }
    const ifood = $("aj-ifood").value.trim();
    if (ifood && !/^https?:\/\//i.test(ifood)) { avisar("O link do iFood precisa começar com https://", false); $("aj-ifood").focus(); return; }
    // Horário de retirada: pode fechar depois da meia-noite (ex.: 08:00 às 02:00); só não pode ser igual
    if ($("aj-hora-ini").value && $("aj-hora-fim").value && minutosDe($("aj-hora-fim").value) === minutosDe($("aj-hora-ini").value)) {
        avisar("Horário de retirada: o \"Fecha às\" não pode ser igual ao \"Abre às\".", false); $("aj-hora-fim").focus(); return;
    }
    // Horários da tele-entrega
    const teleJanelas = [];
    for (const n of [1, 2]) {
        const ini = $(`aj-tele${n}-ini`).value, fim = $(`aj-tele${n}-fim`).value;
        if (!ini && !fim) continue;
        if (!ini || !fim || minutosDe(fim) <= minutosDe(ini)) {
            avisar(`Horário da tele (${n === 1 ? "manhã" : "tarde"}): o fim precisa ser depois do começo.`, false); $(`aj-tele${n}-fim`).focus(); return;
        }
        teleJanelas.push({ inicio: ini, fim });
    }
    const periodo = lerPeriodoForm();
    if (periodo.ativo) {
        if (!periodo.inicio || !periodo.fim || periodo.fim < periodo.inicio) {
            avisar("Período só retirada: preencha as datas (a final não pode ser antes da inicial).", false); $("aj-psr-de").focus(); return;
        }
        if ((periodo.retiradaInicio || periodo.retiradaFim) && !(periodo.retiradaInicio && periodo.retiradaFim && minutosDe(periodo.retiradaFim) > minutosDe(periodo.retiradaInicio))) {
            avisar("Período só retirada: o horário \"Fecha às\" precisa ser depois do \"Abre às\" (ou deixe os dois vazios).", false); $("aj-psr-hfim").focus(); return;
        }
    }
    const novo = {
        periodoSoRetirada: periodo,
        lojaAberta: $("aj-aberta").checked,
        nomeLoja: $("aj-nome").value.trim() || CONFIG_PADRAO.nomeLoja,
        nomeDona: $("aj-dona").value.trim(), whatsapp: whats,
        endereco: $("aj-endereco").value.trim(), aviso: $("aj-aviso").value.trim(),
        entregaDisponivel: $("aj-entrega").checked, retiradaDisponivel: $("aj-retirada").checked,
        pedidoMinimo: Number($("aj-minimo").value) || 0, freteGratisAcima: Number($("aj-gratis").value) || 0,
        retiradaHoraInicio: $("aj-hora-ini").value, retiradaHoraFim: $("aj-hora-fim").value,
        teleJanelas, teleFimChuva: $("aj-tele-chuva").value || TELE_PADRAO.fimChuva,
        teleTaxaDepois: Math.max(0, Number($("aj-tele-taxa").value) || 0),
        teleSegundaTaxa: Math.max(0, Number($("aj-tele-segunda").value) || 0),
        taxaRetorno: Math.max(0, Number($("aj-taxa-retorno").value) || 0),
        tempoPreparo: $("aj-tempo-preparo").value.trim() || "15 a 30 minutos",
        retiradaDias: $$("#aj-dias input:checked").map((x) => Number(x.value)),
        teleDias: $$("#aj-tele-dias input:checked").map((x) => Number(x.value)),
        heroTag: $("aj-tag").value.trim() || CONFIG_PADRAO.heroTag,
        heroTitulo: $("aj-titulo").value.trim() || CONFIG_PADRAO.heroTitulo,
        ifood,
        heroSubtitulo: $("aj-subtitulo").value.trim(), sobreTexto: $("aj-sobre").value.trim(),
        vitrineNatal: $("aj-natal").checked,
        natalTitulo: $("aj-natal-titulo").value.trim() || "Especiais de Natal",
        natalAviso: $("aj-natal-aviso").value.trim(),
        chavePix: $("aj-pix").value.trim(),
        pixNome: $("aj-pix-nome").value.trim(), pixBanco: $("aj-pix-banco").value.trim(),
        pixCidade: $("aj-pix-cidade").value.trim() || "Cachoeirinha",
        // Texto igual ao padrão (ou vazio) fica "" = usa o padrão (e acompanha melhorias futuras)
        avisosSite: Object.fromEntries(AVISOS_CAMPOS.map(([k]) => {
            const v = ($("av-" + k)?.value || "").trim().slice(0, 600);
            return [k, v && v !== AVISOS_PADRAO[k] ? v : ""];
        })),
        mensagens: Object.fromEntries(MSG_CAMPOS.map(([k]) => {
            const v = ($("msg-" + k)?.value || "").trim().slice(0, 1500);
            return [k, v && v !== MSG_PADRAO[k] ? v : ""];
        })),
        natalDe: $("aj-natal-de").value || "2026-12-20",
        natalAte: $("aj-natal-ate").value || "2026-12-25",
        sinalNatal: Math.min(100, Math.max(0, Number($("aj-sinal-natal").value) || 0)),
        natalSomenteRetirada: $("aj-natal-retirada").checked,
        encomendaAntecedencia: Math.min(30, Math.max(0, Number($("aj-antecedencia").value) || 0)),
        sinalEncomenda: Math.min(100, Math.max(0, Number($("aj-sinal-encomenda").value) || 0)),
        fretes: fretesEdit.filter((f) => f.bairro.trim()).map((f) => ({ bairro: f.bairro.trim(), valor: Number(f.valor) || 0 })),
    };
    const botao = $("aj-salvar");
    botao.disabled = true;
    try {
        await Dados.salvar("configuracoes", "geral", novo);
    } catch (e) {
        console.error("Salvar ajustes:", e);
        avisar("Não consegui salvar. Confira a internet e toque em Salvar de novo.", false);
        botao.disabled = false;
        return;
    }
    botao.disabled = false;
    config = { ...config, ...novo };
    avisar("Ajustes salvos! O site já está atualizado.");
    renderAjustes();
}

let cupomEditando = null;
function abrirCupom(docId) {
    cupomEditando = docId ? cupons.find((c) => c.docId === docId) : null;
    const c = cupomEditando || { tipo: "percentual" };
    $("jc-codigo").value = c.codigo || "";
    $("jc-tipo").value = c.tipo;
    $("jc-valor").value = c.valor ?? "";
    $("jc-minimo").value = c.valorMinimo ?? "";
    $("jc-validade").value = c.validade || "";
    $("jc-excluir").hidden = !cupomEditando;
    abrirJanela("jn-cupom");
}
async function salvarCupom() {
    const codigo = $("jc-codigo").value.trim().toUpperCase().replace(/\s+/g, "");
    const valor = Number($("jc-valor").value);
    if (!codigo || !(valor > 0)) { avisar("Preencha a palavra do cupom e o valor.", false); return; }
    const dados = { codigo, tipo: $("jc-tipo").value, valor, valorMinimo: Number($("jc-minimo").value) || 0, validade: $("jc-validade").value || "", ativo: true };
    const id = cupomEditando?.docId || codigo;
    await Dados.salvar("cupons", id, dados);
    cupons = cupons.filter((c) => c.docId !== id).concat({ ...dados, docId: id });
    fecharJanela(); avisar("Cupom salvo!"); renderCupons();
}
async function excluirCupom() {
    if (!cupomEditando) return;
    await Dados.excluir("cupons", cupomEditando.docId);
    cupons = cupons.filter((c) => c.docId !== cupomEditando.docId);
    fecharJanela(); avisar("Cupom apagado."); renderCupons();
}

// ─── CATEGORIAS E ORDEM DO SITE ──────────────────────────────────────────────
// A ordem da lista é a ordem que as clientes veem no site. Tudo salva na hora
// (setas), sem botão de salvar, para a Dani não esquecer.
const ICONES_CAT = [
    ["fa-drumstick-bite", "Frango"], ["fa-cow", "Gado"], ["fa-bacon", "Suíno"], ["fa-fire-flame-simple", "Churrasco"],
    ["fa-utensils", "À la minuta"], ["fa-bowl-rice", "Acompanhamento"], ["fa-bowl-food", "Prato"], ["fa-leaf", "Salada"],
    ["fa-burger", "Lanche"], ["fa-pizza-slice", "Petisco"], ["fa-bread-slice", "Pão"], ["fa-ice-cream", "Sobremesa"],
    ["fa-bottle-water", "Bebida"], ["fa-wine-bottle", "Cerveja"], ["fa-mug-hot", "Café"], ["fa-snowflake", "Congelado"],
    ["fa-gift", "Kit / combo"], ["fa-star", "Destaque"], ["fa-heart", "Favorito"], ["fa-tag", "Outro"],
];
const idCat = (c) => c.id || c.docId;
const produtosDaCat = (id) => produtos.filter((p) => p.categoria === id);
const ordemProduto = (p) => (Number.isFinite(Number(p.ordem)) && p.ordem !== null && p.ordem !== "" ? Number(p.ordem) : 9999);

function renderCategorias() {
    $("estoque-categoria").dataset.montado = ""; // filtro do Estoque monta de novo com nomes novos
    $("cat-vitrine").checked = config.vitrineNatal !== false;
    const n = categorias.length;
    $("lista-cat").innerHTML = n ? categorias.map((c, i) => {
        const qtd = produtosDaCat(idCat(c)).length;
        return `
        <div class="cat-linha">
            <span class="cat-pos">${i + 1}º</span>
            <span class="cat-icone"><i class="fa-solid ${escaparHtml(c.icone || "fa-tag")}"></i></span>
            <div class="cat-info">
                <strong>${escaparHtml(c.nome)}</strong>
                <small>${qtd === 1 ? "1 produto" : `${qtd} produtos`}${qtd ? "" : " · não aparece no site"}</small>
            </div>
            <div class="cat-setas">
                <button class="cat-seta" data-cat-mover="${escaparHtml(idCat(c))}" data-delta="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir"><i class="fa-solid fa-arrow-up"></i></button>
                <button class="cat-seta" data-cat-mover="${escaparHtml(idCat(c))}" data-delta="1" ${i === n - 1 ? "disabled" : ""} aria-label="Descer"><i class="fa-solid fa-arrow-down"></i></button>
            </div>
            <div class="cat-botoes">
                ${i > 0 ? `<button class="btn btn-claro btn-pequeno" data-cat-topo="${escaparHtml(idCat(c))}"><i class="fa-solid fa-angles-up"></i> Pôr em 1º</button>` : ""}
                ${qtd > 1 ? `<button class="btn btn-claro btn-pequeno" data-cat-produtos="${escaparHtml(idCat(c))}"><i class="fa-solid fa-list-ol"></i> Ordenar itens</button>` : ""}
                <button class="btn btn-claro btn-pequeno" data-cat-editar="${escaparHtml(idCat(c))}"><i class="fa-solid fa-pen"></i> Editar</button>
            </div>
        </div>`;
    }).join("") : `<div class="bloco"><p class="vazio">Nenhuma categoria ainda. Toque em "Criar categoria nova".</p></div>`;
}

async function salvarOrdemCategorias() {
    const tarefas = [];
    categorias.forEach((c, i) => {
        if (c.ordem !== i + 1) { c.ordem = i + 1; tarefas.push(Dados.salvar("categorias", idCat(c), { ordem: i + 1 })); }
    });
    await Promise.all(tarefas);
}

async function moverCategoria(id, delta, paraTopo = false) {
    const i = categorias.findIndex((c) => idCat(c) === id);
    if (i < 0) return;
    const j = paraTopo ? 0 : i + delta;
    if (j < 0 || j >= categorias.length) return;
    const [c] = categorias.splice(i, 1);
    categorias.splice(j, 0, c);
    renderCategorias();
    try { await salvarOrdemCategorias(); avisar(paraTopo ? `"${c.nome}" agora é a primeira do site.` : "Ordem salva!"); }
    catch (e) { console.error(e); avisar("Não consegui salvar a ordem. Confira a internet.", false); }
}

let catEditando = null, catIcone = "fa-tag";
function abrirCategoria(id) {
    catEditando = id ? categorias.find((c) => idCat(c) === id) : null;
    const c = catEditando || { nome: "", icone: "fa-tag" };
    catIcone = c.icone || "fa-tag";
    $("jcat-titulo").textContent = catEditando ? "Editar categoria" : "Categoria nova";
    $("jcat-nome").value = c.nome || "";
    $("jcat-icones").innerHTML = ICONES_CAT.map(([ic, rot]) =>
        `<button type="button" class="icone-cat ${ic === catIcone ? "ativo" : ""}" data-icone="${ic}"><i class="fa-solid ${ic}"></i><span>${rot}</span></button>`).join("");
    $("jcat-mover").hidden = true;
    $("jcat-excluir").hidden = !catEditando;
    $("jcat-salvar").hidden = false;
    $("jcat-excluir").innerHTML = `<i class="fa-solid fa-trash"></i> Excluir`;
    abrirJanela("jn-categoria");
    if (!catEditando) setTimeout(() => $("jcat-nome").focus(), 150);
}

const slugCat = (t) => semAcento(t).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "categoria";

async function salvarCategoria() {
    const nome = $("jcat-nome").value.trim().replace(/\s+/g, " ");
    if (!nome) { avisar("Escreva o nome da categoria.", false); $("jcat-nome").focus(); return; }
    const repetida = categorias.find((c) => semAcento(c.nome) === semAcento(nome) && c !== catEditando);
    if (repetida) { avisar(`Já existe a categoria "${repetida.nome}".`, false); return; }
    try {
        if (catEditando) {
            catEditando.nome = nome; catEditando.icone = catIcone;
            await Dados.salvar("categorias", idCat(catEditando), { nome, icone: catIcone });
            avisar("Categoria salva!");
        } else {
            let id = slugCat(nome), k = 2;
            while (categorias.some((c) => idCat(c) === id)) id = `${slugCat(nome)}-${k++}`;
            const nova = { id, nome, icone: catIcone, ordem: categorias.length + 1 };
            await Dados.salvar("categorias", id, nova);
            categorias.push({ ...nova, docId: id });
            avisar(`Categoria "${nome}" criada! Agora é só pôr produtos nela (Estoque › Editar › Categoria) e escolher a posição.`);
        }
        fecharJanela(); renderCategorias();
    } catch (e) { console.error(e); avisar("Não consegui salvar. Confira a internet.", false); }
}

async function excluirCategoria() {
    if (!catEditando) return;
    const id = idCat(catEditando), itens = produtosDaCat(id);
    if (categorias.length <= 1) { avisar("Precisa ficar pelo menos uma categoria.", false); return; }
    if (itens.length && $("jcat-mover").hidden) {
        // Primeiro toque: pergunta para onde vão os produtos
        $("jcat-destino").innerHTML = `<option value="">Escolha a categoria…</option>` + categorias.filter((c) => idCat(c) !== id)
            .map((c) => `<option value="${escaparHtml(idCat(c))}">${escaparHtml(c.nome)}</option>`).join("");
        $("jcat-mover").hidden = false;
        $("jcat-salvar").hidden = true;
        $("jcat-excluir").innerHTML = `<i class="fa-solid fa-trash"></i> Mover e excluir`;
        $("jcat-destino").focus();
        return;
    }
    const destino = $("jcat-destino").value;
    if (itens.length && !destino) { avisar("Escolha para onde vão os produtos.", false); return; }
    const nomeDestino = destino ? categorias.find((c) => idCat(c) === destino)?.nome : "";
    const texto = itens.length
        ? `Os ${itens.length} produtos de "${catEditando.nome}" vão para "${nomeDestino}" e a categoria some do site.`
        : `A categoria "${catEditando.nome}" vai sumir do painel e do site.`;
    const nomeApagada = catEditando.nome;
    if (!(await confirmar("Excluir a categoria?", texto, "Sim, excluir"))) { abrirCategoria(id); return; }
    try {
        await Promise.all(itens.map((p) => { p.categoria = destino; return Dados.salvar("produtos", p.id, { categoria: destino }); }));
        await Dados.excluir("categorias", id);
        categorias = categorias.filter((c) => idCat(c) !== id);
        await salvarOrdemCategorias();
        avisar(`Categoria "${nomeApagada}" excluída.`);
        renderCategorias();
    } catch (e) { console.error(e); avisar("Não consegui excluir. Confira a internet.", false); }
}

// Ordem dos produtos dentro de uma categoria
let catOrdenando = null;
const listaOrdenada = (id) => produtosDaCat(id).map((p, i) => ({ p, i }))
    .sort((a, b) => ordemProduto(a.p) - ordemProduto(b.p) || a.i - b.i).map((x) => x.p);
function abrirOrdemProdutos(id) {
    catOrdenando = id;
    $("jop-titulo").textContent = categorias.find((c) => idCat(c) === id)?.nome || "Ordem dos produtos";
    renderOrdemProdutos();
    abrirJanela("jn-ordem-produtos");
}
function renderOrdemProdutos() {
    const lista = listaOrdenada(catOrdenando), n = lista.length;
    $("jop-lista").innerHTML = lista.map((p, i) => `
        <div class="ordem-linha${p.ativo === false ? " fora" : ""}">
            <span class="cat-pos">${i + 1}º</span>
            <img ${Fotos.attr(p)} alt="" loading="lazy">
            <span class="ordem-nome">${escaparHtml(p.nome)}${p.ativo === false ? " <small>(fora do site)</small>" : ""}</span>
            <div class="cat-setas">
                <button class="cat-seta" data-prod-mover="${p.id}" data-delta="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir"><i class="fa-solid fa-arrow-up"></i></button>
                <button class="cat-seta" data-prod-mover="${p.id}" data-delta="1" ${i === n - 1 ? "disabled" : ""} aria-label="Descer"><i class="fa-solid fa-arrow-down"></i></button>
            </div>
        </div>`).join("");
}
async function moverProduto(id, delta) {
    const lista = listaOrdenada(catOrdenando);
    const i = lista.findIndex((p) => p.id === Number(id)), j = i + delta;
    if (i < 0 || j < 0 || j >= lista.length) return;
    const [p] = lista.splice(i, 1);
    lista.splice(j, 0, p);
    const tarefas = [];
    lista.forEach((x, k) => { if (x.ordem !== k + 1) { x.ordem = k + 1; tarefas.push(Dados.salvar("produtos", x.id, { ordem: k + 1 })); } });
    renderOrdemProdutos();
    try { await Promise.all(tarefas); }
    catch (e) { console.error(e); avisar("Não consegui salvar a ordem. Confira a internet.", false); }
}

function ligarEventosCategorias() {
    $("cat-nova").addEventListener("click", () => abrirCategoria(null));
    $("jcat-salvar").addEventListener("click", salvarCategoria);
    $("jcat-excluir").addEventListener("click", excluirCategoria);
    $("jcat-nome").addEventListener("keydown", (e) => { if (e.key === "Enter") salvarCategoria(); });
    $("jcat-icones").addEventListener("click", (e) => {
        const b = e.target.closest("[data-icone]"); if (!b) return;
        catIcone = b.dataset.icone;
        $$("#jcat-icones .icone-cat").forEach((x) => x.classList.toggle("ativo", x === b));
    });
    $("cat-vitrine").addEventListener("change", async (e) => {
        config.vitrineNatal = e.target.checked;
        if ($("aj-natal")) $("aj-natal").checked = e.target.checked;
        try { await Dados.salvar("configuracoes", "geral", { vitrineNatal: e.target.checked }); avisar(e.target.checked ? "Fotos de Natal no topo: ligadas." : "Fotos de Natal no topo: desligadas."); }
        catch (err) { console.error(err); avisar("Não consegui salvar. Confira a internet.", false); }
    });
    document.addEventListener("click", (e) => {
        const mv = e.target.closest("[data-cat-mover]");
        if (mv) { moverCategoria(mv.dataset.catMover, Number(mv.dataset.delta)); return; }
        const tp = e.target.closest("[data-cat-topo]");
        if (tp) { moverCategoria(tp.dataset.catTopo, 0, true); return; }
        const ed = e.target.closest("[data-cat-editar]");
        if (ed) { abrirCategoria(ed.dataset.catEditar); return; }
        const op = e.target.closest("[data-cat-produtos]");
        if (op) { abrirOrdemProdutos(op.dataset.catProdutos); return; }
        const pm = e.target.closest("[data-prod-mover]");
        if (pm) { moverProduto(pm.dataset.prodMover, Number(pm.dataset.delta)); }
    });
}

// ─── EVENTOS ─────────────────────────────────────────────────────────────────
function ligarEventos() {
    $("menu").addEventListener("click", (e) => { const b = e.target.closest("button[data-pagina]"); if (b) irPara(b.dataset.pagina); });
    document.addEventListener("click", async (e) => {
        const ir = e.target.closest("[data-ir]");
        if (ir) { irPara(ir.dataset.ir); return; }
        const verEst = e.target.closest("[data-ver-estoque]");
        if (verEst) { irPara("estoque"); escolherSugestao(verEst.dataset.verEstoque); return; }
        const est = e.target.closest("[data-estoque]");
        if (est && est.closest("#lista-estoque")) {
            // Tela de Estoque: fica pendente até "Salvar alterações"
            const p = produtos.find((x) => x.id === Number(est.dataset.estoque));
            const atual = p && comPendente(p);
            if (atual) {
                const sabor = est.dataset.sabor || null;
                const q = sabor && temEstoquePorSabor(p) ? estoqueDoSabor(atual, sabor) : Number(atual.estoque);
                mudarEstoquePendente(p.id, q + Number(est.dataset.delta), sabor);
                renderEstoque();
            }
            return;
        }
        if (est) {
            await mudarEstoque(est.dataset.estoque, Number(est.dataset.delta), est.dataset.sabor || null);
            const p = produtos.find((x) => x.id === Number(est.dataset.estoque));
            if (p) avisar(`${p.nome}: agora tem ${p.estoque}. Salvo!`);
            atualizarTela(); return;
        }
        const add = e.target.closest("[data-add-linha]");
        if (add) {
            const tipo = add.dataset.addLinha;
            const cont = $(tipo === "tamanho" ? "jp-tamanhos-linhas" : tipo === "adicional" ? "jp-adicionais-linhas" : "jp-sabores-linhas");
            cont.insertAdjacentHTML("beforeend", tipo === "tamanho" ? linhaTamanhoHtml() : tipo === "adicional" ? linhaAdicionalHtml() : linhaSaborHtml());
            cont.lastElementChild.querySelector("input[type=text]").focus();
            return;
        }
        const rem = e.target.closest("[data-remover-linha]");
        if (rem) {
            const linha = rem.closest(".linha-editavel"), cont = linha.parentElement;
            if (cont.children.length > 1) linha.remove();
            else linha.querySelectorAll("input[type=text], input[type=number]").forEach((i) => { i.value = ""; });
            if (cont.id === "jp-sabores-linhas") atualizarEstoquePorSabor();
            return;
        }
        const cc = e.target.closest("[data-carregar-cardapio]");
        if (cc) { carregarCardapioInicial(cc); return; }
        const ed = e.target.closest("[data-editar]");
        if (ed) {
            if (pendentes.has(Number(ed.dataset.editar))) { avisar("Toque em \"Salvar alterações\" antes de editar este produto.", false); return; }
            abrirProduto(ed.dataset.editar); return;
        }
        const dup = e.target.closest("[data-duplicar]");
        if (dup) { abrirProduto(dup.dataset.duplicar); duplicarProduto(); return; }
        const ap = e.target.closest("[data-apagar-mov]");
        if (ap) { apagarMovimento(ap.dataset.apagarMov); return; }
        const avp = e.target.closest("[data-aviso-padrao]");
        if (avp) { $("av-" + avp.dataset.avisoPadrao).value = AVISOS_PADRAO[avp.dataset.avisoPadrao]; avisar("Texto padrão de volta. Toque em Salvar para guardar."); return; }
        const mp = e.target.closest("[data-msg-padrao]");
        if (mp) { $("msg-" + mp.dataset.msgPadrao).value = MSG_PADRAO[mp.dataset.msgPadrao]; avisar("Texto padrão de volta. Toque em Salvar para guardar."); return; }
        const pe = e.target.closest("[data-pedido]");
        if (pe) { pe.disabled = true; await acaoPedido(pe.dataset.pedido, pe.dataset.acao); return; }
        const cu = e.target.closest("[data-cupom]");
        if (cu) { abrirCupom(cu.dataset.cupom); return; }
        if (e.target.closest("[data-fechar]")) fecharJanela();
    });
    document.addEventListener("change", async (e) => {
        const rs = e.target.closest("[data-restricao]");
        if (rs) {
            const p = produtos.find((x) => x.id === Number(rs.dataset.produto));
            const gluten = rs.dataset.restricao === "gluten" ? rs.checked : temTag(p, TAG_GLUTEN);
            const lactose = rs.dataset.restricao === "lactose" ? rs.checked : temTag(p, TAG_LACTOSE);
            p.tags = montarTags(p, gluten, lactose);
            await Dados.salvar("produtos", p.id, { tags: p.tags });
            avisar(`"${p.nome}": ${rs.checked ? "marcado" : "desmarcado"} como ${rs.dataset.restricao === "gluten" ? "sem glúten" : "sem lactose"}.`);
            return;
        }
        const at = e.target.closest("[data-ativo]");
        if (!at) return;
        const p = produtos.find((x) => x.id === Number(at.dataset.ativo));
        p.ativo = at.checked;
        await Dados.salvar("produtos", p.id, { ativo: p.ativo });
        avisar(p.ativo ? `"${p.nome}" voltou para o site.` : `"${p.nome}" saiu do site.`);
        renderEstoque();
    });
    $("janela-fundo").addEventListener("click", () => { if (janelaAberta?.id !== "jn-confirmar") fecharJanela(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharJanela(); });

    // Início
    $("atalho-gasto").addEventListener("click", () => abrirMovimento("saida"));

    // Vender
    $("vender-busca").addEventListener("input", renderVender);
    $("cat-vender").addEventListener("click", (e) => { const b = e.target.closest("button[data-cat]"); if (b) { catVender = b.dataset.cat; renderVender(); } });
    $("grade-vender").addEventListener("click", (e) => {
        const t = e.target.closest("[data-vender]");
        if (!t) return;
        const p = produtos.find((x) => x.id === Number(t.dataset.vender));
        if (tamanhosDe(p).length > 1 || p.opcaoInclusa?.opcoes?.length) escolherOpcao(p);
        else colocarNaCesta(p);
    });
    $("cesta-itens").addEventListener("click", (e) => {
        const b = e.target.closest("[data-cesta]");
        if (!b) return;
        const i = cesta[Number(b.dataset.cesta)];
        const delta = Number(b.dataset.delta);
        if (delta > 0) {
            const p = produtos.find((x) => x.id === i.id);
            const total = cesta.filter((c) => c.id === i.id).reduce((a, c) => a + c.quantidade, 0);
            if (p && controlaEstoque(p) && total + 1 > Number(p.estoque)) { avisar("Não tem mais no estoque.", false); return; }
            const estSabor = p && i.opcao ? estoqueDoSabor(p, i.opcao) : null;
            if (estSabor !== null && saborNaCesta(i.id, i.opcao) + 1 > estSabor) { avisar(`Não tem mais ${i.opcao} no estoque.`, false); return; }
        }
        i.quantidade += delta;
        if (i.quantidade <= 0) cesta.splice(Number(b.dataset.cesta), 1);
        renderVender();
    });
    $("cesta-pagamento").addEventListener("click", (e) => {
        const b = e.target.closest("button[data-valor]");
        if (!b) return;
        pagamentoCesta = b.dataset.valor;
        $$("#cesta-pagamento button").forEach((x) => x.classList.toggle("ativo", x === b));
        renderCesta();
    });
    $("cesta-recebido").addEventListener("input", renderCesta);
    $("cesta-concluir").addEventListener("click", concluirVenda);
    $("cesta-limpar").addEventListener("click", () => { cesta = []; renderVender(); });
    $("barra-cesta").addEventListener("click", () => $("cesta").scrollIntoView({ behavior: "smooth" }));

    // Pedidos
    $("abas-pedidos").addEventListener("click", (e) => { const b = e.target.closest("button[data-status]"); if (b) { statusPedidos = b.dataset.status; renderPedidos(); } });
    // Dia dos pedidos
    const buscarDia = async () => { if (diaPedidos && await garantirHistorico(new Date(diaPedidos + "T00:00:00").toISOString())) renderPedidos(); };
    const mudarDiaPed = (n) => { const base = new Date((diaPedidos || hojeStr()) + "T12:00:00"); base.setDate(base.getDate() + n); diaPedidos = diaLocal(base); renderPedidos(); buscarDia(); };
    $("ped-ant").addEventListener("click", () => mudarDiaPed(-1));
    $("ped-prox").addEventListener("click", () => mudarDiaPed(1));
    $("ped-hoje").addEventListener("click", () => { diaPedidos = hojeStr(); renderPedidos(); });
    $("ped-todos").addEventListener("click", async () => { diaPedidos = diaPedidos ? "" : hojeStr(); renderPedidos(); if (!diaPedidos && await garantirHistorico("")) renderPedidos(); });
    $("ped-dia").addEventListener("change", (e) => { diaPedidos = e.target.value || hojeStr(); renderPedidos(); buscarDia(); });
    $("ped-outros-dias").addEventListener("click", (e) => { if (e.target.closest("#ped-ver-abertos")) { diaPedidos = ""; renderPedidos(); } });

    // Estoque
    $("estoque-busca").addEventListener("input", () => { renderEstoque(); sugestoesEstoque(); });
    $("estoque-busca").addEventListener("focus", sugestoesEstoque);
    $("estoque-busca").addEventListener("keydown", (e) => {
        if (e.key === "Escape") { $("estoque-sugestoes").hidden = true; }
        if (e.key === "Enter") { e.preventDefault(); $("estoque-sugestoes").hidden = true; e.target.blur(); }
        if (e.key === "ArrowDown") { const b = $("estoque-sugestoes").querySelector(".sugestao"); if (b) { e.preventDefault(); b.focus(); } }
    });
    $("estoque-sugestoes").addEventListener("keydown", (e) => {
        const itens = [...$("estoque-sugestoes").querySelectorAll(".sugestao")];
        const i = itens.indexOf(document.activeElement);
        if (e.key === "ArrowDown" && i < itens.length - 1) { e.preventDefault(); itens[i + 1].focus(); }
        if (e.key === "ArrowUp") { e.preventDefault(); (i > 0 ? itens[i - 1] : $("estoque-busca")).focus(); }
        if (e.key === "Escape") { $("estoque-sugestoes").hidden = true; $("estoque-busca").focus(); }
    });
    $("estoque-sugestoes").addEventListener("click", (e) => { const b = e.target.closest("[data-sugestao]"); if (b) escolherSugestao(b.dataset.sugestao); });
    document.addEventListener("click", (e) => { if (!e.target.closest(".busca-estoque")) $("estoque-sugestoes").hidden = true; });
    $("estoque-limpar").addEventListener("click", () => { $("estoque-busca").value = ""; $("estoque-sugestoes").hidden = true; renderEstoque(); $("estoque-busca").focus(); });
    $("estoque-categoria").addEventListener("change", renderEstoque);
    $("filtro-estoque").addEventListener("click", (e) => { const b = e.target.closest("button[data-filtro]"); if (b) { filtroEstoque = b.dataset.filtro; renderEstoque(); } });
    $("novo-produto").addEventListener("click", () => abrirProduto(null));
    $("jp-foto").addEventListener("change", async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        fotoArquivo = f;
        try { fotoNova = await reduzirFoto(f); mostrarPrevia(fotoNova); }
        catch { avisar("Não consegui abrir essa foto.", false); }
    });
    // Inteira ou recortada: a prévia já mostra como vai ficar no site (vale também para fotos antigas)
    $$("input[name=jp-enquadre]").forEach((r) => r.addEventListener("change", () => {
        $("jp-previa-moldura").classList.toggle("recortada", $("jp-foto-recortada").checked);
    }));
    $("jp-sabores-linhas").addEventListener("change", (e) => { if (e.target.classList.contains("ls-ligado")) trocarSabor(e.target); });
    $("jp-sabores-linhas").addEventListener("input", (e) => { if (e.target.classList.contains("ls-qtd") || e.target.classList.contains("ls-nome")) atualizarEstoquePorSabor(); });
    $("jp-encomenda").addEventListener("change", () => { $("jp-prazo-campo").hidden = !$("jp-encomenda").checked; });
    $("jp-salvar").addEventListener("click", salvarProduto);
    $("salvar-estoque").addEventListener("click", salvarPendentes);
    $("desfazer-estoque").addEventListener("click", desfazerPendentes);
    // Quantidade e preço digitados na tela de Estoque
    $("lista-estoque").addEventListener("change", (e) => {
        const q = e.target.closest("[data-qtd]");
        if (q) { mudarEstoquePendente(q.dataset.qtd, q.value, q.dataset.sabor || null); renderEstoque(); return; }
        const pr = e.target.closest("[data-preco]");
        if (pr) {
            const v = Number(String(pr.value).replace(/[^\d,.]/g, "").replace(",", "."));
            if (!(v >= 0) || pr.value.trim() === "") { avisar("Preço inválido.", false); renderEstoque(); return; }
            marcarPendente(pr.dataset.preco, { preco: Math.round(v * 100) / 100 });
            renderEstoque();
        }
    });
    $("lista-estoque").addEventListener("focusin", (e) => { if (e.target.matches(".qtd-input, [data-preco]")) e.target.select(); });
    window.addEventListener("beforeunload", (e) => { if (pendentes.size) { e.preventDefault(); e.returnValue = ""; } });
    $("jp-excluir").addEventListener("click", excluirProduto);
    $$(".chave-chuva").forEach((c) => c.addEventListener("change", () => marcarDiaDeChuva(c.checked)));
    $$(".chave-terceirizada").forEach((c) => c.addEventListener("change", () => marcarTerceirizada(c.checked)));
    $$(".chave-pausa").forEach((c) => c.addEventListener("change", () => marcarPausa(c.checked)));
    $$(".chave-loja-fechada").forEach((c) => c.addEventListener("change", () => marcarLojaFechada(c.checked)));
    ligarSiteImgs();
    $$(".chave-almoco-retirada").forEach((c) => c.addEventListener("change", () => marcarAlmocoRetirada(c.checked)));
    $("aj-almoco-desde").addEventListener("change", async () => {
        const v = $("aj-almoco-desde").value;
        if (!v) return;
        try {
            await Dados.salvar("configuracoes", "geral", { intervaloRetiradaDesde: v });
            config.intervaloRetiradaDesde = v;
            avisar(`Com o botão ligado, a retirada pode ser a partir das ${horaTexto(v)}.`);
        } catch (e) { avisar("Não consegui salvar. Confira a internet e tente de novo.", false); }
        atualizarChavesAlmoco();
    });
    $("rm-dia").addEventListener("change", preencherHorasRemarcar);
    $("rm-ok").addEventListener("click", salvarRemarcar);
    $$(".chave-encerrar-tele").forEach((c) => c.addEventListener("change", () => marcarEncerrarTele(c.checked)));
    $$(".chave-tele-momento").forEach((c) => c.addEventListener("change", () => marcarTeleMomento(c.checked)));
    $$(".tele-volta-hora").forEach((i) => i.addEventListener("change", () => {
        $$(".tele-volta-hora").forEach((o) => { if (o !== i) o.value = i.value; });
        if (config.teleVoltaDia === diaDeHoje() && i.value) marcarTeleMomento(true, i.value); // já ligado: só muda a previsão
    }));
    $$(".chave-alta-demanda").forEach((c) => c.addEventListener("change", () => marcarAltaDemanda(c.checked)));
    $$(".chave-ultimas").forEach((c) => c.addEventListener("change", () => marcarUltimas(c.checked)));
    ["aj-intervalo-ini", "aj-intervalo-fim"].forEach((id) => $(id).addEventListener("change", salvarIntervalo));
    setInterval(atualizarChavesPausa, 60 * 1000);
    ["aj-hora-ini", "aj-hora-fim"].forEach((id) => $(id).addEventListener("input", atualizarDicaMadrugada));
    $("jp-duplicar").addEventListener("click", duplicarProduto);

    // Caixa
    $("nova-entrada").addEventListener("click", () => abrirMovimento("entrada"));
    $("nova-saida").addEventListener("click", () => abrirMovimento("saida"));
    $("filtro-caixa").addEventListener("click", (e) => { const b = e.target.closest("button[data-filtro]"); if (b) { filtroCaixa = b.dataset.filtro; renderCaixa(); } });
    $("caixa-mes-ant").addEventListener("click", async () => { mesCaixa = new Date(mesCaixa.getFullYear(), mesCaixa.getMonth() - 1, 1); renderCaixa(); if (await garantirHistorico(inicioMesAnteriorISO(mesCaixa))) renderCaixa(); });
    $("caixa-mes-prox").addEventListener("click", () => { mesCaixa = new Date(mesCaixa.getFullYear(), mesCaixa.getMonth() + 1, 1); renderCaixa(); });
    $("jm-categorias").addEventListener("click", (e) => {
        const b = e.target.closest("button[data-cat]");
        if (!b) return;
        categoriaMov = b.dataset.cat;
        $$("#jm-categorias button").forEach((x) => x.classList.toggle("ativo", x === b));
    });
    $("jm-salvar").addEventListener("click", salvarMovimento);

    // Relatório
    $("rel-mes-ant").addEventListener("click", async () => { mesRel = new Date(mesRel.getFullYear(), mesRel.getMonth() - 1, 1); renderRelatorio(); if (await garantirHistorico(inicioMesAnteriorISO(mesRel))) renderRelatorio(); });
    $("rel-mes-prox").addEventListener("click", () => { mesRel = new Date(mesRel.getFullYear(), mesRel.getMonth() + 1, 1); renderRelatorio(); });
    $("rel-whats").addEventListener("click", () => window.open(`https://wa.me/?text=${encodeURIComponent(resumoTexto())}`, "_blank"));
    $("rel-imprimir").addEventListener("click", imprimirRelatorio);

    // Ajustes
    $("aj-fretes").addEventListener("input", (e) => {
        const el = e.target.closest("[data-frete]");
        if (el) fretesEdit[Number(el.dataset.frete)][el.dataset.campo] = el.value;
    });
    $("aj-fretes").addEventListener("click", (e) => {
        const b = e.target.closest("[data-remover-frete]");
        if (b) { fretesEdit.splice(Number(b.dataset.removerFrete), 1); renderFretes(); }
    });
    $("aj-add-bairro").addEventListener("click", () => {
        fretesEdit.push({ bairro: "", valor: 5 }); renderFretes();
        const inputs = $$("#aj-fretes input[data-campo='bairro']"); inputs[inputs.length - 1].focus();
    });
    $("aj-salvar").addEventListener("click", salvarAjustes);
    $("bloco-periodo").addEventListener("input", previaPeriodo);
    $("bloco-periodo").addEventListener("change", previaPeriodo);
    $("aj-add-cupom").addEventListener("click", () => abrirCupom(null));
    $("jc-salvar").addEventListener("click", salvarCupom);
    $("jc-excluir").addEventListener("click", excluirCupom);
    $("aj-suporte").href = `https://wa.me/${TF_SOLUTIONS_WHATSAPP}?text=${encodeURIComponent("Olá! Preciso de ajuda com o painel da Usina dos Assados.")}`;
    $("aj-resetar").addEventListener("click", async () => {
        const ok = await confirmar("Voltar aos dados de demonstração?", "Tudo o que foi alterado neste navegador será apagado.", "Sim, voltar");
        if (!ok) return;
        Dados.resetar(); await carregarTudo(); avisar("Dados de demonstração restaurados."); atualizarTela();
    });

    // Sair
    const sair = async () => { await Dados.sair(); location.reload(); };
    $("sair").addEventListener("click", sair);
    $("mais-sair").addEventListener("click", sair);

    // Novos pedidos chegando: no modo demonstração, a loja aberta em outra aba
    // grava no mesmo navegador; no Firebase, confere a cada 30 segundos.
    window.addEventListener("storage", async (e) => {
        if (e.key !== CHAVE_DEMO) return;
        await carregarTudo();
        verificarPedidosNovos();
        atualizarAposConferir();
    });
    // Pedidos e produtos "ao vivo": o banco avisa o painel só do que MUDOU (pedido novo,
    // pedido aceito em outro aparelho, estoque mexido...). Antes o painel lia tudo a cada
    // 15–30 s e isso estourava a cota gratuita do Firebase.
    if (!MODO_DEMO) ligarAoVivo();
}

// ─── ALERTA DE PEDIDO NOVO (som alto + tela cheia) ───────────────────────────
// O som toca enquanto o painel estiver aberto (pode ficar em segundo plano no
// computador). No celular/tablet, "Manter a tela acesa" evita que ele durma.
const CHAVE_ALERTA = "usina_alerta_som";
let alertaLigado = (() => { try { return localStorage.getItem(CHAVE_ALERTA) !== "0"; } catch { return true; } })();
let audioCtx = null, somTimer = null, somParaEm = 0, wakeLock = null, tituloTimer = null;
let pedidosVistos = null; // códigos dos pedidos novos que já apareceram

function prepararAudio() {
    try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) { audioCtx = null; }
    return audioCtx && audioCtx.state === "running";
}
// "Ding-dong" forte, 3 vezes
function tocarCampainha() {
    if (!prepararAudio()) return false;
    const t0 = audioCtx.currentTime;
    [[988, 0], [784, .28], [988, .7], [784, .98], [988, 1.4], [784, 1.68]].forEach(([freq, atraso]) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = "square"; o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t0 + atraso);
        g.gain.exponentialRampToValueAtTime(0.9, t0 + atraso + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + atraso + 0.26);
        o.connect(g).connect(audioCtx.destination);
        o.start(t0 + atraso); o.stop(t0 + atraso + 0.28);
    });
    return true;
}
function pararSom() {
    clearInterval(somTimer); somTimer = null;
    clearInterval(tituloTimer); tituloTimer = null;
    document.title = TITULO_PAINEL;
    if (navigator.vibrate) navigator.vibrate(0);
}
const TITULO_PAINEL = document.title;
function dispararAlerta(novos) {
    $("alerta-lista").innerHTML = novos.slice(0, 4).map((p) => `
        <div class="alerta-item"><b>${escaparHtml(p.cliente || "Cliente")}</b><span>${p.encomenda ? (p.encomenda.tipo === "natal" ? "🎄 Encomenda de Natal" : "📦 Encomenda") : "Pedido"} · ${formatarMoeda(p.total)}</span></div>`).join("")
        + (novos.length > 4 ? `<p>e mais ${novos.length - 4}…</p>` : "");
    $("alerta-titulo").textContent = novos.length > 1 ? `Chegaram ${novos.length} pedidos novos!` : "Chegou pedido novo!";
    $("alerta-pedido").hidden = false;
    if (!alertaLigado) return;
    pararSom();
    somParaEm = Date.now() + 3 * 60 * 1000; // toca por até 3 minutos
    const tocar = () => {
        if (Date.now() > somParaEm) return pararSom();
        if (!tocarCampainha()) $("faixa-som").hidden = false;
        if (navigator.vibrate) navigator.vibrate([400, 200, 400, 200, 400]);
    };
    tocar();
    somTimer = setInterval(tocar, 4000);
    let pisca = false;
    tituloTimer = setInterval(() => { pisca = !pisca; document.title = pisca ? "🔔 PEDIDO NOVO!" : TITULO_PAINEL; }, 1000);
}
function verificarPedidosNovos() {
    const novos = pedidos.filter((p) => p.status === "novo");
    if (pedidosVistos === null) { pedidosVistos = new Set(novos.map((p) => p.docId)); return; }
    const chegaram = novos.filter((p) => !pedidosVistos.has(p.docId));
    novos.forEach((p) => pedidosVistos.add(p.docId));
    if (chegaram.length) dispararAlerta(chegaram);
}
function fecharAlerta() { pararSom(); $("alerta-pedido").hidden = true; }

async function manterTelaAcesa() {
    if (!alertaLigado || !("wakeLock" in navigator) || document.visibilityState !== "visible") return;
    try { wakeLock = await navigator.wakeLock.request("screen"); } catch (e) { wakeLock = null; }
}
function atualizarBotaoAlerta() {
    const b = $("btn-alerta");
    b.classList.toggle("ligado", alertaLigado);
    b.innerHTML = alertaLigado
        ? `<i class="fa-solid fa-bell"></i><span>Som ligado</span>`
        : `<i class="fa-solid fa-bell-slash"></i><span>Som desligado</span>`;
    b.title = alertaLigado ? "Som de pedidos novos: ligado (toque para desligar)" : "Som de pedidos novos: desligado (toque para ligar)";
}
function ligarEventosAlerta() {
    atualizarBotaoAlerta();
    // Qualquer toque na tela libera o som (regra dos navegadores)
    const liberar = () => { if (prepararAudio()) $("faixa-som").hidden = true; };
    document.addEventListener("pointerdown", liberar, { passive: true });
    document.addEventListener("keydown", liberar);
    $("faixa-som").addEventListener("click", () => { prepararAudio(); tocarCampainha(); $("faixa-som").hidden = true; avisar("Som ligado! Quando chegar pedido, o painel toca assim."); manterTelaAcesa(); });
    $("btn-alerta").addEventListener("click", () => {
        alertaLigado = !alertaLigado;
        try { localStorage.setItem(CHAVE_ALERTA, alertaLigado ? "1" : "0"); } catch { /* ignora */ }
        atualizarBotaoAlerta();
        if (alertaLigado) { prepararAudio(); tocarCampainha(); manterTelaAcesa(); avisar("Som de pedidos ligado. Deixe o painel aberto para ouvir."); }
        else { pararSom(); if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } avisar("Som de pedidos desligado."); }
    });
    $("alerta-ver").addEventListener("click", () => { fecharAlerta(); statusPedidos = "novo"; diaPedidos = hojeStr(); irPara("pedidos"); });
    $("alerta-silenciar").addEventListener("click", () => { pararSom(); $("alerta-pedido").hidden = true; });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { manterTelaAcesa(); recarregarProdutos(); } });
    if (MODO_DEMO) setInterval(() => { if (document.visibilityState === "visible" && ["inicio", "estoque", "vender"].includes(paginaAtual)) recarregarProdutos(); }, 30 * 1000);
}

// ─── LOGIN E INÍCIO ──────────────────────────────────────────────────────────
async function abrirApp() {
    $("tela-login").hidden = true;
    $("app").hidden = false;
    $("topo-data").textContent = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    Fotos.ligar(); // fotos dos produtos: só quando aparecem na tela
    // Se não carregar, NÃO abre vazio como se não houvesse pedidos: mostra a faixa e tenta de novo
    let espera = 20000;
    for (;;) {
        try { await carregarTudo(); faixaConexao(false); break; }
        catch (e) {
            console.error(e);
            faixaConexao(true, "⚠️ Não consegui carregar os pedidos e o estoque (internet ou limite do dia). Tentando de novo sozinho…");
            $("app").classList.add("sem-dados");
            await new Promise((r) => setTimeout(r, espera));
            espera = Math.min(espera * 2, 5 * 60 * 1000);
        }
    }
    $("app").classList.remove("sem-dados");
    // Deixa a folha do cardápio (o que o site lê) em dia com o que acabou de carregar
    if (produtos.length) agendarCardapio();
    // As arrumações automáticas antigas (salgados por item, Doces de pote, Congelados,
    // Lembranças de Natal) já rodaram em nov/2026 e foram DESLIGADAS: em 30/11 uma delas
    // rodou de novo e tirou produtos da categoria que a Dani tinha escolhido
    // (ex.: "Fatia de Torta fria" foi parar em Doces de pote). Não chamar mais.
    verificarPedidosNovos(); // marca os pedidos que já estavam lá (só os que chegarem depois tocam)
    if (alertaLigado && !prepararAudio()) $("faixa-som").hidden = false;
    manterTelaAcesa();
    irPara("inicio");
}

document.addEventListener("DOMContentLoaded", () => {
    $("campo-email").hidden = MODO_DEMO;
    $("login-dica").hidden = !MODO_DEMO;
    $("login-esqueci").hidden = MODO_DEMO;
    if (!MODO_DEMO) {
        $("login-texto").textContent = "Bem-vinda! Entre com seu e-mail e senha.";
        $("login-senha").removeAttribute("inputmode");
    }
    $("login-tf").href = `https://wa.me/${TF_SOLUTIONS_WHATSAPP}`;
    ligarEventos();
    ligarEventosAlerta();
    ligarEventosCategorias();
    // Botão "Voltar ao início" no topo de todas as telas (menos o Início)
    $$("section.pagina").forEach((s) => {
        if (s.id === "pg-inicio") return;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn-voltar";
        b.dataset.ir = "inicio";
        b.innerHTML = `<i class="fa-solid fa-arrow-left"></i> Voltar ao início`;
        s.prepend(b);
    });
    try { history.replaceState({ pagina: "inicio" }, "", location.pathname + location.search); } catch (e) { /* ignora */ }
    window.addEventListener("popstate", (e) => {
        if (janelaAberta) fecharJanela();
        if ($("app").hidden) return;
        irPara((e.state && e.state.pagina) || "inicio", false);
    });
    let jaAbriu = false;
    const erroLogin = (texto) => { $("login-erro").textContent = texto; $("login-erro").hidden = false; };
    const entrar = async () => {
        $("login-erro").hidden = true;
        try {
            await Dados.entrar($("login-email").value.trim(), $("login-senha").value);
            if (!jaAbriu) { jaAbriu = true; abrirApp(); }
        } catch (e) {
            if (e && e.code === "sem-acesso") erroLogin("Este e-mail não tem acesso ao painel. Fale com a TF Solutions.");
            else if (e && e.code === "auth/too-many-requests") erroLogin("Muitas tentativas. Espere alguns minutos e tente de novo.");
            else if (e && e.code === "auth/network-request-failed") erroLogin("Sem internet. Confira a conexão e tente de novo.");
            else erroLogin(MODO_DEMO ? "Senha incorreta. Tente de novo." : "E-mail ou senha incorretos. Tente de novo.");
            $("login-senha").select();
        }
    };
    $("login-entrar").addEventListener("click", entrar);
    $("login-senha").addEventListener("keydown", (e) => { if (e.key === "Enter") entrar(); });
    $("login-email").addEventListener("keydown", (e) => { if (e.key === "Enter") $("login-senha").focus(); });
    $("login-esqueci").addEventListener("click", async () => {
        const email = $("login-email").value.trim();
        if (!email) { erroLogin("Digite seu e-mail acima e toque de novo em \"Esqueci minha senha\"."); $("login-email").focus(); return; }
        try {
            await Dados.redefinirSenha(email);
            $("login-erro").hidden = true;
            avisar("Pronto! Enviamos um link para criar uma senha nova. Veja seu e-mail (e a caixa de spam).");
        } catch (e) {
            erroLogin("Não consegui enviar o e-mail. Confira se o e-mail está certo.");
        }
    });
    Dados.estaLogado((logado) => { if (logado && !jaAbriu) { jaAbriu = true; abrirApp(); } });
});
