// ═════════════════════════════════════════════════════════════════════════════
//  OLIMPO — Post do dia
//  A dona só atualiza o que tem hoje (estoque / "acabou") e o painel monta
//  sozinho a imagem para os grupos e o status do WhatsApp, com o texto e o link.
//  TF Solutions
// ═════════════════════════════════════════════════════════════════════════════

const POST_FORMATOS = {
    grupo: { w: 1080, h: 1350, maxPorImagem: 9, rotulo: "Grupos" },
    status: { w: 1080, h: 1920, maxPorImagem: 9, rotulo: "Status" },
};
const CHAVE_POST = "usina_post_dia";

let postFormato = "grupo";
let postFiltro = "todos";
let postMostrarPreco = true;
let postJuntarTamanhos = true; // junta no mesmo cartão o mesmo produto em tamanhos diferentes
let postMostrarEsgotados = false;
let postFora = new Set();        // produtos disponíveis que a dona tirou do post de hoje
let postEncDentro = new Set();   // produtos sob encomenda (ex.: Natal) que ela escolheu postar
let postTextoEditado = false;
let postModeloTexto = "lista"; // "lista" (com os produtos), "sobremesa" ou "cafe"
const POST_MODELOS = {
    sobremesa: "Consulte nosso catálogo para ver todas as opções de sobremesas 😋",
    cafe: "Consulte nosso catálogo para ver todas as opções para seu café ☕ 😋",
};
let postCanvases = [];
let postRenderId = 0;
let postListaAtual = [];
const postImagens = {};

// ─── Preferências do dia (só neste aparelho) ─────────────────────────────────
function postCarregarPreferencias() {
    try {
        const salvo = JSON.parse(localStorage.getItem(CHAVE_POST) || "null");
        if (!salvo) return;
        if (salvo.dia === hojeStr()) { postFora = new Set(salvo.fora || []); postEncDentro = new Set(salvo.encomendas || []); }
        if (salvo.formato && POST_FORMATOS[salvo.formato]) postFormato = salvo.formato;
        if (typeof salvo.preco === "boolean") postMostrarPreco = salvo.preco;
        if (typeof salvo.esgotados === "boolean") postMostrarEsgotados = salvo.esgotados;
        if (typeof salvo.juntar === "boolean") postJuntarTamanhos = salvo.juntar;
        if (["lista", "sobremesa", "cafe"].includes(salvo.modeloTexto)) postModeloTexto = salvo.modeloTexto;
        if (typeof salvo.frase === "string") $("post-frase").value = salvo.frase;
    } catch (e) { /* navegador sem armazenamento: segue com o padrão */ }
}
function postSalvarPreferencias() {
    try {
        localStorage.setItem(CHAVE_POST, JSON.stringify({
            dia: hojeStr(), fora: [...postFora], encomendas: [...postEncDentro], formato: postFormato,
            preco: postMostrarPreco, esgotados: postMostrarEsgotados, juntar: postJuntarTamanhos, modeloTexto: postModeloTexto, frase: $("post-frase").value,
        }));
    } catch (e) { /* ignora */ }
}

// ─── Regras de disponibilidade ───────────────────────────────────────────────
const postTemHoje = (p) => p.ativo !== false && p.disponibilidade !== "encomenda" && (!controlaEstoque(p) || Number(p.estoque) > 0);
const postEsgotado = (p) => p.ativo !== false && controlaEstoque(p) && Number(p.estoque) <= 0;
const postUltimas = (p) => controlaEstoque(p) && Number(p.estoque) > 0 && Number(p.estoque) <= Number(p.estoqueMinimo ?? 2);
// Sob encomenda (ex.: Especiais de Natal): não é "pronta entrega", mas ela pode escolher postar
const postEncomenda = (p) => p.ativo !== false && p.disponibilidade === "encomenda";
const postSelecionavel = (p) => postTemHoje(p) || postEncomenda(p);
const postNoPost = (p) => postTemHoje(p) ? !postFora.has(p.id) : (postEncomenda(p) && postEncDentro.has(p.id));
const postMarcar = (p, marcar) => {
    if (postTemHoje(p)) { if (marcar) postFora.delete(p.id); else postFora.add(p.id); }
    else if (postEncomenda(p)) { if (marcar) postEncDentro.add(p.id); else postEncDentro.delete(p.id); }
};

// Ordem: a que a Dani arrumou (salva nos ajustes, vale em qualquer aparelho);
// quem não está nela vai depois, na ordem das categorias.
function postOrdenarPadrao(lista) {
    const ordemCat = Object.fromEntries(categorias.map((c, i) => [c.id, i]));
    return [...lista].sort((a, b) => (ordemCat[a.categoria] ?? 99) - (ordemCat[b.categoria] ?? 99) || a.id - b.id);
}
function postOrdenar(lista) {
    const salva = Array.isArray(config.postOrdem) ? config.postOrdem.map(Number) : [];
    const pos = new Map(salva.map((id, i) => [id, i]));
    const padrao = new Map(postOrdenarPadrao(lista).map((p, i) => [p.id, i]));
    return [...lista].sort((a, b) => (pos.has(a.id) ? pos.get(a.id) : 1e4 + padrao.get(a.id)) - (pos.has(b.id) ? pos.get(b.id) : 1e4 + padrao.get(b.id)));
}
// ─── Tamanhos no mesmo cartão ────────────────────────────────────────────────
// 1) Produto com tamanhos (até 3, preços diferentes): mostra "Média R$ 45 · Grande R$ 90".
// 2) Mesmo produto cadastrado separado por tamanho ("Torta X média" e "Torta X família",
//    na mesma categoria): no post vira um cartão só, com a foto do primeiro e os dois valores.
const POST_TAM_RE = /\s*\b(pequen[oa]|m[eé]di[oa]|grande|fam[ií]lia|individual|mini|meia)\b\s*/i;
const postSemAcento = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function postTamanhoDoNome(nome) {
    const m = String(nome || "").match(POST_TAM_RE);
    if (!m) return null;
    const rot = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
    return { rotulo: rot, base: String(nome).replace(POST_TAM_RE, " ").replace(/\s+/g, " ").trim() };
}
// Peso no post: só nos produtos em que a Dani ligou "Mostrar o peso no post" (p.postPeso)
const postPesoDe = (p, i) => (p && p.postPeso ? (i == null ? pesoResumo(p) : pesoDe(p, i)) : "");
const postRotulo = (v) => v.peso ? `${v.rotulo} · ${v.peso}` : v.rotulo;
function postListaPrecos(p) {
    if (Array.isArray(p._variantes)) return p._variantes;
    const tams = tamanhosDe(p);
    if (tams.length < 2 || tams.length > 3) return null;
    if (new Set(tams.map((t) => Number(t.preco))).size < 2) return null;
    return tams.map((t, i) => ({ rotulo: t.nome, preco: Number(t.preco), peso: postPesoDe(p, i) }));
}
function postJuntar(lista) {
    if (!postJuntarTamanhos) return lista;
    const grupos = new Map();
    const chave = (p, base) => `${p.categoria}|${postSemAcento(base).replace(/\s+/g, " ").trim()}`;
    lista.forEach((p) => {
        const t = postTamanhoDoNome(p.nome);
        if (!t) return;
        const k = chave(p, t.base);
        if (!grupos.has(k)) grupos.set(k, []);
        grupos.get(k).push({ p, t });
    });
    // Produto sem o tamanho no nome (ex.: "Bolo de chocolate…" R$ 12,50) junto com o mesmo bolo
    // com tamanho ("Bolo Médio de chocolate…" R$ 18): entra como o tamanho menor (Pequeno/Pequena)
    lista.forEach((p) => {
        if (postTamanhoDoNome(p.nome) || tamanhosDe(p).length > 1) return;
        const g = grupos.get(chave(p, p.nome));
        if (!g || g.some((x) => !x.t.rotulo) || precoBase(p) >= Math.min(...g.map((x) => precoBase(x.p)))) return;
        const fem = /a$/i.test(g[0].t.rotulo);
        g.push({ p, t: { rotulo: fem ? "Pequena" : "Pequeno", base: p.nome.replace(/\s+/g, " ").trim() } });
    });
    const juntos = new Map(); // id do primeiro → cartão junto
    const sumir = new Set();
    grupos.forEach((g) => {
        if (g.length < 2) return;
        const ordem = [...g].sort((a, b) => precoBase(a.p) - precoBase(b.p));
        const prim = g.find((x) => lista.indexOf(x.p) === Math.min(...g.map((y) => lista.indexOf(y.p)))).p;
        juntos.set(prim.id, { ...prim, nome: g[0].t.base, _variantes: ordem.map(({ p, t }) => ({ rotulo: t.rotulo, preco: precoBase(p), peso: postPesoDe(p) })), _ids: g.map((x) => x.p.id) });
        g.filter((x) => x.p !== prim).forEach((x) => sumir.add(x.p.id));
    });
    return lista.filter((p) => !sumir.has(p.id)).map((p) => juntos.get(p.id) || p);
}

function postItens() {
    const disponiveis = postJuntar(postOrdenar(produtos.filter(postNoPost))).map((p) => ({ p, esgotado: false }));
    const esgotados = postMostrarEsgotados ? postOrdenar(produtos.filter(postEsgotado)).map((p) => ({ p, esgotado: true })) : [];
    return [...disponiveis, ...esgotados];
}

function postLinkCatalogo() {
    if (config.linkCatalogo) return config.linkCatalogo;
    try { return new URL("index.html", location.href).href.replace(/index\.html$/, ""); }
    catch (e) { return ""; }
}
const postDataExtenso = () => {
    const t = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    return t.charAt(0).toUpperCase() + t.slice(1);
};
const postPrecoTexto = (p) => {
    const lista = postListaPrecos(p);
    if (lista) return lista.map((v) => `${v.rotulo}${v.peso ? ` (aprox. ${v.peso})` : ""} ${formatarMoeda(v.preco)}`).join(" | ");
    return (tamanhosDe(p).length > 1 ? "a partir de " : "") + formatarMoeda(precoBase(p));
};

// ─── Tela ────────────────────────────────────────────────────────────────────
function renderPost() {
    $$("#post-filtro button").forEach((b) => b.classList.toggle("ativo", b.dataset.filtro === postFiltro));
    $$("#post-formato button").forEach((b) => b.classList.toggle("ativo", b.dataset.formato === postFormato));
    $("post-preco").checked = postMostrarPreco;
    $("post-juntar").checked = postJuntarTamanhos;
    $$("#post-modelo-texto button").forEach((x) => x.classList.toggle("ativo", x.dataset.modelo === postModeloTexto));
    $("post-esgotados").checked = postMostrarEsgotados;
    if (document.activeElement !== $("post-link")) $("post-link").value = config.linkCatalogo || "";
    $("post-link").placeholder = postLinkCatalogo() || "https://...";

    const total = produtos.filter(postNoPost).length;
    $("post-contagem").textContent = total === 1 ? "1 produto no post" : `${total} produtos no post`;
    $("post-ir-qtd").textContent = $("post-contagem").textContent;

    let lista = produtos.filter((p) => p.ativo !== false);
    if (postFiltro === "post") lista = lista.filter(postNoPost);
    if (postFiltro === "esgotados") lista = lista.filter(postEsgotado);
    if (postFiltro === "encomenda") lista = lista.filter(postEncomenda);
    postListaAtual = lista;
    // Caixinha "marcar todos": vale para o que está aparecendo na lista agora
    const marcaveis = lista.filter(postSelecionavel);
    const marcados = marcaveis.filter(postNoPost).length;
    const cx = $("post-marcar-todos");
    cx.disabled = !marcaveis.length;
    cx.checked = marcaveis.length > 0 && marcados === marcaveis.length;
    cx.indeterminate = marcados > 0 && marcados < marcaveis.length;
    $("post-marcar-todos-texto").textContent = postFiltro === "encomenda" ? "Marcar todas as encomendas" : postFiltro === "post" ? "Marcar todos" : "Marcar todos";

    const grupos = categorias.map((c) => ({ c, itens: lista.filter((p) => p.categoria === c.id) })).filter((g) => g.itens.length);
    const semCat = lista.filter((p) => !categorias.some((c) => c.id === p.categoria));
    if (semCat.length) grupos.push({ c: { nome: "Outros" }, itens: semCat });

    $("post-lista").innerHTML = grupos.length ? grupos.map((g) => `
        <p class="dia-cabecalho"><span>${escaparHtml(g.c.nome)}</span><span>${g.itens.filter(postNoPost).length}/${g.itens.length}</span></p>
        ${g.itens.map((p) => {
        const est = controlaEstoque(p);
        const tem = postTemHoje(p);
        const noPost = postNoPost(p);
        const status = p.disponibilidade === "encomenda" ? `<span class="pilula encomenda">Encomenda</span>`
            : !tem ? `<span class="pilula acabou">Esgotado</span>`
                : postUltimas(p) ? `<span class="pilula pouco">Últimas</span>` : "";
        return `
            <div class="post-linha${noPost ? " no-post" : ""}${!postSelecionavel(p) ? " sem" : ""}">
                <button class="post-marcar" data-post-marcar="${p.id}" aria-pressed="${noPost}" aria-label="${noPost ? "Tirar do post" : "Colocar no post"}: ${escaparHtml(p.nome)}">
                    <span class="post-check"><i class="fa-solid fa-check"></i></span>
                    <img ${Fotos.attr(p)} alt="" loading="lazy">
                    <span class="post-info">
                        <span class="nome">${escaparHtml(p.nome)}</span>
                        <span class="detalhes"><span class="preco">${postPrecoTexto(p)}</span>${status}</span>
                    </span>
                </button>
                <div class="post-controle">
                    <button class="btn btn-claro post-ajustar${p.postEnquadre || p.postFoto || p.postFotoV ? " ajustada" : ""}" data-post-foto="${p.id}" aria-label="Ajustar a foto no post: ${escaparHtml(p.nome)}"><i class="fa-solid fa-crop-simple"></i> Foto</button>
                    ${noPost ? `<button class="btn btn-claro post-ajustar${p.postPeso ? " ajustada" : ""}" data-post-peso="${p.id}" aria-label="Peso e preço de hoje: ${escaparHtml(p.nome)}"><i class="fa-solid fa-weight-scale"></i> ${p.postPeso && postPesoDe(p) ? escaparHtml(postPesoDe(p)) : "Peso"}</button>` : ""}
                    ${est ? `<div class="contador">
                        <button data-estoque="${p.id}" data-delta="-1" aria-label="Tirar um">−</button>
                        <span>${p.estoque}</span>
                        <button data-estoque="${p.id}" data-delta="1" class="mais" aria-label="Pôr mais um">+</button>
                    </div>
                    ${tem ? `<button class="btn btn-claro post-acabou" data-post-acabou="${p.id}">Acabou</button>` : ""}` : ""}
                </div>
            </div>`;
    }).join("")}`).join("") : `<div class="bloco"><p class="vazio">${postFiltro === "esgotados" ? "Nada esgotado. 🎉" : "Nenhum produto aqui."}</p></div>`;

    postAtualizarTexto();
    postDesenharLogo();
}

let postTimer = null;
function postDesenharLogo() {
    clearTimeout(postTimer);
    postTimer = setTimeout(postDesenhar, 120);
}

// ─── Texto da mensagem ───────────────────────────────────────────────────────
// Texto curto (Sobremesa / Café): só a chamada para o catálogo, sem a lista de produtos
// Linhas automáticas do fim do post: período só retirada (nos dias antes) e a dica da 1ª tele-entrega
function postLinhasExtras() {
    const l = [];
    if (postAvisarPeriodo(config)) l.push(`${periodoSoRetirada(config).icone} *${textoPeriodoSoRetirada(config)}*`);
    const segunda = valorSegundaTele(config);
    if (segunda > 0 && !postAvisarPeriodo(config) && !noPeriodoSoRetirada(config)) l.push("💡 A 1ª tele do dia é grátis: junte tudo num pedido só!");
    return l;
}
function postMontarTextoModelo(modelo) {
    const nomeLoja = config.nomeLoja || "Usina dos Assados";
    const linhas = [`✨ *${nomeLoja} — ${$("post-frase").value.trim() || "Disponível hoje"}* ✨`, "", POST_MODELOS[modelo], ""];
    const aviso = avisoDoDia(config);
    if (aviso) linhas.push(choveHoje(config) || /^\p{Extended_Pictographic}/u.test(aviso) ? aviso : `🛵 ${aviso}`, "");
    postLinhasExtras().forEach((l) => linhas.push(l, ""));
    linhas.push(`👉 *Faça seu pedido pelo catálogo:*`, postLinkCatalogo() || "(link do catálogo)");
    linhas.push("", "✅ Abre direto no navegador: *não precisa baixar nada*", "🔒 *Nenhum pagamento é feito pelo link*: é só escolher, colocar no carrinho e dizer como vai pagar. O pedido chega prontinho no meu WhatsApp e você paga direto pra mim 💛");
    return linhas.join("\n");
}
function postMontarTexto() {
    if (POST_MODELOS[postModeloTexto]) return postMontarTextoModelo(postModeloTexto);
    const itens = postJuntar(postOrdenar(produtos.filter(postNoPost)));
    const nomeLoja = config.nomeLoja || "Usina dos Assados";
    // Sem data: a Dani monta o post na véspera e posta no dia seguinte
    const linhas = [`✨ *${nomeLoja} — ${$("post-frase").value.trim() || "Disponível hoje"}* ✨`, ""];
    if (!itens.length) linhas.push("Hoje estamos sem produtos a pronta entrega. Faça sua encomenda! 💛", "");
    categorias.concat([{ id: null, nome: "Outros" }]).forEach((c) => {
        const daCat = itens.filter((p) => c.id === null ? !categorias.some((x) => x.id === p.categoria) : p.categoria === c.id);
        if (!daCat.length) return;
        linhas.push(`*${c.nome}*`);
        daCat.forEach((p) => {
            const dieta = (Array.isArray(p.tags) ? p.tags : []).map((t) => String(t).toLowerCase());
            const pesoTxt = !postListaPrecos(p) && postPesoDe(p) ? ` (aprox. ${postPesoDe(p)})` : "";
            linhas.push(`▫️ ${p.nome}${pesoTxt}${dieta.length ? ` 🌱 _${dieta.join(" · ")}_` : ""}${postMostrarPreco ? ` — ${postPrecoTexto(p)}` : ""}${mostrarUltimas(config) && postUltimas(p) ? " _(últimas!)_" : ""}`);
        });
        linhas.push("");
    });
    if (postMostrarEsgotados) {
        const esg = postOrdenar(produtos.filter(postEsgotado));
        if (esg.length) linhas.push(`❌ Já esgotou: ${esg.map((p) => p.nome).join(", ")}`, "");
    }
    if (itens.some(postEncomenda) && config.natalAviso) linhas.push(`🎄 ${config.natalAviso}`);
    const aviso = avisoDoDia(config);
    if (aviso) linhas.push(choveHoje(config) || /^\p{Extended_Pictographic}/u.test(aviso) ? aviso : `🛵 ${aviso}`);
    postLinhasExtras().forEach((l) => linhas.push(l));
    const link = postLinkCatalogo();
    linhas.push(`👉 *Faça seu pedido pelo catálogo:*`, link || "(link do catálogo)");
    linhas.push("", "✅ Abre direto no navegador: *não precisa baixar nada*", "🔒 *Nenhum pagamento é feito pelo link*: é só escolher, colocar no carrinho e dizer como vai pagar. O pedido chega prontinho no meu WhatsApp e você paga direto pra mim 💛");
    return linhas.join("\n");
}
function postAtualizarTexto() {
    if (!postTextoEditado) $("post-texto").value = postMontarTexto();
}

// ─── Desenho da imagem (canvas) ──────────────────────────────────────────────
function postCarregarImagem(src) {
    if (!src) return Promise.resolve(null);
    if (postImagens[src]) return postImagens[src];
    postImagens[src] = new Promise((ok) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = () => ok(null);
        img.src = src;
    });
    return postImagens[src];
}

function postRetangulo(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}
function postImagemCobrindo(ctx, img, x, y, w, h) {
    const escala = Math.max(w / img.width, h / img.height);
    const sw = w / escala, sh = h / escala;
    ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}
// Enquadramento escolhido pela Dani: x/y = centro (0 a 1) e zoom (1 = cobre a área toda)
// Foto usada no desenho do post: a trocada só para o post, senão a original (foto separada)
const postFotoDe = (p) => Fotos.post(p);
const postTamCartao = {};
function postRecorte(img, w, h, enq) {
    const zoom = Math.min(4, Math.max(1, Number(enq?.zoom) || 1));
    const escala = Math.max(w / img.width, h / img.height) * zoom;
    const sw = w / escala, sh = h / escala;
    const cx = Math.min(1 - sw / 2 / img.width, Math.max(sw / 2 / img.width, Number(enq?.x ?? 0.5)));
    const cy = Math.min(1 - sh / 2 / img.height, Math.max(sh / 2 / img.height, Number(enq?.y ?? 0.5)));
    return { escala, sw, sh, cx, cy, zoom };
}
function postImagemEnquadrada(ctx, img, x, y, w, h, enq) {
    const r = postRecorte(img, w, h, enq);
    ctx.drawImage(img, r.cx * img.width - r.sw / 2, r.cy * img.height - r.sh / 2, r.sw, r.sh, x, y, w, h);
}
// Para fotos marcadas "Foto inteira": fundo desfocado + a arte toda no centro, sem cortar o preço e a escrita
function postImagemInteira(ctx, img, x, y, w, h) {
    const borrao = Math.round(Math.max(w, h) / 22), folga = borrao * 3; // folga evita borda escura do desfoque
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.filter = `blur(${borrao}px) brightness(.85)`;
    postImagemCobrindo(ctx, img, x - folga, y - folga, w + folga * 2, h + folga * 2);
    ctx.restore();
    const cabe = Math.min(w / img.width, h / img.height);
    const iw = img.width * cabe, ih = img.height * cabe;
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}
function postQuebrarTexto(ctx, texto, larguraMax, maxLinhas) {
    const palavras = texto.split(/\s+/);
    const linhas = [];
    let atual = "";
    for (const pal of palavras) {
        const teste = atual ? atual + " " + pal : pal;
        if (ctx.measureText(teste).width <= larguraMax || !atual) atual = teste;
        else { linhas.push(atual); atual = pal; }
    }
    if (atual) linhas.push(atual);
    if (linhas.length > maxLinhas) {
        const cortadas = linhas.slice(0, maxLinhas);
        let ultima = cortadas[maxLinhas - 1];
        while (ctx.measureText(ultima + "…").width > larguraMax && ultima.length > 1) ultima = ultima.slice(0, -1);
        cortadas[maxLinhas - 1] = ultima.trimEnd() + "…";
        return cortadas;
    }
    return linhas;
}
function postDourado(ctx, y0, y1) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, "#f5dc8e");
    g.addColorStop(0.5, "#e2b54f");
    g.addColorStop(1, "#b9852a");
    return g;
}

async function postDesenhar() {
    const id = ++postRenderId;
    const fmt = POST_FORMATOS[postFormato];
    const itens = postItens();
    const paginas = [];
    for (let i = 0; i < Math.max(itens.length, 1); i += fmt.maxPorImagem) paginas.push(itens.slice(i, i + fmt.maxPorImagem));

    try {
        await Promise.all([
            document.fonts.load('700 60px "Alfa Slab One"'), document.fonts.load('800 30px "Nunito"'),
            document.fonts.load('600 30px "Nunito"'), document.fonts.load('700 30px "Nunito"'),
        ]);
    } catch (e) { /* segue com a fonte que tiver */ }
    const [logo, ...fotos] = await Promise.all([postCarregarImagem(await siteImg(config, "logo")), ...itens.map(async (x) => postCarregarImagem(await postFotoDe(x.p)))]);
    if (id !== postRenderId) return; // já pediram outro desenho
    const fotoDe = new Map(itens.map((x, i) => [x.p.id, fotos[i]]));

    postCanvases = paginas.map((pag, n) => {
        const cv = document.createElement("canvas");
        cv.width = fmt.w; cv.height = fmt.h;
        postDesenharPagina(cv.getContext("2d"), fmt, pag, fotoDe, logo, n, paginas.length);
        return cv;
    });

    const area = $("post-previa");
    area.innerHTML = "";
    postCanvases.forEach((cv, n) => {
        const caixa = document.createElement("figure");
        caixa.className = "post-previa-item formato-" + postFormato;
        caixa.appendChild(cv);
        if (postCanvases.length > 1) {
            const leg = document.createElement("figcaption");
            leg.textContent = `Imagem ${n + 1} de ${postCanvases.length}`;
            caixa.appendChild(leg);
        }
        area.appendChild(caixa);
    });
    $("post-aviso-paginas").hidden = postCanvases.length < 2;
    $("post-aviso-paginas").textContent = `Como são muitos produtos, o painel separou em ${postCanvases.length} imagens (até ${fmt.maxPorImagem} por imagem). Todas vão juntas ao compartilhar.`;
}

function postDesenharPagina(ctx, fmt, itens, fotoDe, logo, nPagina, totalPaginas) {
    const W = fmt.w, H = fmt.h;
    const status = postFormato === "status";

    // Fundo
    const fundo = ctx.createRadialGradient(W / 2, H * 0.32, 80, W / 2, H * 0.5, H * 0.85);
    fundo.addColorStop(0, "#33261f");
    fundo.addColorStop(1, "#120d0a");
    ctx.fillStyle = fundo;
    ctx.fillRect(0, 0, W, H);
    // Moldura dourada
    ctx.strokeStyle = "rgba(226, 181, 79, .55)";
    ctx.lineWidth = 3;
    postRetangulo(ctx, 26, 26, W - 52, H - 52, 30);
    ctx.stroke();
    ctx.strokeStyle = "rgba(226, 181, 79, .2)";
    ctx.lineWidth = 1.5;
    postRetangulo(ctx, 38, 38, W - 76, H - 76, 24);
    ctx.stroke();

    // Cabeçalho compacto: logo ao lado do título (sobra mais espaço para as fotos)
    const frase = ($("post-frase").value.trim() || "Disponível hoje").toUpperCase();
    // Sem data (o post é montado na véspera): embaixo do título vai o nome da loja
    const sub = (config.nomeLoja || "Usina dos Assados") + (totalPaginas > 1 ? `  ·  ${nPagina + 1}/${totalPaginas}` : "");
    const yCab = status ? 130 : 58;
    const tamLogo = status ? 132 : 104;
    const tamSub = status ? 32 : 27;
    let tamTitulo = status ? 60 : 52;
    const larguraLivre = W - 150 - tamLogo - 26;
    ctx.font = `700 ${tamTitulo}px "Alfa Slab One", Georgia, serif`;
    while (ctx.measureText(frase).width > larguraLivre && tamTitulo > 30) { tamTitulo -= 2; ctx.font = `700 ${tamTitulo}px "Alfa Slab One", Georgia, serif`; }
    const larguraTitulo = ctx.measureText(frase).width;
    ctx.font = `600 ${tamSub}px "Nunito", sans-serif`;
    const larguraSub = ctx.measureText(sub).width;
    const larguraBloco = tamLogo + 26 + Math.max(larguraTitulo, larguraSub);
    const xLogo = (W - larguraBloco) / 2, xTexto = xLogo + tamLogo + 26;
    if (logo) {
        ctx.save();
        ctx.shadowColor = "rgba(226, 181, 79, .35)";
        ctx.shadowBlur = 24;
        ctx.drawImage(logo, xLogo, yCab, tamLogo, tamLogo);
        ctx.restore();
    }
    const yTitulo = yCab + tamLogo / 2 + tamTitulo * 0.18;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `700 ${tamTitulo}px "Alfa Slab One", Georgia, serif`;
    ctx.fillStyle = postDourado(ctx, yTitulo - tamTitulo, yTitulo);
    ctx.fillText(frase, xTexto, yTitulo);
    ctx.font = `600 ${tamSub}px "Nunito", sans-serif`;
    ctx.fillStyle = "#f2e7d3";
    ctx.fillText(sub, xTexto, yTitulo + tamSub * 1.45);
    ctx.textAlign = "center";
    let y = yCab + tamLogo;

    // Rodapé (calcula primeiro, de baixo para cima, para saber o espaço da grade)
    const tamAviso = status ? 27 : 22, passoAviso = status ? 36 : 29;
    ctx.font = `700 ${tamAviso}px "Nunito", sans-serif`;
    const avisoPost = postAvisarPeriodo(config) ? textoPeriodoCurto(config) : avisoDoDia(config);
    const linhasAviso = avisoPost ? postQuebrarTexto(ctx, avisoPost, W - 180, 2) : [];
    const tamBotao = status ? 38 : 31;
    const alturaBotao = tamBotao * 1.95;
    const margemBaixo = status ? 170 : 62;   // no status, o WhatsApp cobre a parte de baixo
    const alturaRodape = (linhasAviso.length ? linhasAviso.length * passoAviso + 12 : 0) + alturaBotao + (status ? 56 : 0) + margemBaixo;
    const topoRodape = H - alturaRodape;
    const topoGrade = y + (status ? 40 : 26);
    const baseGrade = topoRodape - (status ? 26 : 14);

    // Grade de produtos
    const n = itens.length;
    if (!n) {
        ctx.font = `700 ${status ? 46 : 40}px "Nunito", sans-serif`;
        ctx.fillStyle = "#f2e7d3";
        ctx.fillText("Hoje só sob encomenda!", W / 2, (topoGrade + baseGrade) / 2);
        ctx.font = `600 ${status ? 32 : 28}px "Nunito", sans-serif`;
        ctx.fillStyle = "rgba(242, 231, 211, .7)";
        ctx.fillText("Peça pelo catálogo e combine a data", W / 2, (topoGrade + baseGrade) / 2 + 52);
    } else {
        // No status (imagem alta) até 6 produtos ficam em 2 colunas: fotos bem maiores
        const cols = n === 1 ? 1 : n <= 4 || (status && n <= 6) ? 2 : 3;
        const linhas = Math.ceil(n / cols);
        const margem = 56, gap = status ? 20 : 16;
        const larguraCartao = Math.min((W - margem * 2 - gap * (cols - 1)) / cols, cols === 1 ? 620 : 9999);
        const alturaDisp = (baseGrade - topoGrade - gap * (linhas - 1)) / linhas;
        const alturaCartao = Math.min(alturaDisp, larguraCartao * (cols === 1 ? 1.15 : status ? 1.75 : 1.45));
        const alturaTotal = alturaCartao * linhas + gap * (linhas - 1);
        let yCartao = topoGrade + (baseGrade - topoGrade - alturaTotal) / 2;

        // O preço vai numa etiqueta em cima da foto; embaixo fica só o nome (até 2 linhas)
        const tamNome = Math.max(21, Math.min(34, larguraCartao * 0.072));
        const tamPreco = Math.max(24, Math.min(40, larguraCartao * 0.085));
        const alturaTexto = tamNome * 2.75;

        for (let l = 0; l < linhas; l++) {
            const daLinha = itens.slice(l * cols, l * cols + cols);
            const larguraLinha = daLinha.length * larguraCartao + (daLinha.length - 1) * gap;
            let xCartao = (W - larguraLinha) / 2;
            daLinha.forEach(({ p, esgotado }) => {
                postTamCartao[p.id] = { w: larguraCartao, h: alturaCartao, alturaTexto, tamNome, tamPreco };
                postDesenharCartao(ctx, p, esgotado, fotoDe.get(p.id), xCartao, yCartao, larguraCartao, alturaCartao, alturaTexto, tamNome, tamPreco);
                xCartao += larguraCartao + gap;
            });
            yCartao += alturaCartao + gap;
        }
    }

    // Rodapé: aviso + chamada para o link
    let yr = topoRodape;
    ctx.textAlign = "center";
    if (linhasAviso.length) {
        ctx.font = `700 ${tamAviso}px "Nunito", sans-serif`;
        ctx.fillStyle = "#f2e7d3";
        linhasAviso.forEach((t) => { ctx.fillText(t, W / 2, yr + tamAviso); yr += passoAviso; });
        yr += 12;
    }
    ctx.font = `800 ${tamBotao}px "Nunito", sans-serif`;
    const textoBotao = "PEÇA PELO LINK DO CATÁLOGO";
    const larguraBotao = Math.min(W - 140, ctx.measureText(textoBotao).width + 120);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
    ctx.fillStyle = postDourado(ctx, yr, yr + alturaBotao);
    postRetangulo(ctx, (W - larguraBotao) / 2, yr, larguraBotao, alturaBotao, alturaBotao / 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#1c1512";
    ctx.textBaseline = "middle";
    ctx.fillText(textoBotao, W / 2, yr + alturaBotao / 2 + 2);
    ctx.textBaseline = "alphabetic";
    if (status) {
        yr += alturaBotao + 50;
        ctx.font = `600 28px "Nunito", sans-serif`;
        ctx.fillStyle = "rgba(242, 231, 211, .78)";
        ctx.fillText("O link está na mensagem 👇", W / 2, yr);
    }
}

function postDesenharCartao(ctx, p, esgotado, foto, x, y, w, h, alturaTexto, tamNome, tamPreco) {
    const r = 22;
    // Sombra + cartão
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
    ctx.fillStyle = "#faf5ec";
    postRetangulo(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.restore();

    // Foto
    const alturaFoto = Math.max(60, h - alturaTexto);
    ctx.save();
    postRetangulo(ctx, x, y, w, h, r);
    ctx.clip();
    if (foto && p.postEnquadre) postImagemEnquadrada(ctx, foto, x, y, w, alturaFoto, p.postEnquadre);
    else if (foto && p.fotoInteira) postImagemInteira(ctx, foto, x, y, w, alturaFoto);
    else if (foto) postImagemCobrindo(ctx, foto, x, y, w, alturaFoto);
    else {
        ctx.fillStyle = "#e9dcc3";
        ctx.fillRect(x, y, w, alturaFoto);
        ctx.fillStyle = "#c9972e";
        ctx.font = `700 ${Math.round(alturaFoto * 0.32)}px "Alfa Slab One", serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("O", x + w / 2, y + alturaFoto / 2);
        ctx.textBaseline = "alphabetic";
    }
    // Filete dourado entre foto e texto
    ctx.fillStyle = "#c9972e";
    ctx.fillRect(x, y + alturaFoto - 3, w, 3);
    ctx.restore();

    // Nome
    ctx.textAlign = "center";
    ctx.font = `800 ${tamNome}px "Nunito", sans-serif`;
    ctx.fillStyle = "#2b211c";
    const linhas = postQuebrarTexto(ctx, p.nome, w - 24, 2);
    const blocoTexto = linhas.length * tamNome * 1.16;
    let ty = y + alturaFoto + (h - alturaFoto - blocoTexto) / 2 + tamNome * 0.92;
    linhas.forEach((t) => { ctx.fillText(t, x + w / 2, ty); ty += tamNome * 1.16; });

    // Preço: etiqueta escura com valor dourado no canto de baixo da foto
    const listaPrecos = postMostrarPreco && !esgotado ? postListaPrecos(p) : null;
    if (listaPrecos) {
        // Etiqueta com um preço por linha: "Média  R$ 39" / "Família  R$ 80"
        // Etiqueta compacta (com 2 ou 3 tamanhos e peso ela tampava a foto)
        const tp = tamPreco * 0.62, tr = tamPreco * 0.47, lh = tp * 1.18;
        ctx.font = `800 ${tr}px "Nunito", sans-serif`;
        const lr = Math.max(...listaPrecos.map((v) => ctx.measureText(postRotulo(v)).width));
        ctx.font = `800 ${tp}px "Nunito", sans-serif`;
        const lv = Math.max(...listaPrecos.map((v) => ctx.measureText(formatarMoeda(v.preco)).width));
        const pw = Math.min(w - 12, lr + lv + tp * 1.45), ph = lh * listaPrecos.length + tp * 0.35;
        const px = x + w - pw - 6, py = y + alturaFoto - ph - 6;
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
        ctx.fillStyle = "rgba(28, 21, 18, .9)";
        postRetangulo(ctx, px, py, pw, ph, Math.min(ph / 2, tp * 0.8));
        ctx.fill();
        ctx.restore();
        ctx.textBaseline = "middle";
        listaPrecos.forEach((v, i) => {
            const cy = py + tp * 0.175 + lh * (i + 0.5) + 1;
            ctx.textAlign = "left"; ctx.font = `800 ${tr}px "Nunito", sans-serif`; ctx.fillStyle = "#f2e7d3";
            ctx.fillText(postRotulo(v), px + tp * 0.4, cy);
            ctx.textAlign = "right"; ctx.font = `800 ${tp}px "Nunito", sans-serif`; ctx.fillStyle = "#e9c66b";
            ctx.fillText(formatarMoeda(v.preco), px + pw - tp * 0.4, cy);
        });
        ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    } else if (postMostrarPreco && !esgotado) {
        const multi = tamanhosDe(p).length > 1;
        const valor = formatarMoeda(precoBase(p));
        const pre = multi ? "a partir de " : "";
        const tamPre = tamPreco * 0.55;
        ctx.font = `800 ${tamPre}px "Nunito", sans-serif`;
        const lp = pre ? ctx.measureText(pre).width : 0;
        ctx.font = `800 ${tamPreco}px "Nunito", sans-serif`;
        const lv = ctx.measureText(valor).width;
        const pesoCard = postPesoDe(p);
        const tamPeso = tamPreco * 0.62;
        ctx.font = `800 ${tamPeso}px "Nunito", sans-serif`;
        const lPeso = pesoCard ? ctx.measureText(`aprox. ${pesoCard}`).width : 0;
        const extra = pesoCard ? tamPeso * 1.25 : 0;
        const ph = tamPreco * 1.5 + extra, pw = Math.max(lp + lv, lPeso) + tamPreco * 0.9;
        const px = x + w - pw - 10, py = y + alturaFoto - ph - 12;
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,.4)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
        ctx.fillStyle = "rgba(28, 21, 18, .9)";
        postRetangulo(ctx, px, py, pw, ph, ph / 2);
        ctx.fill();
        ctx.restore();
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        if (pesoCard) {
            ctx.font = `800 ${tamPeso}px "Nunito", sans-serif`;
            ctx.fillStyle = "#f2e7d3";
            ctx.textAlign = "center";
            ctx.fillText(`aprox. ${pesoCard}`, px + pw / 2, py + tamPreco * 0.25 + tamPeso * 0.75);
            ctx.textAlign = "left";
        }
        const vy = py + extra + (ph - extra) / 2 + 2;
        let tx = px + (pw - lp - lv) / 2;
        if (pre) {
            ctx.font = `800 ${tamPre}px "Nunito", sans-serif`;
            ctx.fillStyle = "#f2e7d3";
            ctx.fillText(pre, tx, vy);
            tx += lp;
        }
        ctx.font = `800 ${tamPreco}px "Nunito", sans-serif`;
        ctx.fillStyle = "#e9c66b";
        ctx.fillText(valor, tx, vy);
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
    }

    // Selos
    const tags = Array.isArray(p.tags) ? p.tags : [];
    const tamSelo = Math.max(17, tamNome * 0.66);
    let seloEsq = "";
    if (!esgotado && postEncomenda(p)) { seloEsq = "ENCOMENDE"; postSelo(ctx, seloEsq, x + 14, y + 14, tamSelo, "#8a1c24", "#f6dd96"); }
    else if (!esgotado && mostrarUltimas(config) && postUltimas(p)) { seloEsq = "ÚLTIMAS!"; postSelo(ctx, seloEsq, x + 14, y + 14, tamSelo, "#b8392a", "#fff"); }
    else if (!esgotado && p.destaque) { seloEsq = "MAIS PEDIDO"; postSelo(ctx, seloEsq, x + 14, y + 14, tamSelo, "#1c1512", "#e9c66b"); }
    // Sem glúten / sem lactose: todos os selos, um embaixo do outro, no canto direito da foto.
    // Se não couber ao lado do selo da esquerda, começam logo abaixo dele.
    if (!esgotado && tags.length) {
        ctx.font = `800 ${tamSelo}px "Nunito", sans-serif`;
        const largura = (t) => ctx.measureText(t).width + tamSelo * 1.2;
        const textos = tags.map((t) => String(t).toUpperCase());
        const larguraEsq = seloEsq ? largura(seloEsq) : 0;
        const maiorTag = Math.max(...textos.map(largura));
        let ty = y + 14;
        if (seloEsq && larguraEsq + maiorTag + 10 > w - 28) ty += tamSelo * 1.85;
        textos.forEach((t) => {
            postSelo(ctx, t, x + w - 14 - largura(t), ty, tamSelo, "rgba(255,255,255,.94)", "#1e8a4c");
            ty += tamSelo * 1.85;
        });
    }

    // Esgotado: escurece e carimba
    if (esgotado) {
        ctx.save();
        postRetangulo(ctx, x, y, w, h, r);
        ctx.clip();
        ctx.fillStyle = "rgba(18, 13, 10, .62)";
        ctx.fillRect(x, y, w, h);
        ctx.translate(x + w / 2, y + alturaFoto / 2);
        ctx.rotate(-0.22);
        const tam = Math.max(26, w * 0.13);
        ctx.font = `800 ${tam}px "Nunito", sans-serif`;
        const lw = ctx.measureText("ESGOTADO").width + tam;
        ctx.strokeStyle = "#ff6b57"; ctx.lineWidth = 5;
        postRetangulo(ctx, -lw / 2, -tam * 0.85, lw, tam * 1.7, 12);
        ctx.stroke();
        ctx.fillStyle = "#ff6b57";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("ESGOTADO", 0, 2);
        ctx.restore();
    }
}

function postSelo(ctx, texto, x, y, tam, fundo, cor) {
    ctx.font = `800 ${tam}px "Nunito", sans-serif`;
    const w = ctx.measureText(texto).width + tam * 1.2;
    const h = tam * 1.7;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.3)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
    ctx.fillStyle = fundo;
    postRetangulo(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = cor;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(texto, x + tam * 0.6, y + h / 2 + 1);
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "center";
}

// ─── Exportar / compartilhar ─────────────────────────────────────────────────
function postArquivos() {
    const dia = hojeStr();
    return Promise.all(postCanvases.map((cv, i) => new Promise((ok, erro) => {
        try {
            cv.toBlob((blob) => blob ? ok(new File([blob], `usina-${postFormato}-${dia}${postCanvases.length > 1 ? "-" + (i + 1) : ""}.png`, { type: "image/png" })) : erro(new Error("vazio")), "image/png");
        } catch (e) { erro(e); }
    })));
}
function postErroExportar(e) {
    console.error(e);
    if (e && e.name === "SecurityError") {
        avisar("O navegador bloqueou a imagem porque o painel foi aberto direto do arquivo. Abra pelo site publicado (ou Live Server).", false);
    } else avisar("Não consegui gerar a imagem. Tente de novo.", false);
}
async function postCopiarTexto(silencioso = false) {
    const texto = $("post-texto").value;
    try { await navigator.clipboard.writeText(texto); if (!silencioso) avisar("Texto copiado! É só colar no grupo."); return true; }
    catch (e) {
        $("post-texto").select();
        try { document.execCommand("copy"); if (!silencioso) avisar("Texto copiado! É só colar no grupo."); return true; } catch (e2) { return false; }
    }
}
async function postBaixar() {
    try {
        const arquivos = await postArquivos();
        arquivos.forEach((f, i) => setTimeout(() => {
            const url = URL.createObjectURL(f);
            const a = document.createElement("a");
            a.href = url; a.download = f.name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 4000);
        }, i * 400));
        avisar(arquivos.length > 1 ? `${arquivos.length} imagens salvas!` : "Imagem salva!");
    } catch (e) { postErroExportar(e); }
}
async function postCompartilhar() {
    let arquivos;
    try { arquivos = await postArquivos(); } catch (e) { postErroExportar(e); return; }
    const texto = $("post-texto").value;
    if (navigator.canShare && navigator.canShare({ files: arquivos })) {
        await postCopiarTexto(true); // garante o texto na área de transferência caso o app ignore a legenda
        try { await navigator.share({ files: arquivos, text: texto }); return; }
        catch (e) { if (e.name === "AbortError") return; }
    }
    // Computador ou navegador sem compartilhamento: baixa a imagem e abre o WhatsApp com o texto
    await postBaixar();
    await postCopiarTexto(true);
    avisar("Imagem salva e texto copiado. Abrindo o WhatsApp…");
    setTimeout(() => window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank"), 900);
}

// ─── Fotos separadas para o Status (uma imagem 9:16 por produto) ──────────────
// A foto vai INTEIRA (sem cortar), com fundo desfocado da própria foto, e embaixo
// uma faixa com o nome, o preço, o peso e os selos. Cada imagem vira um status.
let psItens = [];           // [{ p, canvas }]
let psFora = new Set();     // produtos que a dona desmarcou nesta janela
const psProntos = new Map(); // id → File já pronto (o WhatsApp só abre se o envio sair logo após o toque)
let psLote = 0;             // o Chrome do Android aceita até 10 fotos por envio: manda de 10 em 10
const PS_POR_ENVIO = 10;
function psDesenhar(cv, p, foto, logo) {
    const W = 1080, H = 1920;
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#1c1512"; ctx.fillRect(0, 0, W, H);
    const faixa = 500;                     // faixa de baixo com nome e preço
    const areaFoto = H - faixa;
    if (foto) postImagemInteira(ctx, foto, 0, 0, W, areaFoto);
    else {
        ctx.fillStyle = "#2a201b"; ctx.fillRect(0, 0, W, areaFoto);
        ctx.fillStyle = "#c9972e"; ctx.font = '700 300px "Alfa Slab One", serif';
        ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("O", W / 2, areaFoto / 2); ctx.textBaseline = "alphabetic";
    }
    // Degradê para a foto "entrar" na faixa
    const g = ctx.createLinearGradient(0, areaFoto - 220, 0, areaFoto);
    g.addColorStop(0, "rgba(28,21,18,0)"); g.addColorStop(1, "rgba(28,21,18,1)");
    ctx.fillStyle = g; ctx.fillRect(0, areaFoto - 220, W, 220);
    ctx.fillStyle = "#1c1512"; ctx.fillRect(0, areaFoto, W, faixa);
    // Filete dourado
    ctx.fillStyle = postDourado(ctx, areaFoto, areaFoto + 6); ctx.fillRect(90, areaFoto + 8, W - 180, 4);

    // Selos no topo da foto (mais pedido / sem glúten / sem lactose)
    const tags = Array.isArray(p.tags) ? p.tags.map((t) => String(t).toUpperCase()) : [];
    let sy = 60;
    if (postEncomenda(p)) { postSelo(ctx, "ENCOMENDE", 50, sy, 40, "#8a1c24", "#f6dd96"); }
    else if (mostrarUltimas(config) && postUltimas(p)) postSelo(ctx, "ÚLTIMAS!", 50, sy, 40, "#b8392a", "#fff");
    else if (p.destaque) postSelo(ctx, "MAIS PEDIDO", 50, sy, 40, "#1c1512", "#e9c66b");
    ctx.font = '800 40px "Nunito", sans-serif';
    tags.forEach((t) => { const lw = ctx.measureText(t).width + 48; postSelo(ctx, t, W - 50 - lw, sy, 40, "rgba(255,255,255,.94)", "#1e8a4c"); sy += 76; });

    // Nome, peso e preço centralizados na faixa
    ctx.textAlign = "center";
    let tam = 66;
    ctx.font = `800 ${tam}px "Nunito", sans-serif`;
    let linhas = postQuebrarTexto(ctx, p.nome, W - 140, 2);
    if (linhas.some((l) => l.endsWith("…"))) { tam = 56; ctx.font = `800 ${tam}px "Nunito", sans-serif`; linhas = postQuebrarTexto(ctx, p.nome, W - 140, 3); }
    const listaSt = postMostrarPreco ? postListaPrecos(p) : null;
    const peso = listaSt ? "" : postPesoDe(p);
    const multi = !listaSt && postMostrarPreco && tamanhosDe(p).length > 1;
    const altNome = linhas.length * tam * 1.15, altPeso = peso ? 56 : 0, altPre = multi || listaSt ? 46 : 0, altPreco = postMostrarPreco ? 120 : 0;
    const bloco = altNome + altPeso + (postMostrarPreco ? 24 : 0) + altPre + altPreco;
    let y = areaFoto + 20 + Math.max(0, (faixa - 110 - bloco) / 2);
    ctx.fillStyle = "#f7efe2";
    y += tam * 0.9;
    linhas.forEach((l, i) => { ctx.fillText(l, W / 2, y); if (i < linhas.length - 1) y += tam * 1.15; });
    y += tam * 0.25;
    if (peso) { ctx.font = '700 40px "Nunito", sans-serif'; ctx.fillStyle = "#cdbfa8"; ctx.fillText(`aprox. ${peso}`, W / 2, y + 44); y += altPeso; }
    if (listaSt) {
        // Um preço por tamanho, lado a lado: "Média / R$ 39"   "Família / R$ 80"
        y += 24;
        const n = listaSt.length, col = (W - 140) / n;
        listaSt.forEach((v, i) => {
            const cx = 70 + col * (i + 0.5);
            ctx.font = '800 40px "Nunito", sans-serif'; ctx.fillStyle = "#e9dcc3"; ctx.fillText(postRotulo(v), cx, y + 36);
            ctx.font = `800 ${n > 2 ? 72 : 88}px "Nunito", sans-serif`; ctx.fillStyle = postDourado(ctx, y + 40, y + 130);
            ctx.fillText(formatarMoeda(v.preco), cx, y + 124);
        });
    } else if (postMostrarPreco) {
        y += 24;
        if (multi) { ctx.font = '800 38px "Nunito", sans-serif'; ctx.fillStyle = "#e9dcc3"; ctx.fillText("a partir de", W / 2, y + 36); y += altPre; }
        ctx.font = '800 112px "Nunito", sans-serif';
        ctx.fillStyle = postDourado(ctx, y, y + 110);
        ctx.fillText(formatarMoeda(precoBase(p)), W / 2, y + 100);
    }
    // Rodapé: logo pequeno + nome da loja
    const ry = H - 62;
    if (logo) ctx.drawImage(logo, W / 2 - 250, ry - 34, 48, 48);
    ctx.font = '700 34px "Alfa Slab One", serif'; ctx.fillStyle = "#c9972e"; ctx.textAlign = "left";
    ctx.fillText(config.nomeLoja || "Usina dos Assados", W / 2 - 190, ry + 2);
    ctx.textAlign = "center";
}
async function psAbrir() {
    const itens = postItens().filter((x) => !x.esgotado).map((x) => x.p);
    if (!itens.length) { avisar("Marque os produtos de hoje no passo 1 primeiro.", false); return; }
    psFora = new Set();
    $("ps-grade").innerHTML = `<p class="vazio">Montando as fotos…</p>`;
    abrirJanela("jn-post-separadas");
    try { await Promise.all([document.fonts.load('700 60px "Alfa Slab One"'), document.fonts.load('800 60px "Nunito"'), document.fonts.load('700 40px "Nunito"')]); } catch (e) { /* segue */ }
    const [logo, ...fotos] = await Promise.all([postCarregarImagem(await siteImg(config, "logo")), ...itens.map(async (p) => postCarregarImagem(await postFotoDe(p)))]);
    psItens = itens.map((p, i) => { const cv = document.createElement("canvas"); psDesenhar(cv, p, fotos[i], logo); return { p, canvas: cv }; });
    const grade = $("ps-grade");
    grade.innerHTML = "";
    psItens.forEach(({ p, canvas }) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "ps-item marcado"; b.dataset.ps = p.id;
        b.setAttribute("aria-pressed", "true"); b.setAttribute("aria-label", p.nome);
        b.appendChild(canvas);
        const ok = document.createElement("span"); ok.className = "ps-check"; ok.innerHTML = '<i class="fa-solid fa-check"></i>';
        b.appendChild(ok);
        grade.appendChild(b);
    });
    psLote = 0;
    psAtualizarBotao();
    // Já deixa os arquivos prontos, para o toque em "Enviar" abrir o WhatsApp na hora
    psProntos.clear();
    const dia = hojeStr();
    const nomeArq = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    for (const [i, { p, canvas }] of psItens.entries()) {
        try {
            const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.88));
            if (blob) psProntos.set(p.id, new File([blob], `usina-${dia}-${String(i + 1).padStart(2, "0")}-${nomeArq(p.nome)}.jpg`, { type: "image/jpeg" }));
        } catch (e) { postErroExportar(e); break; }
    }
    psAtualizarBotao();
}
const psSelecionados = () => psItens.filter((x) => !psFora.has(x.p.id));
function psAtualizarBotao() {
    const n = psSelecionados().length;
    const prontas = psSelecionados().every((x) => psProntos.has(x.p.id));
    const lotes = Math.ceil(n / PS_POR_ENVIO);
    if (psLote >= lotes) psLote = 0;
    const ini = psLote * PS_POR_ENVIO, fim = Math.min(n, ini + PS_POR_ENVIO);
    $("ps-enviar").innerHTML = !prontas && n
        ? `<i class="fa-solid fa-spinner fa-spin"></i> Preparando as fotos…`
        : lotes > 1
            ? `<i class="fa-brands fa-whatsapp"></i> Enviar fotos ${ini + 1} a ${fim} de ${n} (envio ${psLote + 1} de ${lotes})`
            : `<i class="fa-brands fa-whatsapp"></i> Enviar para o Status (${n} ${n === 1 ? "foto" : "fotos"})`;
    $("ps-enviar").disabled = !n || !prontas; $("ps-salvar").disabled = !n;
    $("ps-lotes").hidden = lotes < 2;
    $("ps-lotes").textContent = `O WhatsApp recebe até ${PS_POR_ENVIO} fotos por vez: são ${lotes} envios. Depois de postar, volte aqui e toque no botão de novo para mandar as próximas.`;
    document.querySelectorAll("#ps-grade .ps-item").forEach((el) => {
        const marcado = !psFora.has(Number(el.dataset.ps));
        el.classList.toggle("marcado", marcado); el.setAttribute("aria-pressed", String(marcado));
    });
}
function psArquivos() {
    if (psSelecionados().every((x) => psProntos.has(x.p.id))) return Promise.resolve(psSelecionados().map((x) => psProntos.get(x.p.id)));
    const dia = hojeStr();
    const nomeArq = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
    return Promise.all(psItens.filter((x) => !psFora.has(x.p.id)).map(({ p, canvas }, i) => new Promise((ok, erro) => {
        try { canvas.toBlob((blob) => blob ? ok(new File([blob], `usina-${dia}-${String(i + 1).padStart(2, "0")}-${nomeArq(p.nome)}.jpg`, { type: "image/jpeg" })) : erro(new Error("vazio")), "image/jpeg", 0.9); }
        catch (e) { erro(e); }
    })));
}
async function psSalvar() {
    try {
        const arquivos = await psArquivos();
        arquivos.forEach((f, i) => setTimeout(() => {
            const url = URL.createObjectURL(f);
            const a = document.createElement("a"); a.href = url; a.download = f.name;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 4000);
        }, i * 450));
        avisar(`${arquivos.length} ${arquivos.length === 1 ? "foto salva" : "fotos salvas"}! Estão na pasta Downloads.`);
    } catch (e) { postErroExportar(e); }
}
function psEnviar() {
    // Sem "await" antes do share: o celular só abre o WhatsApp se for logo depois do toque
    const sel = psSelecionados();
    const lote = sel.slice(psLote * PS_POR_ENVIO, (psLote + 1) * PS_POR_ENVIO);
    const arquivos = lote.map((x) => psProntos.get(x.p.id)).filter(Boolean);
    if (!arquivos.length) return;
    const lotes = Math.ceil(sel.length / PS_POR_ENVIO);
    const proximo = () => { if (lotes > 1) { psLote = (psLote + 1) % lotes; psAtualizarBotao(); if (psLote) avisar(`Agora toque de novo para enviar as próximas fotos (envio ${psLote + 1} de ${lotes}).`); } };
    if (navigator.share && navigator.canShare && navigator.canShare({ files: arquivos })) {
        navigator.share({ files: arquivos })
            .then(proximo)
            .catch((e) => {
                if (e.name === "AbortError") return;
                console.error("Compartilhar fotos:", e);
                avisar("O celular não deixou abrir o WhatsApp. Toque em Enviar de novo; se continuar, use \"Salvar as fotos\".", false);
            });
        return;
    }
    // Computador ou navegador sem compartilhamento de fotos
    avisar(navigator.share ? "Este navegador não envia fotos direto. Abra o painel pelo Chrome (ou pelo app do painel) no celular." : "No computador as fotos são salvas. No celular, o botão abre direto o WhatsApp.", false);
    psSalvar();
}

// ─── Eventos ─────────────────────────────────────────────────────────────────
// ─── Arrumar a ordem do post (setas) e "Misturar" ──────────────────────────
// Colunas por imagem, igual ao desenho (para mostrar as linhas na lista)
function postColunas(n) { const status = postFormato === "status"; return n === 1 ? 1 : n <= 4 || (status && n <= 6) ? 2 : 3; }
function postGuardarOrdem(ids) {
    // Mantém no fim a posição dos que não estão no post hoje (para quando voltarem)
    const antes = Array.isArray(config.postOrdem) ? config.postOrdem.map(Number) : [];
    config.postOrdem = [...ids, ...antes.filter((id) => !ids.includes(id))].slice(0, 400);
    clearTimeout(postGuardarOrdem._t);
    postGuardarOrdem._t = setTimeout(async () => {
        try { await Dados.salvar("configuracoes", "geral", { postOrdem: config.postOrdem }); }
        catch (e) { console.error("Ordem do post:", e); avisar("Não consegui salvar a ordem. Confira a internet.", false); }
    }, 600);
    renderPostOrdem();
    renderPost();
}
function renderPostOrdem() {
    const itens = postItens().filter((x) => !x.esgotado);
    const fmt = POST_FORMATOS[postFormato];
    let html = "";
    itens.forEach(({ p }, i) => {
        const pagina = Math.floor(i / fmt.maxPorImagem), naPagina = i % fmt.maxPorImagem;
        const total = Math.min(fmt.maxPorImagem, itens.length - pagina * fmt.maxPorImagem);
        const cols = postColunas(total);
        if (naPagina % cols === 0) {
            const linha = Math.floor(naPagina / cols) + 1;
            const pags = Math.ceil(itens.length / fmt.maxPorImagem);
            html += `<p class="po-linha-titulo">${pags > 1 ? `Imagem ${pagina + 1} · ` : ""}Linha ${linha}</p>`;
        }
        html += `
        <div class="ordem-linha">
            <span class="cat-pos">${i + 1}º</span>
            <img ${Fotos.attr(p)} alt="" loading="lazy">
            <span class="ordem-nome">${escaparHtml(p.nome)}</span>
            <div class="cat-setas">
                <button class="cat-seta" data-po-mover="${p.id}" data-delta="-1" ${i === 0 ? "disabled" : ""} aria-label="Subir"><i class="fa-solid fa-arrow-up"></i></button>
                <button class="cat-seta" data-po-mover="${p.id}" data-delta="1" ${i === itens.length - 1 ? "disabled" : ""} aria-label="Descer"><i class="fa-solid fa-arrow-down"></i></button>
            </div>
        </div>`;
    });
    $("po-lista").innerHTML = html || `<p class="vazio">Marque os produtos de hoje para arrumar a ordem.</p>`;
}
function postMoverOrdem(id, delta) {
    const ids = postItens().filter((x) => !x.esgotado).map((x) => x.p.id);
    const i = ids.indexOf(Number(id)), j = i + delta;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    postGuardarOrdem(ids);
}
// Tipo do produto para não deixar parecidos lado a lado: 1ª palavra do nome ("bolo", "pão", "cuca"…)
const postTipo = (p) => (String(p.nome || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z]+/) || [""])[0];
function postMisturar() {
    const itens = postItens().filter((x) => !x.esgotado).map((x) => x.p);
    const n = itens.length;
    if (n < 3) { avisar("Com tão poucos produtos não tem o que misturar.", false); return; }
    const fmt = POST_FORMATOS[postFormato];
    const resto = [...itens], saida = [];
    while (resto.length) {
        const i = saida.length, naPag = i % fmt.maxPorImagem;
        const cols = postColunas(Math.min(fmt.maxPorImagem, n - (i - naPag)));
        const esq = naPag % cols ? saida[i - 1] : null;      // vizinho do lado
        const cima = naPag >= cols ? saida[i - cols] : null;  // vizinho de cima
        const conta = {};
        resto.forEach((p) => { conta[postTipo(p)] = (conta[postTipo(p)] || 0) + 1; });
        const naImagem = saida.slice(i - naPag);  // o que já está nesta imagem
        const repetidos = (p) => naImagem.filter((q) => postTipo(q) === postTipo(p)).length;
        const ordem = new Map(itens.map((q, k) => [q.id, k]));
        const nota = (p) => (esq && postTipo(esq) === postTipo(p) ? 100 : 0) + (cima && postTipo(cima) === postTipo(p) ? 60 : 0)
            + repetidos(p) * 25 + (esq && esq.categoria === p.categoria ? 8 : 0) + (cima && cima.categoria === p.categoria ? 4 : 0)
            - conta[postTipo(p)] * 0.5 + ordem.get(p.id) * 0.01;
        let melhor = 0;
        resto.forEach((p, k) => { if (nota(p) < nota(resto[melhor])) melhor = k; });
        saida.push(resto.splice(melhor, 1)[0]);
    }
    postGuardarOrdem(saida.map((p) => p.id));
    avisar("Misturado! Confira a imagem e ajuste com as setas, se quiser.");
}
function postOrdemAutomatica() {
    const ids = new Set(postItens().map((x) => x.p.id));
    config.postOrdem = (Array.isArray(config.postOrdem) ? config.postOrdem.map(Number) : []).filter((id) => !ids.has(id));
    Dados.salvar("configuracoes", "geral", { postOrdem: config.postOrdem }).catch((e) => console.error(e));
    renderPostOrdem();
    renderPost();
    avisar("Voltou para a ordem das categorias.");
}

// ─── Ajustar a foto do post (enquadrar / trocar só no post) ─────────────────
// Fica salvo no produto: nos próximos posts já vem do mesmo jeito. A foto do site não muda.
let pfProduto = null, pfEnq = null, pfFotoNova = undefined, pfImg = null;
function pfTamanho() {
    if (pfProduto && postTamCartao[pfProduto.id]) return postTamCartao[pfProduto.id];
    const w = (1080 - 112 - 32) / 3, tamNome = Math.max(21, Math.min(34, w * 0.072));
    return { w, h: w * 1.45, alturaTexto: tamNome * 2.75, tamNome, tamPreco: Math.max(24, Math.min(40, w * 0.085)) };
}
async function pfAbrir(p) {
    pfProduto = p;
    pfEnq = p.postEnquadre ? { ...p.postEnquadre } : { x: 0.5, y: 0.5, zoom: 1 };
    pfFotoNova = undefined;
    $("pf-titulo").textContent = p.nome;
    abrirJanela("jn-post-foto");
    await pfCarregar();
}
async function pfCarregar() {
    const src = pfFotoNova !== undefined ? (pfFotoNova || await Fotos.grande(pfProduto)) : await postFotoDe(pfProduto);
    pfImg = await postCarregarImagem(src);
    const trocada = pfFotoNova !== undefined ? !!pfFotoNova : !!(pfProduto.postFoto || pfProduto.postFotoV);
    $("pf-voltar-foto").hidden = !trocada;
    $("pf-info-foto").textContent = trocada ? "Usando uma foto só para o post (o site continua com a foto de sempre)." : "Usando a foto do site.";
    $("pf-zoom").value = pfEnq.zoom;
    pfDesenhar();
}
function pfDesenhar() {
    const cv = $("pf-canvas");
    const t = pfTamanho();
    const pad = 14, esc = 520 / (t.w + pad * 2);
    cv.width = Math.round((t.w + pad * 2) * esc); cv.height = Math.round((t.h + pad * 2) * esc);
    const ctx = cv.getContext("2d");
    ctx.setTransform(esc, 0, 0, esc, 0, 0);
    ctx.fillStyle = "#1c1512"; ctx.fillRect(0, 0, cv.width / esc, cv.height / esc);
    postDesenharCartao(ctx, { ...pfProduto, postEnquadre: pfEnq }, false, pfImg, pad, pad, t.w, t.h, t.alturaTexto, t.tamNome, t.tamPreco);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
}
function pfArrastar(dxTela, dyTela) {
    if (!pfImg) return;
    const cv = $("pf-canvas"), t = pfTamanho();
    const porPx = (cv.width / cv.clientWidth) / (cv.width / (t.w + 28)); // px na tela → unidades do cartão
    const alturaFoto = Math.max(60, t.h - t.alturaTexto);
    const r = postRecorte(pfImg, t.w, alturaFoto, pfEnq);
    pfEnq.x = r.cx - (dxTela * porPx / r.escala) / pfImg.width;
    pfEnq.y = r.cy - (dyTela * porPx / r.escala) / pfImg.height;
    const r2 = postRecorte(pfImg, t.w, alturaFoto, pfEnq);
    pfEnq.x = r2.cx; pfEnq.y = r2.cy;
    pfDesenhar();
}
function pfZoom(z) {
    pfEnq.zoom = Math.min(4, Math.max(1, z));
    $("pf-zoom").value = pfEnq.zoom;
    if (pfImg) { const t = pfTamanho(); const r = postRecorte(pfImg, t.w, Math.max(60, t.h - t.alturaTexto), pfEnq); pfEnq.x = r.cx; pfEnq.y = r.cy; }
    pfDesenhar();
}
async function pfSalvar() {
    const centralizado = Math.abs(pfEnq.zoom - 1) < 0.01 && Math.abs(pfEnq.x - 0.5) < 0.005 && Math.abs(pfEnq.y - 0.5) < 0.005;
    const dados = { postEnquadre: centralizado ? null : { x: +pfEnq.x.toFixed(4), y: +pfEnq.y.toFixed(4), zoom: +pfEnq.zoom.toFixed(3) } };
    if (pfFotoNova !== undefined) Object.assign(dados, pfFotoNova ? await Fotos.gravarPost(pfProduto.id, pfFotoNova) : { postFoto: "", postFotoV: "" });
    try {
        $("pf-salvar").disabled = true;
        await Dados.salvar("produtos", pfProduto.id, dados);
        Object.assign(pfProduto, dados);
        fecharJanela();
        avisar("Foto do post ajustada.");
        renderPost();
    } catch (e) {
        console.error("Foto do post:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    } finally { $("pf-salvar").disabled = false; }
}
function ligarEditorFoto() {
    const cv = $("pf-canvas");
    const toques = new Map();
    let distInicial = 0, zoomInicial = 1;
    cv.addEventListener("pointerdown", (e) => {
        cv.setPointerCapture(e.pointerId);
        toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (toques.size === 2) { const [a, b] = [...toques.values()]; distInicial = Math.hypot(a.x - b.x, a.y - b.y); zoomInicial = pfEnq.zoom; }
    });
    cv.addEventListener("pointermove", (e) => {
        const antes = toques.get(e.pointerId);
        if (!antes) return;
        const agora = { x: e.clientX, y: e.clientY };
        toques.set(e.pointerId, agora);
        if (toques.size === 1) pfArrastar(agora.x - antes.x, agora.y - antes.y);
        else if (toques.size === 2 && distInicial) { const [a, b] = [...toques.values()]; pfZoom(zoomInicial * Math.hypot(a.x - b.x, a.y - b.y) / distInicial); }
    });
    const soltar = (e) => { toques.delete(e.pointerId); distInicial = 0; };
    cv.addEventListener("pointerup", soltar);
    cv.addEventListener("pointercancel", soltar);
    cv.addEventListener("wheel", (e) => { e.preventDefault(); pfZoom(pfEnq.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });
    $("pf-zoom").addEventListener("input", (e) => pfZoom(Number(e.target.value)));
    $("pf-menos").addEventListener("click", () => pfZoom(pfEnq.zoom - 0.15));
    $("pf-mais").addEventListener("click", () => pfZoom(pfEnq.zoom + 0.15));
    $("pf-centralizar").addEventListener("click", () => { pfEnq = { x: 0.5, y: 0.5, zoom: 1 }; $("pf-zoom").value = 1; pfDesenhar(); });
    $("pf-trocar").addEventListener("click", () => $("pf-arquivo").click());
    $("pf-arquivo").addEventListener("change", async (e) => {
        const arq = e.target.files[0];
        e.target.value = "";
        if (!arq) return;
        try {
            pfFotoNova = await reduzirFoto(arq);
            pfEnq = { x: 0.5, y: 0.5, zoom: 1 };
            await pfCarregar();
        } catch (er) { avisar("Não consegui abrir essa foto. Tente outra.", false); }
    });
    $("pf-voltar-foto").addEventListener("click", async () => { pfFotoNova = ""; pfEnq = { x: 0.5, y: 0.5, zoom: 1 }; await pfCarregar(); });
    $("pf-salvar").addEventListener("click", pfSalvar);
}

// ─── Peso e preço de hoje (direto no Post do dia) ────────────────────────────
// Atualiza o próprio produto: o catálogo passa a mostrar o mesmo peso e preço.
let ppProduto = null;
const ppNum = (v) => String(v ?? "").replace(".", ",");
function ppLinhas() {
    const p = ppProduto, tams = tamanhosDe(p).length > 1 ? p.tamanhos : null;
    const un = UNIDADES_PESO.map((u) => `<option ${u === (p.pesoUnidade || "g") ? "selected" : ""}>${u}</option>`).join("");
    $("pp-unidade").innerHTML = un;
    $("pp-linhas").innerHTML = (tams || [{ nome: "", preco: p.preco, peso: p.peso }]).map((t, i) => `
        <div class="pp-linha" data-i="${i}">
            ${tams ? `<span class="pp-tam">${escaparHtml(t.nome)}</span>` : ""}
            <label>Peso aprox.<input type="text" inputmode="decimal" class="pp-peso" value="${tams ? ppNum(t.peso || "") : ppNum(p.peso || "")}" placeholder="ex.: 850"></label>
            <label>Preço (R$)<input type="text" inputmode="decimal" class="pp-preco" value="${ppNum(Number(t.preco) || "")}"></label>
        </div>`).join("");
}
function ppAbrir(p) {
    ppProduto = p;
    $("pp-titulo").textContent = p.nome;
    $("pp-mostrar").checked = !!p.postPeso;
    ppLinhas();
    abrirJanela("jn-post-peso");
}
async function ppSalvar() {
    const p = ppProduto; if (!p) return;
    const num = (v) => { const n = Number(String(v || "").replace(/[^\d,.]/g, "").replace(",", ".")); return n > 0 ? n : 0; };
    const linhas = $$("#pp-linhas .pp-linha");
    const mostrar = $("pp-mostrar").checked;
    const dados = { postPeso: mostrar, pesoUnidade: $("pp-unidade").value };
    if (tamanhosDe(p).length > 1) {
        dados.tamanhos = p.tamanhos.map((t, i) => {
            const l = linhas[i]; const peso = num(l.querySelector(".pp-peso").value), preco = num(l.querySelector(".pp-preco").value);
            const novo = { ...t, preco: preco || Number(t.preco) || 0 };
            if (peso) novo.peso = peso; else delete novo.peso;
            return novo;
        });
        dados.preco = Math.min(...dados.tamanhos.map((t) => Number(t.preco) || 0));
        if (mostrar && !dados.tamanhos.some((t) => t.peso) && !num(p.peso)) { avisar("Coloque o peso de pelo menos um tamanho.", false); return; }
    } else {
        const peso = num(linhas[0].querySelector(".pp-peso").value), preco = num(linhas[0].querySelector(".pp-preco").value);
        if (mostrar && !peso) { avisar("Coloque o peso aproximado de hoje.", false); linhas[0].querySelector(".pp-peso").focus(); return; }
        if (!preco) { avisar("Coloque o preço.", false); linhas[0].querySelector(".pp-preco").focus(); return; }
        dados.peso = peso || null; dados.preco = preco;
    }
    try {
        $("pp-salvar").disabled = true;
        await Dados.salvar("produtos", p.id, dados);
        Object.assign(p, dados);
        fecharJanela();
        avisar(mostrar ? "Peso e preço atualizados: aparecem no post e no catálogo." : "Salvo. O peso não aparece no post.");
        renderPost();
    } catch (e) {
        console.error("Peso do post:", e);
        avisar("Não consegui salvar. Confira a internet e tente de novo.", false);
    } finally { $("pp-salvar").disabled = false; }
}

function ligarEventosPost() {
    ligarEditorFoto();
    $("pp-salvar").addEventListener("click", ppSalvar);
    $("post-separadas").addEventListener("click", psAbrir);
    $("ps-grade").addEventListener("click", (e) => {
        const b = e.target.closest("[data-ps]"); if (!b) return;
        const id = Number(b.dataset.ps);
        if (psFora.has(id)) psFora.delete(id); else psFora.add(id);
        psLote = 0;
        psAtualizarBotao();
    });
    $("ps-todas").addEventListener("click", () => { psFora = new Set(); psLote = 0; psAtualizarBotao(); });
    $("ps-nenhuma").addEventListener("click", () => { psFora = new Set(psItens.map((x) => x.p.id)); psLote = 0; psAtualizarBotao(); });
    $("ps-enviar").addEventListener("click", psEnviar);
    $("ps-salvar").addEventListener("click", psSalvar);
    $("post-ordem").addEventListener("click", () => { renderPostOrdem(); abrirJanela("jn-post-ordem"); });
    $("post-misturar").addEventListener("click", postMisturar);
    $("po-misturar").addEventListener("click", postMisturar);
    $("po-automatica").addEventListener("click", postOrdemAutomatica);
    $("po-lista").addEventListener("click", (e) => { const b = e.target.closest("[data-po-mover]"); if (b) postMoverOrdem(b.dataset.poMover, Number(b.dataset.delta)); });
    postCarregarPreferencias();
    $("post-lista").addEventListener("click", async (e) => {
        const af = e.target.closest("[data-post-foto]");
        if (af) { const p = produtos.find((x) => x.id === Number(af.dataset.postFoto)); if (p) pfAbrir(p); return; }
        const ap = e.target.closest("[data-post-peso]");
        if (ap) { const p = produtos.find((x) => x.id === Number(ap.dataset.postPeso)); if (p) ppAbrir(p); return; }
        const ac = e.target.closest("[data-post-acabou]");
        if (ac) {
            const p = produtos.find((x) => x.id === Number(ac.dataset.postAcabou));
            p.estoque = 0;
            await Dados.salvar("produtos", p.id, { estoque: 0 });
            avisar(`"${p.nome}" marcado como esgotado (no site também).`);
            renderPost();
            return;
        }
        const m = e.target.closest("[data-post-marcar]");
        if (!m) return;
        const p = produtos.find((x) => x.id === Number(m.dataset.postMarcar));
        if (!postSelecionavel(p)) {
            avisar("Está esgotado. Toque em + para dizer quantos tem hoje.", false);
            return;
        }
        postMarcar(p, !postNoPost(p));
        postSalvarPreferencias();
        renderPost();
    });
    $("post-filtro").addEventListener("click", (e) => { const b = e.target.closest("button[data-filtro]"); if (b) { postFiltro = b.dataset.filtro; renderPost(); } });
    $("post-formato").addEventListener("click", (e) => { const b = e.target.closest("button[data-formato]"); if (b) { postFormato = b.dataset.formato; postSalvarPreferencias(); renderPost(); } });
    $("post-marcar-todos").addEventListener("change", (e) => {
        postListaAtual.filter(postSelecionavel).forEach((p) => postMarcar(p, e.target.checked));
        postSalvarPreferencias();
        renderPost();
    });
    $("post-preco").addEventListener("change", (e) => { postMostrarPreco = e.target.checked; postSalvarPreferencias(); renderPost(); });
    $("post-juntar").addEventListener("change", (e) => { postJuntarTamanhos = e.target.checked; postSalvarPreferencias(); renderPost(); });
    $("post-esgotados").addEventListener("change", (e) => { postMostrarEsgotados = e.target.checked; postSalvarPreferencias(); renderPost(); });
    $("post-frase").addEventListener("input", () => { postSalvarPreferencias(); postAtualizarTexto(); postDesenharLogo(); });
    $("post-texto").addEventListener("input", () => { postTextoEditado = true; $("post-texto-refazer").hidden = false; });
    $("post-texto-refazer").addEventListener("click", () => { postTextoEditado = false; $("post-texto-refazer").hidden = true; postAtualizarTexto(); });
    // Sobremesa / Café / Com a lista: troca o texto na hora (desfaz edições feitas à mão)
    $("post-modelo-texto").addEventListener("click", (e) => {
        const b = e.target.closest("[data-modelo]"); if (!b) return;
        postModeloTexto = b.dataset.modelo;
        postTextoEditado = false; $("post-texto-refazer").hidden = true;
        $$("#post-modelo-texto button").forEach((x) => x.classList.toggle("ativo", x === b));
        postSalvarPreferencias();
        postAtualizarTexto();
    });
    $("post-link").addEventListener("change", async (e) => {
        const link = e.target.value.trim();
        config.linkCatalogo = link;
        await Dados.salvar("configuracoes", "geral", { linkCatalogo: link });
        avisar("Link do catálogo salvo.");
        renderPost();
    });
    $("post-ir-imagem").addEventListener("click", () => $("post-direita").scrollIntoView({ behavior: "smooth" }));
    if ("IntersectionObserver" in window) {
        new IntersectionObserver(([e]) => $("post-ir-imagem").classList.toggle("escondida", e.isIntersecting), { rootMargin: "0px 0px -40% 0px" }).observe($("post-direita"));
    }
    $("post-compartilhar").addEventListener("click", postCompartilhar);
    $("post-baixar").addEventListener("click", postBaixar);
    $("post-copiar").addEventListener("click", () => postCopiarTexto());
}
document.addEventListener("DOMContentLoaded", ligarEventosPost);
