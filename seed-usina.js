// ═════════════════════════════════════════════════════════════════════════════
//  USINA DOS ASSADOS — DADOS INICIAIS DA DEMONSTRAÇÃO (loja e painel)
//  Desenvolvido por TF Solutions
// ═════════════════════════════════════════════════════════════════════════════
(() => {
// ─── DADOS INICIAIS DA DEMONSTRAÇÃO ──────────────────────────────────────────
// Cardápio real da Usina dos Assados (artes do WhatsApp Business, dez/2026).
// Fotos: as do Instagram da Usina; os itens sem foto própria usam a arte "Foto em breve".
const IMG = "assets/produtos/";

const SEED_CATEGORIAS = [
    { id: "frango", nome: "Frango", icone: "fa-drumstick-bite", ordem: 1 },
    { id: "gado", nome: "Gado", icone: "fa-cow", ordem: 2 },
    { id: "suino", nome: "Suíno", icone: "fa-bacon", ordem: 3 },
    { id: "acompanhamentos", nome: "Acompanhamentos", icone: "fa-bowl-rice", ordem: 4 },
    { id: "bebidas", nome: "Bebidas", icone: "fa-bottle-water", ordem: 5 },
];

const p = (id, categoria, nome, descricao, imagem, preco, estoque, extra = {}) => ({
    id, categoria, nome, descricao, imagem: IMG + imagem, preco,
    estoque, estoqueMinimo: 3, ativo: true, destaque: false, ...extra,
});

const SEED_PRODUTOS = [
    // Frango
    p(1, "frango", "Frango de máquina com polenta", "Frango inteiro assado na máquina, douradinho e suculento. Acompanha porção de polenta frita.", "frango-maquina.jpg", 55, 12, { destaque: true }),
    p(2, "frango", "Meio galeto", "Meio galeto assado na brasa, temperado na casa.", "frango-maquina.jpg", 27, 10),
    p(3, "frango", "Sobrecoxa (unidade)", "Sobrecoxa assada na brasa.", "frango-maquina.jpg", 7, 30),
    p(4, "frango", "Coxa e sobrecoxa (unidade)", "Coxa com sobrecoxa assada na brasa.", "frango-maquina.jpg", 9, 30),
    p(5, "frango", "Filé com bacon medalhão (unidade)", "Medalhão de filé de frango enrolado no bacon.", "foto-em-breve.jpg", 6, 30),
    p(6, "frango", "Espeto de coração", "Espeto de coraçãozinho de frango bem temperado.", "espeto-misto.jpg", 22, 10),
    // Gado
    p(10, "gado", "Vazio", "Vazio assado no espeto, macio e cheio de sabor. Sabor e qualidade.", "vazio.jpg", 70, 8, { destaque: true }),
    p(11, "gado", "Costela", "Costela gaúcha assada lentamente no fogo de chão.", "carne-brasa.jpg", 57, 8, { destaque: true }),
    p(12, "gado", "Costela desossada", "Costela sem osso, assada devagar e desmanchando.", "carne-brasa.jpg", 60, 8),
    p(13, "gado", "Ripa da chuleta", "Ripa da chuleta assada na brasa.", "carne-brasa.jpg", 65, 6),
    p(14, "gado", "Alcatra", "Alcatra assada no espeto, no ponto que você gosta.", "carne-brasa.jpg", 75, 6),
    p(15, "gado", "Maminha", "Maminha assada no espeto, macia e suculenta.", "carne-brasa.jpg", 80, 6),
    p(16, "gado", "1/2 espeto de costela", "Meio espeto de costela gaúcha.", "carne-brasa.jpg", 30, 10),
    p(17, "gado", "1/2 espeto de vazio", "Meio espeto de vazio.", "vazio.jpg", 35, 10),
    p(18, "gado", "Alcatra (medalhão 500g)", "Medalhões de alcatra, 500g.", "carne-brasa.jpg", 38, 10, { peso: 500, pesoUnidade: "g" }),
    p(19, "gado", "Maminha (medalhão 500g)", "Medalhões de maminha, 500g.", "carne-brasa.jpg", 40, 10, { peso: 500, pesoUnidade: "g" }),
    // Suíno
    p(20, "suino", "Costelinha", "Costelinha de porco assada, crocante por fora e macia por dentro.", "foto-em-breve.jpg", 50, 8),
    p(21, "suino", "Lombacon medalhão (unidade)", "Medalhão de lombo enrolado no bacon.", "foto-em-breve.jpg", 7, 30),
    p(22, "suino", "Salsichão Borrússia (unidade)", "Salsichão Borrússia assado na brasa.", "espeto-misto.jpg", 4, 40),
    p(23, "suino", "Linguiça Jiboia 500g", "Linguiça Jiboia, 500g.", "espeto-misto.jpg", 25, 10, { peso: 500, pesoUnidade: "g" }),
    p(24, "suino", "Espeto misto Xicho", "Espeto misto com carne, frango, linguiça e salsichão. Para agradar a todos no almoço do final de semana.", "espeto-misto.jpg", 55, 10, { destaque: true }),
    // Acompanhamentos
    p(30, "acompanhamentos", "Porção de arroz", "Arroz soltinho, feito na hora.", "arroz.jpg", 5, 30, { tamanhos: [{ nome: "Pequena", preco: 5 }, { nome: "Grande", preco: 8 }] }),
    p(31, "acompanhamentos", "Porção de aipim", "Aipim cozido e macio.", "foto-em-breve.jpg", 7, 20, { tamanhos: [{ nome: "Pequena", preco: 7 }, { nome: "Grande", preco: 12 }] }),
    p(32, "acompanhamentos", "Porção de polenta", "Polenta frita sequinha.", "foto-em-breve.jpg", 7, 20),
    p(33, "acompanhamentos", "Pão de alho", "Pão de alho assado na brasa.", "foto-em-breve.jpg", 5, 30),
    p(34, "acompanhamentos", "Maionese", "Salada de maionese caseira. Sabor e qualidade.", "maionese.jpg", 10, 20, { tamanhos: [{ nome: "Pequena", preco: 10 }, { nome: "Grande", preco: 15 }] }),
    p(35, "acompanhamentos", "Salada mista", "Salada verde sempre fresquinha: alface, rúcula, beterraba e tomate.", "salada-verde.jpg", 14, 15),
    p(36, "acompanhamentos", "Queijo coalho", "Espetinho de queijo coalho assado.", "foto-em-breve.jpg", 6, 20),
    p(37, "acompanhamentos", "Salpicão", "Salpicão de frango cremoso.", "maionese.jpg", 14, 15),
    // Bebidas
    p(40, "bebidas", "Coca-Cola 2L", "", "bebida.jpg", 15, 24),
    p(41, "bebidas", "Coca-Cola Zero 2L", "", "bebida.jpg", 15, 12),
    p(42, "bebidas", "Fanta Laranja 2L", "", "bebida.jpg", 13, 12),
    p(43, "bebidas", "Sprite 2L", "", "bebida.jpg", 13, 12),
    p(44, "bebidas", "Fruki Guaraná 2L", "", "bebida.jpg", 13, 12),
    p(45, "bebidas", "Refrigerante lata", "", "bebida.jpg", 6, 36, { opcaoInclusa: { label: "Escolha o sabor", opcoes: ["Coca-Cola", "Coca-Cola Zero", "Guaraná", "Fanta Laranja"] } }),
    p(46, "bebidas", "Água sem gás 500ml", "", "bebida.jpg", 3, 24),
    p(47, "bebidas", "Água com gás 500ml", "", "bebida.jpg", 3, 24),
    p(48, "bebidas", "Cerveja latão", "", "bebida.jpg", 6, 36),
];

// Tele-entrega em Cachoeirinha (valores de exemplo — editáveis no painel)
const SEED_FRETE = [
    { bairro: "Vila Imbuí", valor: 5 },
    { bairro: "Centro (Cachoeirinha)", valor: 6 },
    { bairro: "Parque da Matriz", valor: 6 },
    { bairro: "Granja Esperança", valor: 7 },
    { bairro: "Vista Alegre", valor: 7 },
    { bairro: "Jardim Betânia", valor: 8 },
    { bairro: "Campo Belo", valor: 8 },
    { bairro: "Girassóis", valor: 8 },
    { bairro: "Parque Marechal Rondon", valor: 9 },
    { bairro: "Gravataí (próximo à divisa)", valor: 12 },
];

const SEED_CONFIG = {
    periodoSoRetirada: { ativo: false, inicio: "", fim: "", motivo: "", avisarAntes: 3, retiradaInicio: "", retiradaFim: "", aviso: "" },
    nomeLoja: "Usina dos Assados",
    nomeDona: "",
    whatsapp: "5551995003885",
    heroTag: "Churrasco • À la minuta • Petiscos",
    heroTitulo: "Churrasco pronto para você levar",
    heroSubtitulo: "Muito sabor e qualidade. Sábados e domingos, das 9h30 às 14h30, com tele-entrega em Cachoeirinha.",
    ifood: "",
    aviso: "🔥 Demonstração: pedidos liberados a qualquer hora • Na Usina: sábado e domingo, das 9h30 às 14h30",
    vitrineNatal: false,
    natalTitulo: "",
    natalAviso: "",
    lojaAberta: true,
    entregaDisponivel: true,
    retiradaDisponivel: true,
    endereco: "Cachoeirinha/RS",
    // Demonstração: aberto todos os dias para o cliente testar o pedido a qualquer hora.
    // Na loja de verdade: retiradaDias [0, 6] (sáb. e dom.), das 09:30 às 14:30.
    retiradaDias: [0, 1, 2, 3, 4, 5, 6],
    retiradaHoraInicio: "00:00",
    retiradaHoraFim: "23:59",
    retiradaIntervalo: 30,
    teleJanelas: [{ inicio: "00:00", fim: "23:59" }],
    teleDias: [0, 1, 2, 3, 4, 5, 6],
    teleSegundaTaxa: 0,
    pedidoMinimo: 20,
    freteGratisAcima: 150,
    fretes: SEED_FRETE,
    instagram: "usina_dos_assados",
    telefoneFixo: "(51) 3041-3823",
    sobreTexto: "Na Usina dos Assados o churrasco é feito do jeito gaúcho: carne escolhida, fogo no ponto e tempero da casa. Frango de máquina, costela, vazio, espetos e acompanhamentos fresquinhos, prontos para você levar ou receber em casa no final de semana.",
};

const SEED_CUPONS = [
    { id: "USINA10", codigo: "USINA10", tipo: "percentual", valor: 10, valorMinimo: 80, ativo: true },
];



// ─── HISTÓRICO DA DEMONSTRAÇÃO (formato do painel) ───────────────────────────
// Pedidos, vendas de balcão, despesas, estoque e avaliações dos últimos 60 dias,
// para o painel já abrir com relatórios e gráficos preenchidos. A Usina abre sáb. e dom.
const TS = (d) => ({ __ts: new Date(d).getTime() });
const isoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const CLIENTES = ["Maria Souza", "João Pereira", "Ana Paula Lima", "Carlos Eduardo", "Fernanda Rocha", "Rafael Martins", "Juliana Alves", "Paulo Ricardo",
    "Luciana Costa", "Marcos Vinícius", "Patrícia Gomes", "Roberto Silva", "Camila Fernandes", "Diego Oliveira", "Sandra Ribeiro", "André Santos",
    "Tatiane Moraes", "Everton Pires", "Cristiane Dias", "Leandro Machado"];
const RUAS = ["Rua Flores da Cunha", "Av. General Flores da Cunha", "Rua Sapucaia", "Rua Cachoeira do Sul", "Rua Tapes", "Rua Arroio Grande", "Rua Taquari", "Rua Canela"];

function produtoNoFormatoDoPainel(x) {
    const custoPct = x.categoria === "bebidas" ? 0.62 : x.categoria === "acompanhamentos" ? 0.38 : 0.52;
    const tams = Array.isArray(x.tamanhos) && x.tamanhos.length ? x.tamanhos : [{ nome: "", preco: x.preco }];
    return {
        ...x,
        tamanhos: tams.map((t) => ({ ...t, custo: Math.round(t.preco * custoPct * 100) / 100 })),
        selo: x.destaque ? "maisPedido" : "",
        estoque: null,
    };
}

function gerarHistoricoPainel(produtos) {
    let semente = 7;
    const rnd = () => { semente = (semente * 9301 + 49297) % 233280; return semente / 233280; };
    const esc = (a) => a[Math.floor(rnd() * a.length)];
    const pedidos = {}, vendas = {}, caixa = {};
    const hoje = new Date();
    const vendaveis = produtos.filter((x) => x.categoria !== "bebidas" || rnd() > 0.4);
    const pesados = produtos.filter((x) => ["frango", "gado", "suino"].includes(x.categoria));
    const bebidas = produtos.filter((x) => x.categoria === "bebidas");
    const montarItens = () => {
        const itens = [];
        const principal = esc(pesados);
        itens.push(principal);
        if (rnd() > 0.35) itens.push(esc(vendaveis));
        if (rnd() > 0.5) itens.push(esc(bebidas));
        return itens.map((pr) => {
            const t = pr.tamanhos.length > 1 ? pr.tamanhos[Math.floor(rnd() * pr.tamanhos.length)] : pr.tamanhos[0];
            return { nome: pr.nome, tamanho: pr.tamanhos.length > 1 ? t.nome : "", quantidade: rnd() > 0.78 ? 2 : 1, preco: t.preco, produtoId: pr.id, detalhes: "", extras: 0, adicionais: [], opcao: "" };
        });
    };
    let nPed = 0, nVen = 0, nCx = 0;
    const formas = ["Pix", "Pix", "Pix", "Dinheiro", "Cartão de crédito", "Cartão de débito"];
    for (let d = 59; d >= 1; d--) {
        const dia = new Date(hoje); dia.setDate(hoje.getDate() - d); dia.setHours(0, 0, 0, 0);
        const sem = dia.getDay();
        const fds = sem === 0 || sem === 6;
        const gasto = new Date(dia); gasto.setHours(8, 10, 0, 0);
        if (fds) {
            const qPed = 16 + Math.floor(rnd() * 12);
            for (let i = 0; i < qPed; i++) {
                const h = new Date(dia); h.setHours(9, 30 + Math.floor(rnd() * 290), Math.floor(rnd() * 59), 0);
                const itens = montarItens();
                const entrega = rnd() > 0.45;
                const fr = entrega ? esc(SEED_FRETE) : null;
                const subtotal = itens.reduce((a, it) => a + it.preco * it.quantidade, 0);
                const taxa = entrega && subtotal < 150 ? fr.valor : 0;
                const origem = rnd() > 0.3 ? "site" : "whatsapp";
                const cancel = rnd() > 0.97;
                const codigo = "US" + Math.floor(rnd() * 1e6).toString(36).toUpperCase().padStart(4, "X");
                pedidos["h" + String(++nPed).padStart(5, "0")] = {
                    numero: i + 1, codigo, dia: isoDia(dia), criadoEm: TS(h), origem,
                    tipo: entrega ? "entrega" : "retirada", bairro: entrega ? fr.bairro : "",
                    cliente: esc(CLIENTES), telefone: "5551" + (990000000 + Math.floor(rnd() * 9999999)),
                    endereco: entrega ? { rua: esc(RUAS), numero: String(10 + Math.floor(rnd() * 900)), bairro: fr.bairro, cep: "" } : null,
                    observacoes: rnd() > 0.85 ? "Carne bem passada, por favor" : "", talher: false, troco: "",
                    pagamento: esc(formas), status: cancel ? "cancelado" : "entregue", pago: !cancel,
                    pagoEm: cancel ? null : TS(h.getTime() + 40 * 60000),
                    etapas: { preparo: TS(h.getTime() + 4 * 60000), saiu: TS(h.getTime() + 25 * 60000), entregue: TS(h.getTime() + 48 * 60000) },
                    itens, qtdItens: itens.reduce((a, it) => a + it.quantidade, 0),
                    subtotal, desconto: 0, taxaEntrega: taxa, total: subtotal + taxa,
                };
            }
            const qVen = 8 + Math.floor(rnd() * 8);
            for (let i = 0; i < qVen; i++) {
                const h = new Date(dia); h.setHours(9, 40 + Math.floor(rnd() * 280), 0, 0);
                const itens = montarItens().map((it) => ({ nome: it.nome + (it.tamanho ? ` (${it.tamanho})` : ""), preco: it.preco, qtd: it.quantidade, docId: String(it.produtoId) }));
                const total = itens.reduce((a, it) => a + it.preco * it.qtd, 0);
                const forma = esc(["pix", "pix", "dinheiro", "credito", "debito"]);
                vendas["v" + String(++nVen).padStart(5, "0")] = {
                    itens, subtotal: total, desconto: 0, total,
                    pagamentos: [{ forma, valor: total }],
                    pagamento: { dinheiro: "Dinheiro", pix: "Pix", debito: "Débito", credito: "Crédito" }[forma],
                    cliente: null, cupom: null, criadoEm: TS(h),
                };
            }
            caixa["c" + String(++nCx).padStart(5, "0")] = { tipo: "saida", categoria: "Entregador / tele", descricao: "Tele do dia", valor: 60 + Math.round(rnd() * 25), forma: "PIX", data: TS(new Date(dia).setHours(15, 0, 0, 0)), criadoEm: TS(gasto) };
        }
        const add = (categoria, descricao, valor, forma = "PIX") => { caixa["c" + String(++nCx).padStart(5, "0")] = { tipo: "saida", categoria, descricao, valor, forma, data: TS(gasto), criadoEm: TS(gasto) }; };
        if (sem === 5) add("Carnes (gado e suíno)", "Frigorífico: costela, vazio, alcatra, maminha e costelinha", 1150 + Math.round(rnd() * 350), "Boleto");
        if (sem === 5) add("Frango", "Frangos e galetos", 420 + Math.round(rnd() * 120));
        if (sem === 5) add("Carvão e lenha", "Carvão e lenha para o fim de semana", 130 + Math.round(rnd() * 50));
        if (sem === 4) add("Bebidas", "Reposição de refrigerantes, água e cerveja", 260 + Math.round(rnd() * 90));
        if (sem === 4 && rnd() > 0.4) add("Embalagens e descartáveis", "Marmitas de alumínio, potes e sacolas", 80 + Math.round(rnd() * 40));
        if (sem === 4 && rnd() > 0.5) add("Acompanhamentos (arroz, maionese...)", "Arroz, batata, maionese, aipim e verduras", 140 + Math.round(rnd() * 60));
        if (dia.getDate() === 10) add("Energia, água e gás", "Botijão de gás", 125, "Dinheiro");
        if (dia.getDate() === 15) add("Energia, água e gás", "Conta de luz", 310, "Boleto");
        if (dia.getDate() === 5) add("Aluguel", "Aluguel do ponto", 1400, "Transferência");
        if (dia.getDate() === 20) add("Taxas de cartão / maquininha", "Taxas da maquininha", 95 + Math.round(rnd() * 40));
    }
    // Pedidos de hoje em várias etapas (para mostrar o painel de pedidos funcionando)
    const agora = Date.now();
    const pr = (id) => produtos.find((x) => x.id === id);
    const it = (id, q = 1, tam) => { const x = pr(id); const t = tam ? x.tamanhos.find((y) => y.nome === tam) : x.tamanhos[0]; return { nome: x.nome, tamanho: tam || "", quantidade: q, preco: t.preco, produtoId: id, detalhes: "", extras: 0, adicionais: [], opcao: "" }; };
    const hojeIso = isoDia(new Date());
    const pedHoje = [
        { min: 52, cliente: "Seu João Pereira", tipo: "retirada", status: "entregue", pago: true, pagamento: "Dinheiro", itens: [it(10), it(24), it(30, 2, "Grande")] },
        { min: 31, cliente: "Fernanda Rocha", tipo: "entrega", bairro: "Parque da Matriz", status: "saiu", pago: true, pagamento: "Pix", itens: [it(11), it(34, 1, "Grande"), it(40)] },
        { min: 14, cliente: "Carlos Eduardo", tipo: "entrega", bairro: "Vila Imbuí", status: "preparo", pago: false, pagamento: "Cartão de crédito", itens: [it(1), it(33, 2), it(44)] },
        { min: 4, cliente: "Maria Aparecida Souza", tipo: "entrega", bairro: "Centro (Cachoeirinha)", status: "recebido", pago: false, pagamento: "Pix", obs: "Casa de esquina, portão verde", itens: [it(1), it(34, 1, "Grande"), it(40)] },
    ];
    pedHoje.forEach((x, i) => {
        const subtotal = x.itens.reduce((a, y) => a + y.preco * y.quantidade, 0);
        const fr = x.bairro ? SEED_FRETE.find((f) => f.bairro === x.bairro) : null;
        const taxa = fr ? fr.valor : 0;
        const cr = agora - x.min * 60000;
        pedidos["hoje" + i] = {
            numero: i + 1, codigo: ["US7K2M", "US3PQ8", "US9TRB", "US4HXZ"][i], dia: hojeIso, criadoEm: TS(cr), origem: "site",
            tipo: x.tipo, bairro: x.bairro || "", cliente: x.cliente, telefone: "5551998765432",
            endereco: x.tipo === "entrega" ? { rua: esc(RUAS), numero: String(100 + i * 37), bairro: x.bairro, cep: "" } : null,
            observacoes: x.obs || "", talher: false, troco: "", pagamento: x.pagamento, status: x.status, pago: x.pago,
            pagoEm: x.pago ? TS(cr + 20 * 60000) : null,
            etapas: x.status === "recebido" ? {} : { preparo: TS(cr + 3 * 60000), ...(x.status !== "preparo" ? { saiu: TS(cr + 20 * 60000) } : {}), ...(x.status === "entregue" ? { entregue: TS(cr + 40 * 60000) } : {}) },
            itens: x.itens, qtdItens: x.itens.reduce((a, y) => a + y.quantidade, 0), subtotal, desconto: 0, taxaEntrega: taxa, total: subtotal + taxa,
        };
    });
    return { pedidos, vendas, caixa };
}

const SEED_ESTOQUE = [
    ["Carnes", "Costela gaúcha", "kg", 18, 10], ["Carnes", "Vazio", "kg", 9, 6], ["Carnes", "Alcatra", "kg", 4, 5], ["Carnes", "Maminha", "kg", 6, 4],
    ["Carnes", "Costelinha suína", "kg", 7, 4], ["Carnes", "Linguiça Jiboia", "pacote", 12, 6], ["Carnes", "Salsichão Borrússia", "kg", 5, 3],
    ["Frango", "Frango inteiro", "unidade", 22, 15], ["Frango", "Galeto", "unidade", 10, 8], ["Frango", "Coração de frango", "kg", 2, 3],
    ["Carvão e lenha", "Carvão (saco 5 kg)", "pacote", 6, 4], ["Carvão e lenha", "Lenha (feixe)", "unidade", 3, 2],
    ["Acompanhamentos", "Arroz", "kg", 15, 10], ["Acompanhamentos", "Maionese (batata)", "kg", 8, 5], ["Acompanhamentos", "Aipim", "kg", 6, 4], ["Acompanhamentos", "Farinha de polenta", "kg", 4, 3],
    ["Bebidas", "Coca-Cola 2L", "unidade", 18, 12], ["Bebidas", "Refrigerante lata", "lata", 40, 24], ["Bebidas", "Cerveja latão", "lata", 30, 24], ["Bebidas", "Água 500ml", "unidade", 20, 12],
    ["Embalagens", "Marmita de alumínio", "pacote", 3, 4], ["Embalagens", "Pote de maionese", "pacote", 5, 3], ["Embalagens", "Sacola", "pacote", 4, 2],
];

const SEED_AVALIACOES = [
    [5, "Ana Paula", "Costela desmanchando e a maionese é a melhor de Cachoeirinha! Chegou quentinho.", 2],
    [5, "Roberto", "Frango de máquina sequinho e bem temperado. Todo domingo é daqui.", 6],
    [4, "Juliana", "Muito bom, só demorou um pouco no domingo, mas valeu a pena.", 9],
    [5, "Everton", "Vazio no ponto certo. Pedido fácil pelo site e já chegou no WhatsApp.", 13],
    [5, "Cristiane", "Atendimento nota 10 e o espeto misto serve bem 3 pessoas.", 20],
];

function criarBanco() {
    const idx = (lista, campo) => Object.fromEntries(lista.map((x, i) => [String(x[campo] ?? i), x]));
    const produtos = SEED_PRODUTOS.map(produtoNoFormatoDoPainel);
    const h = gerarHistoricoPainel(produtos);
    const agora = Date.now();
    const banco = {
        produtos: idx(produtos, "id"),
        categorias: idx(SEED_CATEGORIAS, "id"),
        cupons: idx(SEED_CUPONS, "id"),
        configuracoes: { geral: {
            ...SEED_CONFIG,
            taxasEntrega: SEED_FRETE.map((f) => ({ bairro: f.bairro, taxa: f.valor })),
            aceitarOutrosBairros: true, entregaGratis: [], horarioAtivo: false, lojaPausada: false,
            horarios: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ aberto: d === 0 || d === 6, abre: "09:30", fecha: "14:30", pausaIni: "", pausaFim: "" })),
            tempoEntrega: "40 a 50 minutos", enderecoLoja: "Cachoeirinha/RS",
            corPrimaria: "#b8321f", corSecundaria: "#1f1d1b", corDestaque: "#f0d7a4",
            linkCatalogo: "https://fabricior13.github.io/usina-do-assado/",
            complementosLoja: [], adicionaisLoja: [{ nome: "Farofa", preco: 4 }, { nome: "Vinagrete", preco: 3 }, { nome: "Molho chimichurri", preco: 3 }, { nome: "Pão de alho extra", preco: 5 }], indisponiveis: [],
        } },
        pedidos: h.pedidos,
        vendas: h.vendas,
        caixa: h.caixa,
        estoque: Object.fromEntries(SEED_ESTOQUE.map(([grupo, nome, unidade, quantidade, minimo], i) => ["e" + String(i).padStart(3, "0"), { grupo, nome, unidade, quantidade, minimo, vinculos: [], ingrediente: "", porMl: false, criadoEm: TS(agora - 40 * 864e5) }])),
        estoqueMov: {},
        avaliacoes: Object.fromEntries(SEED_AVALIACOES.map(([nota, nome, comentario, dias], i) => ["a" + i, { nota, nome, comentario, permitirPublicar: true, aprovada: nota >= 5, criadoEm: TS(agora - dias * 864e5) }])),
        contadores: {},
        _versao: VERSAO,
    };
    try { localStorage.setItem("usina_demo_v1", JSON.stringify(banco)); } catch (e) { /* sem espaço */ }
    return banco;
}

// Banco salvo por uma versão antiga da demonstração: recria (o cliente nunca vê dados quebrados)
const VERSAO = 3;
function completar(banco) {
    if (banco._versao === VERSAO) return banco;
    const novo = criarBanco();
    Object.keys(banco).forEach((k) => delete banco[k]);
    Object.assign(banco, novo);
    return banco;
}

window.UsinaSeed = { IMG, SEED_CATEGORIAS, SEED_PRODUTOS, SEED_FRETE, SEED_CONFIG, SEED_CUPONS, criarBanco, completar, VERSAO };
})();
