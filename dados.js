// ═════════════════════════════════════════════════════════════════════════════
//  USINA DOS ASSADOS — CAMADA DE DADOS (usada pela loja e pelo admin)
//  Desenvolvido por TF Solutions
//
//  Dois modos de funcionamento:
//   • DEMONSTRAÇÃO (padrão): sem configurar nada, os dados ficam salvos no próprio
//     navegador (localStorage). Ideal para apresentar o sistema à cliente.
//   • FIREBASE: preencha o FIREBASE_CONFIG abaixo e os dados passam a ficar na nuvem
//     (Firestore + login por e-mail/senha). Regras em regras.md.
// ═════════════════════════════════════════════════════════════════════════════

// Demonstração: sem Firebase (tudo fica salvo no navegador). Para colocar no ar, preencher aqui.
const FIREBASE_CONFIG = null;
// Exemplo:
// const FIREBASE_CONFIG = {
//   apiKey: "...", authDomain: "olimpo-xxxx.firebaseapp.com", projectId: "olimpo-xxxx",
//   storageBucket: "...", messagingSenderId: "...", appId: "..."
// };

// Senha do admin no modo demonstração
const SENHA_DEMO = "1234";

// WhatsApp da TF Solutions (crédito no rodapé)
const TF_SOLUTIONS_WHATSAPP = "5551982165186";

// ─── DADOS INICIAIS DA DEMONSTRAÇÃO ──────────────────────────────────────────
// Ficam em seed-usina.js (o mesmo arquivo alimenta a loja e o painel).
const { IMG, SEED_CATEGORIAS, SEED_PRODUTOS, SEED_FRETE, SEED_CONFIG, SEED_CUPONS } = window.UsinaSeed;


// ─── IMPLEMENTAÇÃO ───────────────────────────────────────────────────────────
const CHAVE_DEMO = "usina_demo_v1";

const DadosDemo = {
    _ler() {
        let banco = null;
        try { banco = JSON.parse(localStorage.getItem(CHAVE_DEMO)); } catch (e) { banco = null; }
        if (!banco) banco = this._criarBancoInicial();
        else window.UsinaSeed.completar(banco);
        return banco;
    },
    _gravar(banco) {
        try { localStorage.setItem(CHAVE_DEMO, JSON.stringify(banco)); }
        catch (e) { console.warn("Não foi possível salvar no navegador:", e); alert("Atenção: o navegador está sem espaço para salvar. Tente usar fotos menores."); }
    },
    _criarBancoInicial() {
        return window.UsinaSeed.criarBanco();
    },
    async listar(col) {
        const banco = this._ler();
        return Object.entries(banco[col] || {}).map(([docId, d]) => ({ ...d, docId }));
    },
    async obter(col, id) {
        const banco = this._ler();
        const d = (banco[col] || {})[String(id)];
        return d ? { ...d, docId: String(id) } : null;
    },
    async salvar(col, id, dados) {
        const banco = this._ler();
        banco[col] = banco[col] || {};
        const limpo = { ...dados }; delete limpo.docId;
        banco[col][String(id)] = { ...(banco[col][String(id)] || {}), ...limpo };
        this._gravar(banco);
    },
    async adicionar(col, dados) {
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        await this.salvar(col, id, dados);
        return id;
    },
    async excluir(col, id) {
        const banco = this._ler();
        if (banco[col]) delete banco[col][String(id)];
        this._gravar(banco);
    },
    async listarOnde(col, campo, op, valor) {
        return (await this.listar(col)).filter((d) => op === "==" ? d[campo] === valor : op === ">=" ? (d[campo] ?? "") >= valor : true);
    },
    // No modo demonstração não há banco "ao vivo": o painel usa o evento "storage"
    ouvir() { return () => {}; },
    ouvirDoc() { return () => {}; },
    async entrar(_email, senha) {
        if (senha === SENHA_DEMO) { sessionStorage.setItem("usina_logado", "1"); return true; }
        throw new Error("Senha incorreta");
    },
    async sair() { sessionStorage.removeItem("usina_logado"); },
    estaLogado(cb) { cb(sessionStorage.getItem("usina_logado") === "1"); },
    async redefinirSenha() {},
    resetar() { localStorage.removeItem(CHAVE_DEMO); },
};

const DadosFirebase = {
    _db: null,
    _init() {
        if (this._db) return;
        firebase.initializeApp(FIREBASE_CONFIG);
        this._db = firebase.firestore();
    },
    // { source: "server" }: se o banco não responder (internet ou limite), dá ERRO em vez de
    // devolver uma lista vazia — assim o painel nunca "some" com os pedidos por engano.
    async listar(col) {
        this._init();
        const snap = await this._db.collection(col).get({ source: "server" });
        return snap.docs.map((d) => ({ ...d.data(), docId: d.id }));
    },
    async listarOnde(col, campo, op, valor) {
        this._init();
        const snap = await this._db.collection(col).where(campo, op, valor).get({ source: "server" });
        return snap.docs.map((d) => ({ ...d.data(), docId: d.id }));
    },
    async obter(col, id) {
        this._init();
        const d = await this._db.collection(col).doc(String(id)).get();
        return d.exists ? { ...d.data(), docId: d.id } : null;
    },
    async salvar(col, id, dados) {
        this._init();
        const limpo = { ...dados }; delete limpo.docId;
        if (col !== "configuracoes") limpo.atualizadoEm = new Date().toISOString();
        await this._db.collection(col).doc(String(id)).set(limpo, { merge: true });
    },
    async adicionar(col, dados) {
        this._init();
        const ref = await this._db.collection(col).add({ ...dados, atualizadoEm: new Date().toISOString() });
        return ref.id;
    },
    // "Aviso automático": recebe só o que MUDOU desde `desde` (campo atualizadoEm),
    // em vez de ler a coleção inteira de tempos em tempos (economiza a cota do Firebase).
    ouvir(col, cb, desde, aoErro) {
        this._init();
        return this._db.collection(col).where("atualizadoEm", ">=", desde).onSnapshot(
            (snap) => { const mud = snap.docChanges().filter((c) => c.type !== "removed").map((c) => ({ ...c.doc.data(), docId: c.doc.id })); if (mud.length) cb(mud); },
            (e) => { console.warn(`Aviso automático (${col}):`, e); if (aoErro) aoErro(e); });
    },
    ouvirDoc(col, id, cb) {
        this._init();
        return this._db.collection(col).doc(String(id)).onSnapshot(
            (d) => { if (d.exists) cb({ ...d.data(), docId: d.id }); },
            (e) => console.warn(`Aviso automático (${col}/${id}):`, e));
    },
    async excluir(col, id) {
        this._init();
        await this._db.collection(col).doc(String(id)).delete();
    },
    // Só entra no painel quem está na coleção "admins" (um documento por e-mail, em
    // minúsculas, criado pelo Console do Firebase). As regras do banco (regras.md) fazem
    // a mesma conferência, então mesmo burlando esta tela não dá para mexer em nada.
    async _temAcesso(user) {
        try {
            const d = await this._db.collection("admins").doc(String(user.email || "").toLowerCase()).get();
            return d.exists;
        } catch (e) {
            // Regras antigas (sem a lista "admins") recusam a leitura: segue liberado até
            // as regras novas serem publicadas. Com elas, quem não está na lista lê "não existe".
            return !!e && e.code === "permission-denied";
        }
    },
    async entrar(email, senha) {
        this._init();
        const cred = await firebase.auth().signInWithEmailAndPassword(email, senha);
        if (!(await this._temAcesso(cred.user))) {
            await firebase.auth().signOut();
            const erro = new Error("Sem acesso ao painel"); erro.code = "sem-acesso"; throw erro;
        }
        return true;
    },
    async sair() { this._init(); await firebase.auth().signOut(); },
    estaLogado(cb) {
        this._init();
        firebase.auth().onAuthStateChanged(async (u) => {
            if (!u) return cb(false);
            if (await this._temAcesso(u)) return cb(true);
            await firebase.auth().signOut();
            cb(false);
        });
    },
    async redefinirSenha(email) { this._init(); await firebase.auth().sendPasswordResetEmail(email); },
    resetar() {},
};

const MODO_DEMO = !FIREBASE_CONFIG;
const Dados = MODO_DEMO ? DadosDemo : DadosFirebase;

// Valores padrão (usados quando a configuração salva não tem algum campo)
const CONFIG_PADRAO = SEED_CONFIG;

// Troca os textos antigos do topo pelos novos (só se ninguém editou pelo painel)
const TEXTOS_ANTIGOS = {
    heroTag: "Feito em casa, com carinho",
    heroTitulo: "Bolos, doces e pães caseiros",
    heroSubtitulo: "Escolha, coloque no carrinho e receba em casa no Campo Belo e região",
};
const atualizarTextosAntigos = (conf) => {
    const c = { ...conf };
    for (const [campo, antigo] of Object.entries(TEXTOS_ANTIGOS)) if (c[campo] === antigo) c[campo] = SEED_CONFIG[campo];
    return c;
};

// Utilitários compartilhados
// Sabores ligados no painel (os desligados não aparecem no site nem no PDV)
const opcoesLigadas = (prod) => {
    const fora = prod?.opcaoInclusa?.desligadas || [];
    return (prod?.opcaoInclusa?.opcoes || []).filter((o) => !fora.includes(o));
};
// Quantidade por sabor (opcional): opcaoInclusa.estoques = { "Frango": 5, "Carne": 0 }.
// Quando preenchida, cada sabor tem o seu estoque e o estoque do produto é a soma deles.
const temEstoquePorSabor = (prod) => {
    const est = prod?.opcaoInclusa?.estoques;
    return !!est && (prod.opcaoInclusa.opcoes || []).some((o) => est[o] !== undefined && est[o] !== null && est[o] !== "");
};
// Quantos tem do sabor (null = esse produto não controla quantidade por sabor)
const estoqueDoSabor = (prod, sabor) => {
    if (!temEstoquePorSabor(prod)) return null;
    const v = prod.opcaoInclusa.estoques[sabor];
    return v === undefined || v === null || v === "" ? 0 : Math.max(0, Math.floor(Number(v)) || 0);
};
const somaEstoqueSabores = (prod) => (prod?.opcaoInclusa?.opcoes || []).reduce((a, o) => a + (estoqueDoSabor(prod, o) || 0), 0);
// Sabores que a cliente pode escolher agora: ligados e com quantidade (quando controla)
const opcoesDisponiveis = (prod) => opcoesLigadas(prod).filter((o) => estoqueDoSabor(prod, o) !== 0);
// Produto que tem sabores, mas nenhum está disponível hoje (desligados ou acabaram)
const semSaborHoje = (prod) => (prod?.opcaoInclusa?.opcoes || []).length > 0 && opcoesDisponiveis(prod).length === 0;

// ─── TELE (ENTREGA) POR HORÁRIO ──────────────────────────────────────────────
// Tele-entrega nos horários da loja (ex.: 10h30–11h50 e 13h20–19h). Em dia de chuva,
// grátis só até as 18h. Depois do horário, a entrega é feita por tele terceirizada (R$ 4).
const TELE_PADRAO = {
    janelas: [{ inicio: "10:30", fim: "11:50" }, { inicio: "13:20", fim: "19:00" }],
    fimChuva: "18:00",
    taxaDepois: 4,
};
const minutosDe = (hhmm) => { const [h, m] = String(hhmm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const horaTexto = (hhmm) => { const [h, m] = String(hhmm || "0:0").split(":"); return Number(m) ? `${Number(h)}h${m}` : `${Number(h)}h`; };
const diaDeHoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// "Dia de chuva" vale só para o dia em que foi marcado (no dia seguinte volta ao normal sozinho)
const choveHoje = (config) => config?.diaDeChuva === diaDeHoje();
// Pausa / intervalo: com a loja pausada (botão do painel) ou no horário de intervalo,
// o catálogo continua aparecendo, mas não aceita pedido.
function situacaoPausa(config, agora = new Date()) {
    const nome = config?.nomeDona ? `A ${config.nomeDona}` : "A gente";
    if (config?.pausado === true) {
        return { pausado: true, manual: true, titulo: "Estamos em pausa agora", texto: avisoSite(config, "pausa") };
    }
    const ini = config?.intervaloInicio, fim = config?.intervaloFim;
    if (ini && fim && minutosDe(fim) > minutosDe(ini)) {
        const m = agora.getHours() * 60 + agora.getMinutes();
        if (m >= minutosDe(ini) && m < minutosDe(fim)) {
            if (intervaloRetiradaHoje(config)) return { pausado: false, soRetirada: true, volta: fim, texto: `Estamos em intervalo até as ${horaTexto(fim)}: agora aceitamos pedidos só para retirada. A tele volta às ${horaTexto(fim)}.` };
            return { pausado: true, manual: false, volta: fim, titulo: `Estamos em intervalo até as ${horaTexto(fim)}`, texto: `Você pode olhar o cardápio; os pedidos pelo site voltam às ${horaTexto(fim)}.` };
        }
    }
    return { pausado: false };
}
// Tele-entrega só no 1º pedido de entrega do dia; do 2º em diante cobra esse valor (0 = sempre grátis)
const valorSegundaTele = (config) => Math.max(0, Number(config?.teleSegundaTaxa ?? 3) || 0);
// Peso / volume aproximado do produto (opcional). Com tamanhos, cada tamanho pode ter o seu.
const UNIDADES_PESO = ["g", "kg", "ml", "L"];
const numeroPeso = (v) => { const n = Number(String(v ?? "").replace(",", ".")); return n > 0 ? n : 0; };
function textoPeso(valor, unidade) {
    let v = numeroPeso(valor);
    if (!v) return "";
    let u = UNIDADES_PESO.includes(unidade) ? unidade : "g";
    if (u === "g" && v >= 1000) { v /= 1000; u = "kg"; }   // 1200 g → 1,2 kg
    if (u === "ml" && v >= 1000) { v /= 1000; u = "L"; }   // 1500 ml → 1,5 L
    return `${v.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} ${u}`;
}
// Peso do tamanho i (ou do produto, se o tamanho não tiver)
const pesoDe = (prod, i = 0) => textoPeso((Array.isArray(prod?.tamanhos) && prod.tamanhos[i] && numeroPeso(prod.tamanhos[i].peso)) || prod?.peso, prod?.pesoUnidade);
// Texto curto para o cartão: "500 g" ou, com tamanhos, "800 g a 1,5 kg"
function pesoResumo(prod) {
    const tams = Array.isArray(prod?.tamanhos) && prod.tamanhos.length > 1 ? prod.tamanhos : null;
    if (!tams) return pesoDe(prod);
    const lista = tams.map((_, i) => pesoDe(prod, i)).filter(Boolean);
    if (!lista.length) return "";
    return lista.length > 1 && lista[0] !== lista[lista.length - 1] ? `${lista[0]} a ${lista[lista.length - 1]}` : lista[0];
}
// WhatsApp de celular válido: DDD que existe + 9 + 8 números (aceita +55, espaços e traços)
const DDDS_BR = [11,12,13,14,15,16,17,18,19,21,22,24,27,28,31,32,33,34,35,37,38,41,42,43,44,45,46,47,48,49,51,53,54,55,61,62,63,64,65,66,67,68,69,71,73,74,75,77,79,81,82,83,84,85,86,87,88,89,91,92,93,94,95,96,97,98,99];
function digitosWhats(t) {
    let d = String(t || "").replace(/\D/g, "");
    if (d.length === 13 && d.startsWith("55")) d = d.slice(2);
    if (d.length === 12 && d.startsWith("0")) d = d.slice(1);
    return d;
}
// Devolve "" se estiver certo, ou o motivo do erro
function problemaWhats(t) {
    const d = digitosWhats(t);
    if (!d) return "Digite o seu WhatsApp com DDD.";
    if (d.length < 11) return d.length === 10 ? "Faltou o 9 da frente. Ex.: (51) 9 9999-9999." : "Número incompleto: precisa ter DDD + 9 + 8 números.";
    if (d.length > 11) return "Número com dígitos a mais. Confira, por favor.";
    if (!DDDS_BR.includes(Number(d.slice(0, 2)))) return `O DDD ${d.slice(0, 2)} não existe. Confira, por favor.`;
    if (d[2] !== "9") return "Precisa ser um número de celular (com o 9 depois do DDD).";
    const resto = d.slice(3);
    // Só barra o que com certeza é inventado: tudo igual (9999-9999) ou 1234-5678
    if (/^(\d)\1+$/.test(resto) || resto === "12345678") return "Esse número parece inválido. Confira, por favor.";
    return "";
}
const formatarWhats = (t) => { const d = digitosWhats(t); return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : String(t || ""); };
// "Últimas unidades" só aparece (site e post do dia) quando a loja liga a chave
const mostrarUltimas = (config) => config?.mostrarUltimas === true;
function regrasTele(config) {
    const janelas = (Array.isArray(config?.teleJanelas) && config.teleJanelas.length ? config.teleJanelas : TELE_PADRAO.janelas)
        .filter((j) => j && j.inicio && j.fim && minutosDe(j.fim) > minutosDe(j.inicio));
    const fimChuva = config?.teleFimChuva || TELE_PADRAO.fimChuva;
    const fimNormal = janelas.length ? Math.max(...janelas.map((j) => minutosDe(j.fim))) : minutosDe("19:00");
    const chuva = choveHoje(config);
    // Tele terceirizada depois do horário: só vale quando a loja liga a chave (padrão: desligada)
    const terceirizadaAtiva = config?.teleTerceirizadaAtiva === true;
    const valorTaxa = Math.max(0, Number(config?.teleTaxaDepois ?? TELE_PADRAO.taxaDepois) || 0);
    const taxa = terceirizadaAtiva ? valorTaxa : 0;
    return { janelas, fimChuva, chuva, taxa, valorTaxa, terceirizadaAtiva, limite: chuva ? Math.min(minutosDe(fimChuva), fimNormal) : fimNormal };
}
const minParaHora = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
// Texto curto dos horários: "10h30 às 11h50 e 13h20 às 19h" (em dia de chuva, a última faixa termina no horário da chuva)
function textoHorariosTele(config) {
    const r = regrasTele(config);
    return r.janelas.filter((j) => minutosDe(j.inicio) < r.limite)
        .map((j) => `${horaTexto(j.inicio)} às ${horaTexto(minParaHora(Math.min(minutosDe(j.fim), r.limite)))}`).join(" e ");
}
// Tempo que a loja leva para preparar e embalar um pedido de retirada
const tempoPreparo = (config) => (config?.tempoPreparo || "15 a 30 minutos").trim();
const minutosPreparo = (config) => { const n = String(tempoPreparo(config)).match(/\d+/g); return n ? Number(n[n.length - 1]) : 30; };

// Aviso do topo (e do Post do dia): em dia de chuva mostra SÓ a regra da chuva + o adicional; nos outros dias, o aviso da loja
function avisoDoDia(config) {
    if (!teleNoDia(config)) return "🏠 " + textoSemTeleHoje(config);
    if (teleVoltaHoje(config)) {
        const r = regrasTele(config);
        return "🛵 " + semPontoFinal(avisoSite(config, "teleMomento")) + ` • Previsão de volta: ${horaTexto(config.teleVoltaHora)}` + (r.taxa ? ` • Tele terceirizada ${formatarMoeda(r.taxa)}` : " • Retirada normal");
    }
    if (teleEncerradaHoje(config)) {
        const r = regrasTele(config);
        return "🛵 " + semPontoFinal(avisoSite(config, "teleEncerrada")) + (r.taxa ? ` • Tele terceirizada ${formatarMoeda(r.taxa)}` : " • Retirada normal");
    }
    if (!choveHoje(config)) {
        const aviso = config?.aviso || "";
        // Se o aviso fala da tele terceirizada mas ela está desligada, mostra o texto certo dos horários
        if (/terceirizad/i.test(aviso) && !regrasTele(config).taxa) return `🛵 Tele-entrega das ${textoHorariosTele(config)} • Dia de chuva até as ${horaTexto(regrasTele(config).fimChuva)}`;
        return aviso;
    }
    const r = regrasTele(config);
    const ate = horaTexto(minParaHora(r.limite));
    return `🌧️ Hoje é dia de chuva: tele-entrega até as ${ate}` + (r.taxa ? ` • Depois, tele terceirizada ${formatarMoeda(r.taxa)}` : "");
}
// Como fica a tele para um pedido feito AGORA
// Textos dos avisos do site — a loja edita em Ajustes > "Textos dos avisos".
// Vazio = usa o padrão. {nome} = nome da dona · {tempo} = tempo de preparo.
const AVISOS_PADRAO = {
    teleEncerrada: "Devido à alta demanda de pedidos, a tele-entrega de hoje já encerrou.",
    teleMomento: "No momento não temos tele",
    chuvaTitulo: "🌧️ Hoje está chovendo!",
    chuvaAviso: "Quando a sua entrega sair, fique atento(a) e, se puder, espere no portão. Assim o nosso entregador não fica na chuva esperando. Obrigada pelo carinho! 💛",
    chuvaCiente: "Combinado, vou ficar atento(a) à entrega",
    retiradaTitulo: "⏳ Importante: o horário que você escolher é uma preferência.",
    retiradaAviso: "{nome} vai confirmar pelo WhatsApp se consegue deixar seu pedido pronto nesse horário, ou combinar outro com você. Por favor, só venha buscar depois da confirmação dela. 💛",
    retiradaCiente: "Entendi, vou esperar a confirmação do horário para buscar",
    pausa: "{nome} deu uma pausa e volta já. Você pode olhar o cardápio; os pedidos pelo site voltam em seguida.",
    semBalcao: "",
    seloPagamento: "🔒 Nenhum pagamento é feito pelo site: aqui você só escolhe como vai pagar. Você paga direto para {nome}: no Pix, pelo app do seu banco, ou com cartão ou dinheiro na hora de receber ou buscar. Não pedimos dados do cartão, senha nem dados bancários, e não precisa baixar nada.",
    altaDemanda: "⏳ Estamos com alta demanda: podemos levar até 10 minutos para responder.",
    altaDemandaPedido: "Talvez seu pedido possa demorar um pouco devido à nossa alta demanda. Aguarde que logo você estará recebendo seu pedido. 💛",
};
// Botão "Alta demanda" (de pânico): vale só no dia em que foi ligado (desliga sozinho no outro dia)
const altaDemandaHoje = (config) => config?.altaDemandaDia === diaDeHoje();
// Botão do dia: no intervalo de almoço, o site fica aberto só para retirada (amanhã volta a fechar no intervalo)
const intervaloRetiradaHoje = (config) => config?.intervaloRetiradaDia === diaDeHoje();
// Com esse botão ligado, a retirada pode ser marcada já dentro do intervalo, a partir deste horário (padrão 12:30)
const retiradaNoIntervaloDesde = (config) => /^\d{1,2}:\d{2}$/.test(config?.intervaloRetiradaDesde || "") ? config.intervaloRetiradaDesde : "12:30";
function avisoSite(config, k) {
    const t = (config?.avisosSite || {})[k];
    const nome = config?.nomeDona ? `a ${config.nomeDona}` : "a gente";
    let v = (typeof t === "string" && t.trim() ? t.trim() : AVISOS_PADRAO[k] || "")
        .replace(/\{nome\}/g, nome).replace(/\{tempo\}/g, tempoPreparo(config));
    return v.charAt(0).toUpperCase() + v.slice(1);
}
const semPontoFinal = (t) => String(t).trim().replace(/[.!]+$/, "");

// "Encerrar a tele-entrega de hoje" (dias de muito pedido): vale só para o dia em que foi ligado
const teleEncerradaHoje = (config) => config?.teleEncerradaDia === diaDeHoje();
// "Sem tele no momento" (botão do dia, com previsão): enquanto não chega o horário, vale igual ao "Encerrar a tele-entrega";
// no horário da previsão a tele-entrega volta sozinha. Devolve a hora ("15:00") ou "".
const teleVoltaHoje = (config, agora = new Date()) => {
    const h = config?.teleVoltaHora;
    if (config?.teleVoltaDia !== diaDeHoje() || !/^\d{1,2}:\d{2}$/.test(h || "")) return "";
    return agora.getHours() * 60 + agora.getMinutes() < minutosDe(h) ? h : "";
};
const textoTeleMomento = (config) => `${semPontoFinal(avisoSite(config, "teleMomento"))}. Previsão de volta: ${horaTexto(config.teleVoltaHora)}.`;

// Dias da semana com tele-entrega (0 = domingo ... 6 = sábado). Nos outros dias: só retirada.
// Sem nada salvo = todos os dias (como era antes).
const NOMES_DIAS_LONGOS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const diasTele = (config) => Array.isArray(config?.teleDias) ? config.teleDias.map(Number) : [0, 1, 2, 3, 4, 5, 6];
// "2026-12-07" → data local (sem pular de dia pelo fuso)
const dataLocal = (data) => { if (typeof data !== "string") return data; const [a, m, d] = data.split("-").map(Number); return new Date(a, m - 1, d); };
// Dia da semana com tele (sem contar o período só retirada): serve para saber se é dia de folga
const teleNoDiaSemana = (config, data = new Date()) => diasTele(config).includes(dataLocal(data).getDay());
const teleNoDia = (config, data = new Date()) => teleNoDiaSemana(config, data) && !noPeriodoSoRetirada(config, data);

// ─── Horário de atendimento (Ajustes > "Dias em que abre" / "Abre às" / "Fecha às") ───
// Fora dele, pedido para hoje fica parado (entrega e retirada); encomenda para outro dia pode a qualquer hora.
// O horário da tele-entrega fica sempre dentro: abre no que vier primeiro e fecha no que vier por último.
function situacaoAtendimento(config, agora = new Date()) {
    const dias = Array.isArray(config?.retiradaDias) && config.retiradaDias.length ? config.retiradaDias.map(Number) : [0, 1, 2, 3, 4, 5, 6];
    const r = regrasTele(config);
    const ini = HORA_OK(config?.retiradaHoraInicio) ? minutosDe(config.retiradaHoraInicio) : 9 * 60;
    const fimRet = HORA_OK(config?.retiradaHoraFim) ? minutosDe(config.retiradaHoraFim) : 19 * 60;
    const madrugada = fimRet <= ini; // fecha depois da meia-noite
    const abre = Math.min(ini, ...r.janelas.map((j) => minutosDe(j.inicio)));
    const fecha = madrugada ? fimRet + 1440 : Math.max(fimRet, ...r.janelas.map((j) => minutosDe(j.fim)));
    const m = agora.getHours() * 60 + agora.getMinutes();
    const ontem = new Date(agora); ontem.setDate(ontem.getDate() - 1);
    if (madrugada && m < fimRet && dias.includes(ontem.getDay())) return { aberto: true };
    if (dias.includes(agora.getDay()) && m >= abre && m < fecha) return { aberto: true };
    // Próxima abertura
    const hora = horaTexto(minParaHora(abre));
    if (dias.includes(agora.getDay()) && m < abre) return { aberto: false, volta: `hoje às ${hora}` };
    for (let n = 1; n <= 7; n++) {
        const d = new Date(agora); d.setDate(d.getDate() + n);
        if (dias.includes(d.getDay())) return { aberto: false, volta: n === 1 ? `amanhã às ${hora}` : `${NOMES_DIAS_LONGOS[d.getDay()]} às ${hora}` };
    }
    return { aberto: false, volta: "" };
}

// ─── Período só retirada (ex.: Natal: 21 a 26/12) ────────────────────────────
// A Dani liga em Ajustes: nas datas do período o site não oferece tele (nem para hoje, nem para encomenda
// nessas datas), mostra o aviso no topo uns dias antes e o Post do dia leva a frase sozinho.
const ISO_DIA = /^\d{4}-\d{2}-\d{2}$/;
const isoDoDia = (data = new Date()) => {
    if (typeof data === "string") return data.slice(0, 10);
    return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
};
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const diasAte = (deIso, ateIso) => Math.round((dataLocal(ateIso) - dataLocal(deIso)) / 86400000);
const HORA_OK = (h) => /^\d{1,2}:\d{2}$/.test(h || "");
function periodoSoRetirada(config) {
    const p = config?.periodoSoRetirada;
    if (!p || p.ativo === false || !ISO_DIA.test(p.inicio || "") || !ISO_DIA.test(p.fim || "") || p.fim < p.inicio) return null;
    const horas = HORA_OK(p.retiradaInicio) && HORA_OK(p.retiradaFim) && minutosDe(p.retiradaFim) > minutosDe(p.retiradaInicio);
    return {
        inicio: p.inicio, fim: p.fim,
        motivo: String(p.motivo || "").trim().replace(/[.!]+$/, ""),
        avisarAntes: Math.max(0, Math.min(30, Number(p.avisarAntes ?? 3) || 0)),
        retiradaInicio: horas ? p.retiradaInicio : "", retiradaFim: horas ? p.retiradaFim : "",
        aviso: String(p.aviso || "").trim(),
        icone: /natal/i.test(p.motivo || "") ? "🎄" : "📢",
    };
}
const noPeriodoSoRetirada = (config, data = new Date()) => {
    const p = periodoSoRetirada(config), d = isoDoDia(data);
    return !!p && d >= p.inicio && d <= p.fim;
};
const datasDoPeriodo = (p) => p.inicio === p.fim ? `no dia ${ddmm(p.inicio)}` : `de ${ddmm(p.inicio)} a ${ddmm(p.fim)}`;
const comMotivo = (p) => p.motivo ? `, ${p.motivo},` : "";
// Frase com as datas (não muda com o dia): Post do dia, carrinho e encomendas
function textoPeriodoSoRetirada(config) {
    const p = periodoSoRetirada(config);
    if (!p) return "";
    const t = `${datasDoPeriodo(p)}${comMotivo(p)} não teremos tele-entrega: só retirada no local.`;
    return t.charAt(0).toUpperCase() + t.slice(1);
}
// Versão curta para a imagem do Post do dia
function textoPeriodoCurto(config) {
    const p = periodoSoRetirada(config);
    if (!p) return "";
    const d = datasDoPeriodo(p);
    return `${p.icone} ${d.charAt(0).toUpperCase() + d.slice(1)}: só retirada no local (sem tele-entrega)`;
}
// Faixa do topo do site: antes do período avisa ("hoje e amanhã normal..."); durante, mostra só o aviso extra da loja
// (a regra em si já aparece na faixa da tele)
function avisoPeriodoSite(config, agora = new Date()) {
    const p = periodoSoRetirada(config);
    if (!p) return "";
    const hoje = isoDoDia(agora);
    if (hoje > p.fim) return "";
    const extra = p.aviso ? ` ${p.aviso}` : "";
    if (hoje >= p.inicio) return p.aviso ? `${p.icone} ${p.aviso}` : "";
    const dias = diasAte(hoje, p.inicio);
    if (dias > p.avisarAntes) return "";
    const motivo = p.motivo ? ` (${p.motivo})` : "";
    const ate = p.inicio === p.fim ? "" : ` até ${ddmm(p.fim)}`;
    if (dias === 1) return teleNoDiaSemana(config, agora)
        ? `${p.icone} Hoje ainda tem tele! A partir de amanhã (${ddmm(p.inicio)})${ate}, só retirada no local${motivo}.${extra}`
        : `${p.icone} Atenção: a partir de amanhã (${ddmm(p.inicio)})${ate}, só retirada no local${motivo}: não teremos tele-entrega.${extra}`;
    if (dias === 2) return `${p.icone} Hoje e amanhã o atendimento é normal. ${datasDoPeriodo(p).replace(/^./, (c) => c.toUpperCase())}, só retirada no local${motivo}: não teremos tele-entrega.${extra}`;
    return `${p.icone} Atenção: ${datasDoPeriodo(p)}, só retirada no local${motivo}: não teremos tele-entrega.${extra}`;
}
// Post do dia (feito na véspera): a frase com as datas entra sozinha nos dias antes do período
// (durante o período, o aviso da tele do post já fala do "só retirada")
function postAvisarPeriodo(config, agora = new Date()) {
    const p = periodoSoRetirada(config);
    if (!p) return false;
    const hoje = isoDoDia(agora);
    return hoje < p.inicio && diasAte(hoje, p.inicio) <= p.avisarAntes + 1;
}
const juntarNomes = (l) => l.length > 1 ? `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}` : (l[0] || "");
// "domingo e segunda" (dias SEM tele) — vazio se tem tele todo dia
const textoDiasSemTele = (config) => juntarNomes(NOMES_DIAS_LONGOS.filter((_, i) => !diasTele(config).includes(i)));
// "Hoje é domingo: não temos tele-entrega, só retirada no local."
const textoSemTeleHoje = (config, agora = new Date()) => {
    if (noPeriodoSoRetirada(config, agora)) {
        const p = periodoSoRetirada(config);
        return `Até ${ddmm(p.fim)}${comMotivo(p)} não temos tele-entrega: só retirada no local.`;
    }
    return `Hoje é ${NOMES_DIAS_LONGOS[agora.getDay()]}: não temos tele-entrega, só retirada no local.`;
};

function situacaoTele(config, agora = new Date()) {
    const r = regrasTele(config);
    // Dia sem tele (ex.: domingo e segunda): só retirada
    if (!teleNoDia(config, agora)) return { ...r, terceirizada: false, semEntrega: true, semTeleDia: true, texto: textoSemTeleHoje(config, agora) };
    // Intervalo de almoço com o botão "só retirada" ligado
    const sp = situacaoPausa(config, agora);
    if (sp.soRetirada) return { ...r, terceirizada: false, semEntrega: true, intervaloRetirada: true, texto: sp.texto };
    const m = agora.getHours() * 60 + agora.getMinutes();
    const hLimite = horaTexto(`${Math.floor(r.limite / 60)}:${String(r.limite % 60).padStart(2, "0")}`);
    if (teleVoltaHoje(config, agora)) {
        const aviso = textoTeleMomento(config);
        if (r.taxa > 0) return { ...r, terceirizada: true, encerrada: true, semMomento: true, texto: `${aviso} Até lá, a entrega é por tele terceirizada: ${formatarMoeda(r.taxa)}.` };
        return { ...r, terceirizada: false, semEntrega: true, encerrada: true, semMomento: true, texto: `${aviso} Agora você pode escolher "Vou buscar".` };
    }
    if (teleEncerradaHoje(config)) {
        const aviso = `${semPontoFinal(avisoSite(config, "teleEncerrada"))}.`;
        if (r.taxa > 0) return { ...r, terceirizada: true, encerrada: true, texto: `${aviso} Agora a entrega é por tele terceirizada: ${formatarMoeda(r.taxa)}.` };
        return { ...r, terceirizada: false, semEntrega: true, encerrada: true, texto: `${aviso} Agora você pode escolher "Vou buscar".` };
    }
    if (m >= r.limite) {
        if (r.taxa > 0) {
            return { ...r, terceirizada: true, texto: `${r.chuva ? "Hoje é dia de chuva: depois" : "Depois"} das ${hLimite} a entrega é feita por tele terceirizada: ${formatarMoeda(r.taxa)}.` };
        }
        // Sem tele terceirizada: depois do horário não tem entrega hoje (só retirada)
        return { ...r, terceirizada: false, semEntrega: true, texto: `${r.chuva ? "Hoje é dia de chuva: as" : "As"} entregas de hoje foram até as ${hLimite}. Agora você pode escolher "Vou buscar".` };
    }
    const agoraJanela = r.janelas.find((j) => m >= minutosDe(j.inicio) && m < Math.min(minutosDe(j.fim), r.limite));
    const proxima = r.janelas.find((j) => minutosDe(j.inicio) > m && minutosDe(j.inicio) < r.limite);
    const fimAgora = agoraJanela ? horaTexto(minParaHora(Math.min(minutosDe(agoraJanela.fim), r.limite))) : "";
    let texto;
    if (r.chuva) {
        // Dia de chuva: só a regra da chuva e o adicional depois do horário
        texto = `Hoje é dia de chuva: tele-entrega até as ${hLimite}`
            + (agoraJanela ? ", estamos entregando agora." : proxima ? `, sua entrega sai a partir das ${horaTexto(proxima.inicio)}.` : ".")
            + (r.taxa ? ` Depois, tele terceirizada ${formatarMoeda(r.taxa)}.` : "");
    } else if (agoraJanela) texto = fimAgora === "23h59" ? "Tele-entrega: estamos entregando agora." : `Tele-entrega: estamos entregando agora (até as ${fimAgora}).`;
    else if (proxima) texto = `Tele-entrega: sua entrega sai a partir das ${horaTexto(proxima.inicio)}.`;
    else texto = "Tele-entrega.";
    return { ...r, terceirizada: false, texto };
}
const formatarMoeda = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const escaparHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ─── CARDÁPIO RESUMIDO ───────────────────────────────────────────────────────
// Uma "folha" só (configuracoes/cardapio) com todos os produtos LIGADOS, sem fotos.
// O site lê esse único documento em vez de ~200 produtos (1 leitura por visita).
// O painel reescreve a folha sozinho sempre que um produto ou categoria muda.
// "completo" = nenhum produto ligado ainda tem foto dentro do produto (senão o site
// usa o jeito antigo, para não aparecer produto sem foto).
function montarCardapio(produtos, categorias) {
    const ligados = produtos.filter((p) => p.ativo !== false);
    const completo = ligados.every((p) => !(typeof p.imagem === "string" && p.imagem.startsWith("data:")));
    const leve = ligados.map((p) => {
        const { imagem, postFoto, postEnquadre, postFotoV, docId, atualizadoEm, ...resto } = p;
        return { ...resto, ...(typeof imagem === "string" && !imagem.startsWith("data:") ? { imagem } : {}) };
    });
    const cats = categorias.map(({ docId, atualizadoEm, ...c }) => ({ ...c, id: c.id || docId }));
    return { produtos: leve, categorias: cats, completo, atualizadoEm: new Date().toISOString(), versao: 1 };
}

// ─── FOTOS LEVES ─────────────────────────────────────────────────────────────
// As fotos ficam FORA do documento do produto (antes cada visita baixava as fotos de
// todos os produtos: dezenas de MB e a cota gratuita do Firebase estourava).
//   configuracoes/mini-<id>     → miniatura (~480 px) — site e listas do painel
//   configuracoes/foto-<id>     → foto original (até 1000 px) — Post do dia
//   configuracoes/fotopost-<id> → foto trocada só para o Post do dia
// (em "configuracoes": leitura pública e escrita só do admin, pelas regras que já existem)
// O produto guarda só fotoV (versão). A miniatura é baixada só quando aparece na tela e
// fica guardada no celular (IndexedDB) para as próximas visitas.
const FOTO_CARREGANDO = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="#efe6d8"/></svg>');
const Fotos = {
    _db: null,
    _mem: new Map(),
    _abrir() {
        if (!this._db) this._db = new Promise((ok, erro) => {
            const r = indexedDB.open("usina", 2);
            r.onupgradeneeded = () => {
                const db = r.result;
                if (!db.objectStoreNames.contains("cache")) db.createObjectStore("cache");
                if (!db.objectStoreNames.contains("fotos")) db.createObjectStore("fotos");
            };
            r.onsuccess = () => ok(r.result);
            r.onerror = () => erro(r.error);
        });
        return this._db;
    },
    async _ler(k) {
        try { const db = await this._abrir(); return await new Promise((ok) => { const g = db.transaction("fotos").objectStore("fotos").get(k); g.onsuccess = () => ok(g.result || null); g.onerror = () => ok(null); }); }
        catch (e) { return null; }
    },
    async _gravar(k, v) { try { const db = await this._abrir(); db.transaction("fotos", "readwrite").objectStore("fotos").put(v, k); } catch (e) { /* sem espaço */ } },
    async _doc(tipo, id, v) {
        const k = `${tipo}-${id}-${v}`;
        if (this._mem.has(k)) return this._mem.get(k);
        const prom = (async () => {
            let img = await this._ler(k);
            if (!img) {
                try { const d = await Dados.obter("configuracoes", `${tipo}-${id}`); img = (d && d.img) || ""; } catch (e) { img = ""; }
                if (img) this._gravar(k, img);
            }
            return img;
        })();
        this._mem.set(k, prom);
        const img = await prom;
        if (!img) this._mem.delete(k); // não guarda falha (tenta de novo depois)
        return img;
    },
    padrao: (p) => (p && p.imagem) || "assets/logo-usina.png",
    async mini(p) { if (!p || !p.fotoV) return this.padrao(p); return (await this._doc("mini", p.id, p.fotoV)) || this.padrao(p); },
    async grande(p) { if (!p || !p.fotoV) return this.padrao(p); return (await this._doc("foto", p.id, p.fotoV)) || (await this.mini(p)); },
    async post(p) {
        if (p && p.postFotoV) { const f = await this._doc("fotopost", p.id, p.postFotoV); if (f) return f; }
        if (p && p.postFoto) return p.postFoto;
        return this.grande(p);
    },
    // Atributos do <img>: produto com foto separada carrega só quando aparece na tela
    attr(p) {
        if (p && p.fotoV) return `src="${FOTO_CARREGANDO}" data-foto="${p.id}" data-fotov="${p.fotoV}"`;
        return `src="${escaparHtml(this.padrao(p))}"`;
    },
    _obs: null,
    ligar() {
        if (this._obs || typeof IntersectionObserver === "undefined") return;
        this._obs = new IntersectionObserver((ents) => ents.forEach((en) => {
            if (!en.isIntersecting) return;
            const img = en.target; this._obs.unobserve(img);
            const id = Number(img.dataset.foto), v = img.dataset.fotov;
            img.removeAttribute("data-foto");
            this.mini({ id, fotoV: v }).then((src) => { if (src) img.src = src; });
        }), { rootMargin: "400px 0px" });
        const ver = (raiz) => raiz.querySelectorAll && raiz.querySelectorAll("img[data-foto]").forEach((i) => this._obs.observe(i));
        ver(document);
        new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType !== 1) return; if (n.matches && n.matches("img[data-foto]")) this._obs.observe(n); else ver(n); }))).observe(document.body, { childList: true, subtree: true });
    },
    // Miniatura a partir da foto grande (no navegador)
    miniatura(dataUrl, max = 480, q = 0.7) {
        return new Promise((ok, erro) => {
            const img = new Image();
            img.onload = () => {
                const e = Math.min(1, max / Math.max(img.width, img.height));
                const cv = document.createElement("canvas");
                cv.width = Math.round(img.width * e); cv.height = Math.round(img.height * e);
                const ctx = cv.getContext("2d"); ctx.imageSmoothingQuality = "high"; ctx.drawImage(img, 0, 0, cv.width, cv.height);
                ok(cv.toDataURL("image/jpeg", q));
            };
            img.onerror = () => erro(new Error("foto"));
            img.src = dataUrl;
        });
    },
    // Grava a foto de um produto (admin): original + miniatura; devolve os campos do produto
    async gravar(id, dataUrl) {
        const mini = await this.miniatura(dataUrl);
        const v = String(Date.now());
        await Dados.salvar("configuracoes", `foto-${id}`, { img: dataUrl });
        await Dados.salvar("configuracoes", `mini-${id}`, { img: mini });
        const k = (t) => `${t}-${id}-${v}`;
        this._gravar(k("mini"), mini); this._gravar(k("foto"), dataUrl);
        this._mem.set(k("mini"), Promise.resolve(mini)); this._mem.set(k("foto"), Promise.resolve(dataUrl));
        return { imagem: "", fotoV: v };
    },
    async gravarPost(id, dataUrl) {
        const v = String(Date.now());
        await Dados.salvar("configuracoes", `fotopost-${id}`, { img: dataUrl });
        this._gravar(`fotopost-${id}-${v}`, dataUrl); this._mem.set(`fotopost-${id}-${v}`, Promise.resolve(dataUrl));
        return { postFoto: "", postFotoV: v };
    },
};

// ─── FOTOS DO TOPO E LOGO (editáveis no painel) ──────────────────────────────
// Ficam em configuracoes/site-<slot> (como as fotos dos produtos); a config guarda só a versão
// (config.siteImgs = { topo1: "1765…", logo: "…" }). Cada celular baixa uma vez e guarda (IndexedDB).
const SITE_IMGS = {
    topo1: "assets/produtos/frango-maquina.jpg",
    topo2: "assets/produtos/vazio.jpg",
    topo3: "assets/produtos/espeto-misto.jpg",
    logo: "assets/logo-usina.png",
};
async function siteImg(config, slot) {
    const v = config && config.siteImgs && config.siteImgs[slot];
    if (!v) return SITE_IMGS[slot];
    return (await Fotos._doc("site", slot, v)) || SITE_IMGS[slot];
}
async function gravarSiteImg(slot, dataUrl) {
    const v = String(Date.now());
    await Dados.salvar("configuracoes", `site-${slot}`, { img: dataUrl });
    Fotos._gravar(`site-${slot}-${v}`, dataUrl);
    Fotos._mem.set(`site-${slot}-${v}`, Promise.resolve(dataUrl));
    return v;
}

