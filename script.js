// ═════════════════════════════════════════════════════════════════════════════
//  OLIMPO ESPECIARIAS — Loja (catálogo, carrinho, frete por bairro e WhatsApp)
//  Base: catálogo Mamona's Açaí — TF Solutions
// ═════════════════════════════════════════════════════════════════════════════

document.addEventListener("DOMContentLoaded", async () => {
    const $ = (id) => document.getElementById(id);

    // ─── CARREGAR DADOS ──────────────────────────────────────────────────────
    let produtos = [], categorias = [], cupons = [], config = { ...CONFIG_PADRAO };
    // Guarda o último cardápio no celular (IndexedDB): se a internet ou o banco falharem,
    // a cliente ainda vê o cardápio em vez de uma tela vazia.
    const cacheCardapio = {
        _abrir() { return Fotos._abrir(); },
        async ler() { try { const db = await this._abrir(); return await new Promise((ok) => { const r = db.transaction("cache").objectStore("cache").get("cardapio"); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); } catch (e) { return null; } },
        async gravar(v) { try { const db = await this._abrir(); db.transaction("cache", "readwrite").objectStore("cache").put(v, "cardapio"); } catch (e) { /* sem espaço: segue */ } },
    };
    let usandoCache = false;
    const comTempo = (prom, ms) => Promise.race([prom, new Promise((_, erro) => setTimeout(() => erro(new Error("demorou")), ms))]);
    try {
        // 1º: o "cardápio resumido" (1 leitura só). Se não existir ou estiver incompleto,
        // busca os produtos ligados um a um (jeito antigo, mais pesado).
        const [folha, cups, conf] = await comTempo(Promise.all([
            Dados.obter("configuracoes", "cardapio").catch(() => null), Dados.listar("cupons"), Dados.obter("configuracoes", "geral"),
        ]), 25000);
        let prods, cats;
        if (folha && folha.completo && Array.isArray(folha.produtos) && folha.produtos.length) { prods = folha.produtos; cats = folha.categorias || []; }
        else [prods, cats] = await comTempo(Promise.all([Dados.listarOnde("produtos", "ativo", "==", true), Dados.listar("categorias")]), 25000);
        produtos = prods.filter((x) => x.ativo !== false).map((x) => ({ ...x, id: Number(x.id) }));
        categorias = cats.sort((a, b) => (a.ordem || 99) - (b.ordem || 99));
        cupons = cups;
        if (conf) config = atualizarTextosAntigos({ ...CONFIG_PADRAO, ...conf });
        cacheCardapio.gravar({ em: Date.now(), produtos, categorias, cupons, conf: conf || null });
    } catch (e) {
        console.error("Erro ao carregar dados da loja:", e);
        const c = await cacheCardapio.ler();
        if (c && Array.isArray(c.produtos) && c.produtos.length) {
            usandoCache = true;
            produtos = c.produtos; categorias = c.categorias || []; cupons = c.cupons || [];
            if (c.conf) config = atualizarTextosAntigos({ ...CONFIG_PADRAO, ...c.conf });
        }
    }
    // Nada carregou (nem do celular): avisa e oferece tentar de novo, em vez de tela vazia
    if (!produtos.length) {
        const aviso = document.createElement("div");
        aviso.className = "erro-carregar";
        aviso.innerHTML = `<p><strong>Não conseguimos carregar o cardápio agora.</strong></p><p>Pode ser a internet. Toque para tentar de novo — ou chame a gente no WhatsApp.</p><button type="button" class="btn btn-ouro" onclick="location.reload()">Tentar de novo</button>`;
        const cab = document.querySelector("header");
        if (cab) cab.after(aviso); else document.body.prepend(aviso);
        const aviso2 = aviso.cloneNode(true); (document.querySelector("main") || document.body).prepend(aviso2);
    } else if (usandoCache) {
        const aviso = document.createElement("div");
        aviso.className = "erro-carregar leve";
        aviso.innerHTML = `<p>Mostrando o cardápio guardado no seu celular (a internet está lenta). <button type="button" class="link-corrigir" onclick="location.reload()">Atualizar</button></p>`;
        (document.querySelector("main") || document.body).prepend(aviso);
    }
    Fotos.ligar(); // fotos dos produtos: só quando aparecem na tela
    const fretes = Array.isArray(config.fretes) ? config.fretes : [];

    // Loja fechada hoje, em pausa (botão do painel) ou no intervalo: mostra o aviso e não aceita pedido
    // Com a loja fechada (ou em pausa), encomenda para outro dia continua aberta: só o pedido para hoje fica parado
    const temProdutoEncomenda = () => produtos.some((x) => x.disponibilidade === "encomenda");
    const motivoFechado = () => {
        const enc = temProdutoEncomenda();
        if (config.lojaAberta === false) return enc
            ? { titulo: "🔒 A loja está fechada agora, mas as encomendas continuam abertas!", texto: "Pedidos para hoje ficam para quando a gente abrir. Encomenda para outro dia você pode fazer agora mesmo: escolha um produto marcado como \"Encomenda\" e a data.", curto: "A loja está fechada agora: pedidos para hoje ficam para quando a gente abrir. Encomendas para outro dia você pode fazer normalmente.", carrinho: "🔒 Loja fechada: agora só encomendas para outro dia." }
            : { titulo: "🔒 A loja está fechada no momento.", texto: "Você pode olhar o cardápio, mas os pedidos pelo site estão fechados. Qualquer dúvida, chame a gente no WhatsApp.", curto: "A loja está fechada no momento: não estamos recebendo pedidos pelo site." };
        const at = situacaoAtendimento(config);
        if (!at.aberto) {
            const volta = at.volta ? ` Voltamos ${at.volta}.` : "";
            const ifood = ifoodLink() ? " Para receber agora, você pode pedir pelo iFood." : "";
            return enc
                ? { titulo: "🌙 Estamos fora do horário de atendimento", texto: `Pedidos para hoje (entrega ou retirada) só no nosso horário.${volta} Encomendas para outro dia você já pode fazer agora: escolha um produto marcado como "Encomenda".${ifoodLink() ? " Quer receber agora? Peça pelo iFood." : ""}`, curto: `🌙 Estamos fora do horário: pedidos para hoje só no nosso horário.${volta} Encomendas para outro dia seguem abertas.${ifood}`, carrinho: `🌙 Fora do horário: agora só encomendas para outro dia.${at.volta ? ` Voltamos ${at.volta}.` : ""}`, ifood: true }
                : { titulo: "🌙 Estamos fora do horário de atendimento", texto: `Você pode olhar o cardápio.${volta}${ifood}`, curto: `🌙 Estamos fora do horário.${volta}${ifood}`, carrinho: `🌙 Fora do horário.${at.volta ? ` Voltamos ${at.volta}.` : ""}`, ifood: true };
        }
        const p = situacaoPausa(config);
        if (p.pausado) return { titulo: `⏸️ ${p.titulo}`, texto: p.texto + (enc ? " Encomendas para outro dia você pode fazer agora." : ""), curto: (p.manual ? "Estamos em pausa agora. Os pedidos para hoje voltam em seguida!" : `Estamos em intervalo. Os pedidos para hoje voltam às ${horaTexto(p.volta)}.`) + (enc ? " Encomendas para outro dia seguem abertas." : ""), pausa: true };
        return null;
    };
    const atualizarDemanda = () => {
        const el = document.getElementById("aviso-demanda");
        if (!el) return;
        el.hidden = !altaDemandaHoje(config);
        if (!el.hidden) el.textContent = avisoSite(config, "altaDemanda");
    };
    const atualizarFechado = () => {
        atualizarDemanda();
        const ap = document.getElementById("aviso-periodo"), tp = avisoPeriodoSite(config);
        if (ap) { ap.hidden = !tp; ap.textContent = tp; }
        const sp = situacaoPausa(config), ai = document.getElementById("aviso-intervalo");
        if (ai) { ai.hidden = !(sp.soRetirada && config.lojaAberta !== false); if (!ai.hidden) ai.textContent = "🏠 " + sp.texto; }
        const f = motivoFechado();
        const caixa = document.getElementById("loja-fechada");
        if (!caixa) return;
        caixa.hidden = !f;
        caixa.classList.toggle("pausa", !!(f && f.pausa));
        if (f) { document.getElementById("loja-fechada-titulo").textContent = f.titulo; document.getElementById("loja-fechada-texto").textContent = f.texto; }
        const bi = document.getElementById("loja-fechada-ifood");
        if (bi) { bi.hidden = !(f && f.ifood && ifoodLink()); if (!bi.hidden) bi.href = ifoodLink(); }
        const aviso = document.getElementById("carrinho-fechado");
        if (aviso) { aviso.hidden = !f; if (f) aviso.textContent = f.carrinho || f.curto; }
    };
    // Confere a pausa a cada minuto (a Dani pode pausar/voltar pelo painel com o site aberto)
    // Pausa, chuva, tele encerrada: o banco avisa quando a Dani muda (sem ficar lendo de minuto em minuto)
    const aplicarAoVivo = (conf) => {
        if (conf) ["lojaAberta", "pausado", "intervaloInicio", "intervaloFim", "teleEncerradaDia", "teleVoltaDia", "teleVoltaHora", "diaDeChuva", "teleTerceirizadaAtiva", "altaDemandaDia", "intervaloRetiradaDia", "intervaloRetiradaDesde", "avisosSite", "siteImgs"].forEach((k) => { config[k] = conf[k]; });
        // Período só retirada: se a Dani ainda não salvou nos Ajustes, continua o padrão (Natal)
        if (conf) config.periodoSoRetirada = conf.periodoSoRetirada || CONFIG_PADRAO.periodoSoRetirada;
        if (conf) aplicarImagensSite();
        atualizarFechado();
        try { atualizarCarrinho(); } catch (e) { /* carrinho ainda não montado */ }
    };
    try { Dados.ouvirDoc("configuracoes", "geral", aplicarAoVivo); } catch (e) { /* sem internet */ }
    setInterval(() => aplicarAoVivo(null), 60 * 1000); // o intervalo de almoço abre/fecha pelo relógio

    // ─── ESTADO ──────────────────────────────────────────────────────────────
    let carrinho = [];
    let etapa = 1;
    let tipoEntrega = config.entregaDisponivel !== false ? "entrega" : "retirada";
    let cupomAplicado = null;
    let categoriaAtiva = null;
    let termoBusca = "";

    // ─── UTILITÁRIOS ─────────────────────────────────────────────────────────
    // Link do iFood (quando a Dani preencheu nos Ajustes): opção de entrega depois do horário da tele
    const ifoodLink = () => { const l = String(config.ifood || "").trim(); return /^https?:\/\//i.test(l) ? l : ""; };
    const linkWhats = (msg) => `https://wa.me/${config.whatsapp}?text=${encodeURIComponent(msg)}`;
    // Aviso flutuante: mensagem curta ("✓ no carrinho") some sozinha; aviso longo fica fixo até a pessoa tocar no X
    const avisar = (texto) => {
        const el = $("aviso-flutuante");
        const fixo = String(texto).length > 60;
        el.textContent = "";
        const span = document.createElement("span");
        span.textContent = texto;
        el.appendChild(span);
        el.classList.toggle("fixo", fixo);
        clearTimeout(avisar._t);
        if (fixo) {
            const x = document.createElement("button");
            x.type = "button"; x.className = "aviso-fechar"; x.setAttribute("aria-label", "Fechar aviso"); x.textContent = "×";
            x.addEventListener("click", () => el.classList.remove("mostrar", "fixo"));
            el.appendChild(x);
        } else avisar._t = setTimeout(() => el.classList.remove("mostrar"), 2600);
        el.classList.add("mostrar");
    };
    const travar = () => document.body.classList.add("travado");
    const destravar = () => document.body.classList.remove("travado");
    const tamanhosDe = (prod) =>
        Array.isArray(prod.tamanhos) && prod.tamanhos.length ? prod.tamanhos : [{ nome: null, preco: Number(prod.preco) || 0 }];
    const temEstoque = (prod) => prod.estoque !== undefined && prod.estoque !== null && prod.estoque !== "";
    const acabou = (prod) => (temEstoque(prod) && Number(prod.estoque) <= 0) || semSaborHoje(prod);
    const qtdNoCarrinho = (id) => carrinho.filter((i) => i.id === id).reduce((a, i) => a + i.quantidade, 0);
    const qtdSaborNoCarrinho = (id, sabor) => carrinho.filter((i) => i.id === id && i.opcao === sabor).reduce((a, i) => a + i.quantidade, 0);
    // Quanto ainda dá para pôr no carrinho desse sabor (null = não controla por sabor)
    const restaDoSabor = (prod, sabor) => {
        const est = estoqueDoSabor(prod, sabor);
        return est === null ? null : Math.max(0, est - qtdSaborNoCarrinho(prod.id, sabor));
    };
    const adicionaisDe = (prod) => (prod?.adicionais?.opcoes || []).filter((a) => a && a.nome);
    const maxAdicionais = (prod) => Math.max(1, Number(prod?.adicionais?.max) || 2);
    const precisaEscolher = (prod) => tamanhosDe(prod).length > 1 || opcoesLigadas(prod).length > 0 || adicionaisDe(prod).length > 0;

    // ─── CONFIGURAÇÕES DA LOJA NA TELA ───────────────────────────────────────
    // Fotos do topo e logo (a Dani troca no painel): troca só quando muda
    const aplicarImagensSite = () => {
        [["topo1", ".hero-foto.f1"], ["topo2", ".hero-foto.f2"], ["topo3", ".hero-foto.f3"], ["logo", ".marca-logo, .sobre-logo"]].forEach(([slot, sel]) => {
            siteImg(config, slot).then((src) => document.querySelectorAll(sel).forEach((el) => { if (el.getAttribute("src") !== src) el.src = src; }));
        });
    };
    const aplicarConfig = () => {
        aplicarImagensSite();
        document.title = `${config.nomeLoja} — Churrasco, à la minuta e petiscos`;
        $("aviso-texto").textContent = avisoDoDia(config);
        $("aviso-topo").hidden = !avisoDoDia(config);
        $("hero-tag").textContent = config.heroTag;
        $("hero-titulo").textContent = config.heroTitulo;
        $("hero-subtitulo").textContent = config.heroSubtitulo;
        const linkIfood = String(config.ifood || "").trim();
        $("selo-ifood").hidden = !/^https?:\/\//i.test(linkIfood);
        if (linkIfood) $("link-ifood").href = linkIfood;
        const nomeDona = config.nomeDona || "a gente";
        $("hero-whatsapp").innerHTML = `<i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Falar com ${escaparHtml(config.nomeDona ? "a " + nomeDona : nomeDona)}`;
        $("hero-whatsapp").href = linkWhats(`Olá, ${nomeDona}! Vi o cardápio da ${config.nomeLoja} e gostaria de fazer um pedido.`);
        $("link-outro-bairro").href = linkWhats("Olá! Meu bairro não está na lista de entrega. Tenho uma dúvida: ");
        atualizarFechado();
        $("sobre-texto").textContent = config.sobreTexto || "";
        $("sobre-endereco").textContent = config.endereco || "";
        $("rodape-texto").textContent = `© ${new Date().getFullYear()} ${config.nomeLoja} · ${config.endereco || ""}`;
        $("link-tf").href = `https://wa.me/${TF_SOLUTIONS_WHATSAPP}?text=${encodeURIComponent("Olá! Vi o site da " + config.nomeLoja + " e queria saber mais sobre esse site/sistema.")}`;
        $("info-retirada").textContent = `Retirada em: ${config.endereco || "combinar pelo WhatsApp"}`;

        // Tabela de frete
        // Só faz sentido falar de "grátis acima de" quando algum bairro cobra
        const regraGratis = Number(config.freteGratisAcima) > 0 && fretes.some((f) => Number(f.valor) > 0)
            ? `Nos bairros com valor, a entrega é grátis em compras acima de ${formatarMoeda(config.freteGratisAcima)}.`
            : "";
        const regrasT = regrasTele(config);
        const adicional = regrasT.taxa ? ` Depois desse horário, tele terceirizada: ${formatarMoeda(regrasT.taxa)}.`
            : ifoodLink() ? " Depois desse horário: retirada, ou entrega pedindo pelo iFood." : " Depois desse horário, só retirada.";
        const textoTele = regrasT.chuva
            ? `🌧️ Hoje é dia de chuva: tele-entrega das ${textoHorariosTele(config)}.${adicional}`
            : `Tele-entrega das ${textoHorariosTele(config)}, com taxa conforme o bairro.${adicional}`;
        const regraSegunda = valorSegundaTele(config) > 0 ? ` A 1ª tele do dia é grátis; a partir do 2º pedido no mesmo dia, ${formatarMoeda(valorSegundaTele(config))}.` : "";
        const semTeleDias = textoDiasSemTele(config);
        const regraDias = semTeleDias ? ` 🏠 ${semTeleDias.charAt(0).toUpperCase() + semTeleDias.slice(1)}: só retirada no local, sem tele-entrega.` : "";
        $("entrega-regra").textContent = !teleNoDia(config)
            ? `🏠 ${textoSemTeleHoje(config)} Nos outros dias: tele-entrega das ${textoHorariosTele(config)}.`
            : teleEncerradaHoje(config) || teleVoltaHoje(config)
            ? `🛵 ${situacaoTele(config).texto.replace(/ Agora você pode escolher "Vou buscar"\.$/, ifoodLink() ? " Você pode buscar aqui ou pedir com entrega pelo iFood." : " Você pode buscar aqui.")}`
            : `${textoTele}${regraSegunda} ${regraGratis}${regraDias}`.trim();
        $("tabela-frete").innerHTML = fretes.map((f) => `
            <li class="${Number(f.valor) === 0 ? "gratis" : ""}">
                <span>${escaparHtml(f.bairro)}</span>
                <strong>${Number(f.valor) === 0 ? "Grátis" : formatarMoeda(f.valor)}</strong>
            </li>`).join("");
        $("entrega").hidden = config.entregaDisponivel === false || !fretes.length;

        // Bairros no carrinho
        $("bairro").innerHTML = `<option value="">Escolha seu bairro</option>` +
            fretes.map((f, i) => `<option value="${i}">${escaparHtml(f.bairro)} — ${Number(f.valor) === 0 ? "Grátis" : formatarMoeda(f.valor)}</option>`).join("");

        // Entrega / retirada disponíveis
        document.querySelector('.alternar-btn[data-tipo="entrega"]').hidden = config.entregaDisponivel === false;
        document.querySelector('.alternar-btn[data-tipo="retirada"]').hidden = config.retiradaDisponivel === false;

        // Horários de retirada
        const dataInput = $("retirada-data");
        const hoje = new Date();
        dataInput.min = new Date(hoje.getTime() - hoje.getTimezoneOffset() * 60000).toISOString().split("T")[0];
        const [hI, mI] = (config.retiradaHoraInicio || "09:00").split(":").map(Number);
        const [hF, mF] = (config.retiradaHoraFim || "18:00").split(":").map(Number);
        const passo = Number(config.retiradaIntervalo) || 60;
        // Fecha depois da meia-noite (ex.: 08:00 às 02:00): os horários da madrugada
        // ficam no FIM do dia escolhido (dia 24 → até as 02:00 do dia 25), marcados como "madrugada".
        inicioRet = hI * 60 + mI;
        let fimRetirada = hF * 60 + mF;
        madrugadaAte = -1;
        if (fimRetirada <= inicioRet) { madrugadaAte = fimRetirada; fimRetirada += 24 * 60; }
        horariosRetirada = [];
        passoRet = passo; fimRet = fimRetirada;
        for (let m = inicioRet; m + Math.min(passo, 30) <= fimRetirada; m += passo) horariosRetirada.push(m);
        atualizarHorariosRetirada();
        // Textos dos avisos (editáveis em Ajustes > Textos dos avisos)
        document.querySelectorAll("[data-aviso]").forEach((el) => {
            const t = avisoSite(config, el.dataset.aviso);
            if (el.dataset.aviso === "retiradaAviso") {
                // o tempo de preparo vai em negrito
                const tempo = tempoPreparo(config);
                el.innerHTML = escaparHtml(t).replace(escaparHtml(tempo), `<b>${escaparHtml(tempo)}</b>`);
            } else el.textContent = t;
        });
    };

    // Para HOJE só mostra horários depois de agora + o tempo de preparo (ex.: 30 min)
    // Valor da opção = minutos a partir da meia-noite do dia escolhido (1500 = 01:00 do dia seguinte)
    let horariosRetirada = [];
    let inicioRet = 0;
    let madrugadaAte = -1; // até que minuto vai a madrugada (-1 = não fecha depois da meia-noite)
    let passoRet = 60, fimRet = 1440;
    // Horário em faixa: "14:00 às 14:30" (para no fechamento e no começo do intervalo de almoço)
    const fimFaixa = (m) => {
        let f = Math.min(m + passoRet, fimRet);
        const iIni = config.intervaloInicio, iFim = config.intervaloFim;
        if (iIni && iFim && minutosDe(iFim) > minutosDe(iIni)) {
            const base = m - (m % 1440), ini = base + minutosDe(iIni);
            if (m < ini && f > ini) f = ini;
        }
        return f;
    };
    const faixa = (m) => `${hhmm(m)} às ${hhmm(fimFaixa(m))}`;
    const hhmm = (m) => `${String(Math.floor((m % 1440) / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const diaMais = (iso, n, comAno = false) => { const [a, m, d] = iso.split("-").map(Number); const x = new Date(a, m - 1, d + n); return `${String(x.getDate()).padStart(2, "0")}/${String(x.getMonth() + 1).padStart(2, "0")}${comAno ? "/" + x.getFullYear() : ""}`; };
    const atualizarHorariosRetirada = () => {
        const dia = $("retirada-data").value;
        const agora = new Date();
        const ehHoje = dia && dia === isoHoje(0);
        const minimo = agora.getHours() * 60 + agora.getMinutes() + minutosPreparo(config);
        let lista = [...horariosRetirada];
        const per = dia && noPeriodoSoRetirada(config, dia) ? periodoSoRetirada(config) : null;
        if (per && per.retiradaInicio) {
            lista = [];
            for (let m = minutosDe(per.retiradaInicio); m + Math.min(passoRet, 30) <= minutosDe(per.retiradaFim); m += passoRet) lista.push(m);
        }
        // Já passou da meia-noite (ex.: 00:30): ainda dá para buscar na madrugada de agora
        if (ehHoje && madrugadaAte >= 0 && !(per && per.retiradaInicio)) {
            const cedo = horariosRetirada.filter((m) => m >= 1440 && m - 1440 <= madrugadaAte).map((m) => m - 1440);
            lista = [...cedo, ...lista];
        }
        if (ehHoje) lista = lista.filter((m) => m >= minimo);
        // Intervalo de todo dia (ex.: almoço 11:50 às 13:20): não oferece horário de retirada dentro dele,
        // (almoço até 13:20 → a primeira retirada é 13:30)
        const iIni = config.intervaloInicio, iFim = config.intervaloFim;
        // Botão "hoje: aceitar pedidos no intervalo, só retirada": hoje libera a retirada a partir das 12h30 (configurável)
        const desde = ehHoje && intervaloRetiradaHoje(config) ? minutosDe(retiradaNoIntervaloDesde(config)) : Infinity;
        if (iIni && iFim && minutosDe(iFim) > minutosDe(iIni)) lista = lista.filter((m) => { const h = m % 1440; return h < minutosDe(iIni) || h >= minutosDe(iFim) || (m < 1440 && h >= desde); });
        const atual = $("retirada-hora").value;
        const rotulo = (m) => {
            if (m >= 1440) return `${faixa(m)} — madrugada (já dia ${diaMais(dia, 1)})`;
            if (madrugadaAte >= 0 && m <= madrugadaAte && m < inicioRet) return `${faixa(m)} (madrugada)`;
            return faixa(m);
        };
        $("retirada-hora").innerHTML = lista.length
            ? `<option value="">Escolha</option>` + lista.map((m) => `<option value="${m}">${rotulo(m)}</option>`).join("")
            : `<option value="">Sem horário hoje — escolha outro dia</option>`;
        if (lista.some((m) => String(m) === atual)) $("retirada-hora").value = atual;
        const dica = $("retirada-dica-madrugada");
        if (dica) {
            dica.hidden = !(madrugadaAte >= 0 && dia);
            if (dia) dica.textContent = `🌙 Atendemos até as ${hhmm(madrugadaAte + 1440)} da madrugada: escolhendo o dia ${diaMais(dia, 0)}, dá para buscar até as ${hhmm(madrugadaAte + 1440)} do dia ${diaMais(dia, 1)}.`;
        }
    };
    $("retirada-data").addEventListener("change", atualizarHorariosRetirada);
    $("retirada-ciente").addEventListener("change", () => $("caixa-retirada").classList.remove("erro"));
    $("enc-ciente").addEventListener("change", () => $("enc-aviso-data").classList.remove("erro"));
    $("chuva-ciente").addEventListener("change", () => $("caixa-chuva").classList.remove("erro"));

    // ─── CATÁLOGO ────────────────────────────────────────────────────────────
    const htmlSelos = (prod) => {
        const selos = [];
        if (acabou(prod)) selos.push(`<span class="selo selo-acabou">Acabou por hoje</span>`);
        else if (prod.disponibilidade === "encomenda") selos.push(`<span class="selo selo-encomenda"><i class="fa-regular fa-calendar"></i> Encomenda${prod.prazoDias ? ` · ${prod.prazoDias} dias` : ""}</span>`);
        else if (mostrarUltimas(config) && temEstoque(prod) && Number(prod.estoque) <= 2) selos.push(`<span class="selo selo-pouco">Últimas unidades</span>`);
        (prod.tags || []).forEach((t) => selos.push(`<span class="selo selo-dieta">${escaparHtml(t)}</span>`));
        return selos.join("");
    };

    const htmlCard = (prod) => {
        const tam = tamanhosDe(prod);
        const menor = Math.min(...tam.map((t) => Number(t.preco) || 0));
        const preco = tam.length > 1 ? `<small>a partir de</small>${formatarMoeda(menor)}` : formatarMoeda(menor);
        const esgot = acabou(prod);
        const rotulo = esgot ? "Acabou" : precisaEscolher(prod) ? `<i class="fa-solid fa-hand-pointer"></i> Escolher` : `<i class="fa-solid fa-plus"></i> Adicionar`;
        return `
            <article class="card${esgot ? " acabou" : ""}" data-id="${prod.id}">
                <div class="card-foto${prod.fotoRecortada ? " recortada" : ""}" data-abrir="${prod.id}">
                    <img class="foto-fundo" ${Fotos.attr(prod)} alt="" aria-hidden="true" loading="lazy">
                    <img class="foto-frente" ${Fotos.attr(prod)} alt="${escaparHtml(prod.nome)}" loading="lazy">
                    <div class="card-selos">${htmlSelos(prod)}</div>
                </div>
                <div class="card-corpo">
                    <h3 class="card-nome" data-abrir="${prod.id}">${escaparHtml(prod.nome)}</h3>
                    ${pesoResumo(prod) ? `<p class="card-peso"><i class="fa-solid fa-weight-scale" aria-hidden="true"></i> aprox. ${escaparHtml(pesoResumo(prod))}</p>` : ""}
                    <p class="card-desc">${escaparHtml(prod.descricao || "")}</p>
                    <div class="card-rodape">
                        <span class="card-preco">${preco}</span>
                        <button class="card-botao" data-add="${prod.id}" ${esgot ? "disabled" : ""}>${rotulo}</button>
                    </div>
                </div>
            </article>`;
    };

    // Categoria "Sem glúten e sem lactose": junta os produtos marcados no painel
    // (eles continuam também na categoria de origem).
    const CAT_RESTRICOES = { id: "sem-gluten-lactose", nome: "Sem glúten e sem lactose", icone: "fa-leaf" };
    const semAcentoLoja = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const temRestricao = (x) => (x.tags || []).some((t) => ["sem gluten", "sem lactose"].includes(semAcentoLoja(t)));
    const categoriasLoja = () => {
        // Só mostra categorias que têm produto no site (ex.: Bebidas desligada some do menu)
        const comProduto = categorias.filter((c) => produtos.some((x) => x.categoria === c.id));
        return produtos.some(temRestricao) ? [CAT_RESTRICOES, ...comProduto] : comProduto;
    };
    const renderChips = () => {
        $("chips").innerHTML =
            `<button class="chip ${categoriaAtiva ? "" : "ativo"}" data-cat="">Tudo</button>` +
            categoriasLoja().map((c) => `<button class="chip ${categoriaAtiva === c.id ? "ativo" : ""}" data-cat="${c.id}"><i class="fa-solid ${c.icone || "fa-tag"}" aria-hidden="true"></i> ${escaparHtml(c.nome)}</button>`).join("");
    };

    const renderCatalogo = () => {
        const termo = termoBusca.trim().toLowerCase();
        const filtra = (lista) => termo
            ? lista.filter((x) => (x.nome + " " + (x.descricao || "")).toLowerCase().includes(termo))
            : lista;

        // Destaques (só sem busca e sem categoria escolhida)
        const destaques = produtos.filter((x) => x.destaque && !acabou(x));
        $("secao-destaques").hidden = !!termo || !!categoriaAtiva || !destaques.length;
        $("trilho-destaques").innerHTML = destaques.map(htmlCard).join("");

        let total = 0;
        $("lista-categorias").innerHTML = categoriasLoja()
            .filter((c) => !categoriaAtiva || c.id === categoriaAtiva)
            .filter((c) => c.id !== CAT_RESTRICOES.id || categoriaAtiva === c.id)
            .map((c) => {
                // Disponíveis primeiro, os que acabaram vão pro fim
                // Ordem escolhida pela Dani no painel (Categorias › Ordem dos produtos)
                const ordemDe = (x) => (x.ordem !== undefined && x.ordem !== null && x.ordem !== "" && Number.isFinite(Number(x.ordem)) ? Number(x.ordem) : 9999);
                const semFoto = (x) => !x.fotoV && /foto-em-breve/.test(x.imagem || "") ? 1 : 0;
                const lista = filtra(produtos.filter((x) => c.id === CAT_RESTRICOES.id ? temRestricao(x) : x.categoria === c.id))
                    .sort((a, b) => (acabou(a) ? 1 : 0) - (acabou(b) ? 1 : 0) || ordemDe(a) - ordemDe(b) || semFoto(a) - semFoto(b));
                total += lista.length;
                if (!lista.length) return "";
                return `
                    <section class="secao-categoria" id="cat-${c.id}">
                        <h2 class="titulo-secao"><i class="fa-solid ${c.icone || "fa-tag"}" aria-hidden="true"></i> ${escaparHtml(c.nome)}</h2>
                        ${(c.id === "natal" || c.id === "lembrancas-natal") && config.natalAviso ? `<p class="aviso-categoria"><i class="fa-regular fa-calendar-check" aria-hidden="true"></i> ${escaparHtml(config.natalAviso)}</p>` : ""}
                        ${c.id === "lembrancas-natal" ? `<a class="aviso-categoria aviso-embalagens" href="${linkWhats(`Olá, ${config.nomeDona || ""}! Quero consultar as embalagens disponíveis para as lembranças de Natal.`)}" target="_blank" rel="noopener"><i class="fa-solid fa-box-open" aria-hidden="true"></i> <span>Consulte as embalagens disponíveis</span> <b><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Perguntar</b></a>` : ""}
                        <div class="grade">${lista.map(htmlCard).join("")}</div>
                    </section>`;
            }).join("");
        $("sem-resultado").hidden = total > 0;
    };

    // ─── VITRINE DE NATAL ────────────────────────────────────────────────────
    // Só fotos dos doces de Natal, passando devagar na horizontal. Tocar abre o produto.
    const FOTOS_EXTRAS_NATAL = {
        "Panetone trufado": ["natal-panetone-trufado-3.jpg", "natal-panetone-trad-3.jpg", "natal-panetone-trad-2.jpg"],
        "Panetone tradicional": ["natal-panetone-trad-1.jpg"],
        "Bolacha natalina": ["lemb-bolacha-natalina-saquinho.jpg"],
    };
    const renderVitrineNatal = () => {
        const daCategoria = produtos.filter((x) => (x.categoria === "natal" || x.categoria === "lembrancas-natal") && (x.fotoV || (x.imagem && !/foto-em-breve/.test(x.imagem))));
        const ligada = config.vitrineNatal !== false && daCategoria.length > 0;
        $("vitrine-natal").hidden = !ligada;
        if (!ligada) return;
        $("vn-titulo").textContent = config.natalTitulo || "Especiais de Natal";
        $("vn-aviso").textContent = config.natalAviso || "";
        $("vn-aviso").hidden = !config.natalAviso;
        const fotos = [];
        daCategoria.forEach((prod) => {
            fotos.push({ id: prod.id, nome: prod.nome, src: prod.imagem, prod });
            (FOTOS_EXTRAS_NATAL[prod.nome] || []).forEach((f) => fotos.push({ id: prod.id, nome: prod.nome, src: IMG + f }));
        });
        // Embaralha de leve para não ficar tudo do mesmo tipo junto
        for (let i = fotos.length - 1; i > 0; i -= 3) { const j = (i * 7) % (i + 1); [fotos[i], fotos[j]] = [fotos[j], fotos[i]]; }
        const html = fotos.map((f) => `
            <button class="vn-foto" type="button" data-abrir="${f.id}" aria-label="${escaparHtml(f.nome)}">
                <img class="foto-fundo" ${f.prod ? Fotos.attr(f.prod) : `src="${escaparHtml(f.src)}"`} alt="" aria-hidden="true" loading="lazy" draggable="false">
                <img class="foto-frente" ${f.prod ? Fotos.attr(f.prod) : `src="${escaparHtml(f.src)}"`} alt="${escaparHtml(f.nome)}" loading="lazy" draggable="false">
            </button>`).join("");
        // Duas cópias seguidas para a rolagem nunca acabar
        $("vn-faixa").innerHTML = html + html.replace(/<button class="vn-foto"/g, '<button class="vn-foto" tabindex="-1" aria-hidden="true"');
        iniciarRolagemNatal();
    };

    let rolagemNatalLigada = false;
    const iniciarRolagemNatal = () => {
        if (rolagemNatalLigada) return;
        rolagemNatalLigada = true;
        const trilho = $("vn-trilho");
        const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (semMovimento) return;
        const VELOCIDADE = 16; // pixels por segundo — bem devagar
        let pausadoAte = 0, anterior = null, posicao = 0;
        const pausar = (ms = 2500) => { pausadoAte = performance.now() + ms; };
        trilho.addEventListener("pointerdown", () => pausar(4000));
        trilho.addEventListener("wheel", () => pausar(3000), { passive: true });
        trilho.addEventListener("touchstart", () => pausar(4000), { passive: true });
        trilho.addEventListener("mouseenter", () => pausar(60 * 60 * 1000));
        trilho.addEventListener("mouseleave", () => pausar(800));
        trilho.addEventListener("focusin", () => pausar(60 * 60 * 1000));
        trilho.addEventListener("focusout", () => pausar(800));
        const passo = (agora) => {
            if (anterior === null) anterior = agora;
            const dt = Math.min(0.1, (agora - anterior) / 1000);
            anterior = agora;
            const metade = trilho.scrollWidth / 2;
            if (agora < pausadoAte || document.hidden) {
                posicao = trilho.scrollLeft; // acompanha o que a pessoa arrastou
            } else if (metade > trilho.clientWidth) {
                posicao += VELOCIDADE * dt;
                if (posicao >= metade) posicao -= metade;
                trilho.scrollLeft = posicao;
            }
            if (trilho.scrollLeft >= metade) { trilho.scrollLeft -= metade; posicao = trilho.scrollLeft; }
            requestAnimationFrame(passo);
        };
        requestAnimationFrame(passo);
    };

    $("vn-ver").addEventListener("click", () => {
        categoriaAtiva = "natal";
        termoBusca = ""; $("busca").value = "";
        renderChips();
        renderCatalogo();
        $("cardapio").scrollIntoView({ behavior: "smooth" });
    });

    // ─── MODAL DO PRODUTO ────────────────────────────────────────────────────
    let mpProduto = null, mpTamanho = 0, mpOpcao = null, mpQtd = 1, mpAdic = [];
    const precoAdicionais = (prod, nomes) => nomes.reduce((t, n) => t + (Number(adicionaisDe(prod).find((a) => a.nome === n)?.preco) || 0), 0);

    const atualizarModal = () => {
        const preco = (Number(tamanhosDe(mpProduto)[mpTamanho].preco) || 0) + precoAdicionais(mpProduto, mpAdic);
        // Adicionais: ao chegar no máximo, os outros ficam apagados
        const maxA = maxAdicionais(mpProduto), cheio = mpAdic.length >= maxA;
        document.querySelectorAll("#mp-adicionais .opcao").forEach((el) => {
            const marcado = mpAdic.includes(el.dataset.valor);
            el.classList.toggle("marcada", marcado);
            el.classList.toggle("bloqueada", cheio && !marcado);
            el.querySelector("input").checked = marcado;
            el.querySelector("input").disabled = cheio && !marcado;
        });
        if (adicionaisDe(mpProduto).length) {
            $("mp-adic-info").textContent = cheio ? `✓ Você já escolheu ${maxA}. Para trocar, desmarque um.` : mpAdic.length ? `Você escolheu ${mpAdic.length} de ${maxA}.` : `Opcional: escolha até ${maxA}.`;
            $("mp-adic-info").classList.toggle("cheio", cheio);
        }
        $("mp-qtd").textContent = mpQtd;
        $("mp-preco").textContent = formatarMoeda(preco * mpQtd);
        document.querySelectorAll("#mp-tamanhos .opcao").forEach((el, i) => el.classList.toggle("marcada", i === mpTamanho));
        const peso = pesoDe(mpProduto, mpTamanho);
        $("mp-peso").hidden = !peso;
        if (peso) $("mp-peso").innerHTML = `<i class="fa-solid fa-weight-scale" aria-hidden="true"></i> Peso aproximado: <b>${escaparHtml(peso)}</b> <small>(feito à mão, pode variar um pouquinho)</small>`;
        document.querySelectorAll("#mp-opcoes .opcao").forEach((el) => el.classList.toggle("marcada", el.dataset.valor === mpOpcao));
    };

    const abrirProduto = (id) => {
        const prod = produtos.find((x) => x.id === id);
        if (!prod) return;
        mpProduto = prod; mpTamanho = 0; mpOpcao = null; mpQtd = 1; mpAdic = [];
        $("mp-foto").alt = prod.nome;
        if (prod.fotoV) { $("mp-foto").src = FOTO_CARREGANDO; $("mp-foto-fundo").src = FOTO_CARREGANDO; }
        Fotos.mini(prod).then((src) => { if (mpProduto && mpProduto.id === prod.id) { $("mp-foto").src = src; $("mp-foto-fundo").src = src; } });
        $("mp-moldura").classList.toggle("recortada", !!prod.fotoRecortada);
        $("mp-nome").textContent = prod.nome;
        $("mp-descricao").textContent = prod.descricao || "";
        $("mp-tags").innerHTML = htmlSelos(prod);

        const tam = tamanhosDe(prod);
        $("mp-grupo-tamanho").hidden = tam.length < 2;
        $("mp-rotulo-tamanho").textContent = prod.tamanhosLabel || "Escolha o tamanho";
        $("mp-tamanhos").innerHTML = tam.map((t, i) => `
            <label class="opcao"><input type="radio" name="mp-tamanho" value="${i}" ${i === 0 ? "checked" : ""}>
            <span>${escaparHtml(t.nome)}${pesoDe(prod, i) ? ` <small class="opcao-peso">· aprox. ${escaparHtml(pesoDe(prod, i))}</small>` : ""}</span><span>${formatarMoeda(t.preco)}</span></label>`).join("");

        const ops = opcoesLigadas(prod);
        $("mp-grupo-opcao").hidden = !ops.length;
        $("mp-rotulo-opcao").textContent = prod.opcaoInclusa?.label || "Escolha uma opção";
        $("mp-opcoes").innerHTML = ops.map((o) => {
            const est = estoqueDoSabor(prod, o);
            const zerado = est === 0;
            const aviso = zerado ? `<span class="opcao-aviso acabou">Acabou</span>`
                : est !== null && est <= 3 ? `<span class="opcao-aviso">${est === 1 ? "Última unidade" : `Últimas ${est}`}</span>` : "";
            return `
            <label class="opcao${zerado ? " esgotada" : ""}" data-valor="${escaparHtml(o)}"><input type="radio" name="mp-opcao" value="${escaparHtml(o)}" ${zerado ? "disabled" : ""}><span>${escaparHtml(o)}</span>${aviso}</label>`;
        }).join("");

        const adics = adicionaisDe(prod);
        $("mp-grupo-adic").hidden = !adics.length;
        $("mp-rotulo-adic").textContent = prod.adicionais?.titulo || `Escolha até ${maxAdicionais(prod)} adicionais`;
        $("mp-adicionais").innerHTML = adics.map((a) => `
            <label class="opcao" data-valor="${escaparHtml(a.nome)}"><input type="checkbox" value="${escaparHtml(a.nome)}"><span>${escaparHtml(a.nome)}</span>${Number(a.preco) > 0 ? `<span>+ ${formatarMoeda(a.preco)}</span>` : ""}</label>`).join("");
        const esgot = acabou(prod);
        $("mp-adicionar").disabled = esgot;
        $("mp-adicionar").innerHTML = esgot ? "Acabou por hoje" : `Adicionar <span id="mp-preco"></span>`;
        atualizarModal();
        $("modal-produto").classList.add("aberto");
        $("fundo-produto").classList.add("aberto");
        travar();
    };
    const fecharProduto = () => {
        $("modal-produto").classList.remove("aberto");
        $("fundo-produto").classList.remove("aberto");
        destravar();
    };

    $("mp-tamanhos").addEventListener("change", (e) => { mpTamanho = Number(e.target.value); atualizarModal(); });
    $("mp-opcoes").addEventListener("change", (e) => {
        mpOpcao = e.target.value;
        // Se a quantidade escolhida passa do que tem desse sabor, ajusta sozinho
        const resta = restaDoSabor(mpProduto, mpOpcao);
        if (resta !== null && mpQtd > Math.max(1, resta)) { mpQtd = Math.max(1, resta); avisar(`De ${mpOpcao} temos só ${resta} hoje.`); }
        atualizarModal();
    });
    $("mp-adicionais").addEventListener("change", (e) => {
        const n = e.target.value;
        if (e.target.checked) {
            if (mpAdic.length >= maxAdicionais(mpProduto)) { e.target.checked = false; avisar(`Você já escolheu ${maxAdicionais(mpProduto)} adicionais.`); return; }
            mpAdic.push(n);
        } else mpAdic = mpAdic.filter((x) => x !== n);
        atualizarModal();
    });
    $("mp-menos").addEventListener("click", () => { if (mpQtd > 1) { mpQtd--; atualizarModal(); } });
    $("mp-mais").addEventListener("click", () => {
        if (temEstoque(mpProduto) && qtdNoCarrinho(mpProduto.id) + mpQtd + 1 > Number(mpProduto.estoque)) {
            avisar(`Temos só ${mpProduto.estoque} disponível(is) hoje.`); return;
        }
        const resta = mpOpcao ? restaDoSabor(mpProduto, mpOpcao) : null;
        if (resta !== null && mpQtd + 1 > resta) {
            avisar(resta ? `De ${mpOpcao} temos só ${resta} hoje.` : `${mpOpcao} acabou por hoje.`); return;
        }
        mpQtd++; atualizarModal();
    });
    $("mp-adicionar").addEventListener("click", () => {
        if (!mpProduto || acabou(mpProduto)) return;
        if (opcoesLigadas(mpProduto).length && !mpOpcao) {
            avisar(`${mpProduto.opcaoInclusa.label || "Escolha uma opção"} antes de adicionar.`);
            $("mp-grupo-opcao").scrollIntoView({ behavior: "smooth", block: "center" });
            return;
        }
        if (adicionar(mpProduto.id, mpTamanho, mpOpcao, mpQtd, mpAdic)) fecharProduto();
    });
    $("mp-fechar").addEventListener("click", fecharProduto);
    $("fundo-produto").addEventListener("click", fecharProduto);

    // ─── CARRINHO ────────────────────────────────────────────────────────────
    const adicionar = (id, idxTamanho = 0, opcao = null, qtd = 1, adic = []) => {
        const prod = produtos.find((x) => x.id === id);
        if (!prod) return false;
        const fechado = motivoFechado();
        if (fechado && prod.disponibilidade !== "encomenda") { avisar(fechado.curto); return false; }
        if (temEstoque(prod) && qtdNoCarrinho(id) + qtd > Number(prod.estoque)) {
            avisar(`Temos só ${prod.estoque} unidade(s) de "${prod.nome}" hoje.`);
            return false;
        }
        const resta = opcao ? restaDoSabor(prod, opcao) : null;
        if (resta !== null && qtd > resta) {
            avisar(resta ? `De ${opcao} temos só ${resta} hoje.` : `${opcao} acabou por hoje.`);
            return false;
        }
        const tam = tamanhosDe(prod)[idxTamanho];
        // Adicionais na ordem do cadastro (o mesmo par em outra ordem é o mesmo item)
        const adicionais = adicionaisDe(prod).map((a) => a.nome).filter((n) => adic.includes(n)).slice(0, maxAdicionais(prod));
        const chave = `${id}|${tam.nome || ""}|${opcao || ""}|${adicionais.join("+")}`;
        const existente = carrinho.find((i) => i.chave === chave);
        if (existente) existente.quantidade += qtd;
        else carrinho.push({ chave, id, nome: prod.nome, imagem: prod.fotoV ? "" : prod.imagem, fotoV: prod.fotoV || "", tamanho: tam.nome, opcao, ...(adicionais.length ? { adicionais } : {}), preco: (Number(tam.preco) || 0) + precoAdicionais(prod, adicionais), quantidade: qtd });
        atualizarCarrinho();
        const cont = $("carrinho-contador");
        cont.classList.remove("pulo"); void cont.offsetWidth; cont.classList.add("pulo");
        avisar(`✓ ${prod.nome} no carrinho`);
        return true;
    };

    const detalheItem = (i) => [i.tamanho, i.opcao, i.adicionais?.length ? `Adicionais: ${i.adicionais.join(", ")}` : ""].filter(Boolean).join(" · ");

    // ─── ENCOMENDAS (sinal + data) ───────────────────────────────────────────
    // Produto "sob encomenda" no carrinho → a cliente escolhe a data e paga um sinal no Pix.
    // Natal (categorias de Natal, data dentro do período do Natal): sinal de 30%.
    // Outras datas: pelo menos 2 dias de antecedência e sinal de 50%. Tudo ajustável no painel.
    const prodDoItem = (i) => produtos.find((x) => x.id === i.id);
    const CATS_NATAL = () => config.natalCategorias || ["natal", "lembrancas-natal"];
    const itensEncomenda = () => carrinho.filter((i) => prodDoItem(i)?.disponibilidade === "encomenda");
    const temEncomenda = () => itensEncomenda().length > 0;
    // Encomenda e produto para hoje não podem ir no mesmo pedido (cada um tem a sua data e o seu lugar no painel)
    const carrinhoMisturado = () => temEncomenda() && itensEncomenda().length < carrinho.length;
    const ehItemEncomenda = (i) => prodDoItem(i)?.disponibilidade === "encomenda";
    const soNatal = () => temEncomenda() && itensEncomenda().every((i) => CATS_NATAL().includes(prodDoItem(i)?.categoria));
    const isoHoje = (somarDias = 0) => { const d = new Date(); d.setDate(d.getDate() + somarDias); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    const dataBR = (iso) => { if (!iso) return ""; const [a, m, d] = iso.split("-"); const dt = new Date(+a, +m - 1, +d); return `${dt.toLocaleDateString("pt-BR", { weekday: "long" })}, ${d}/${m}/${a}`; };
    const dentroDoNatal = (iso) => {
        const md = (iso || "").slice(5);
        const de = (config.natalDe || "2026-12-20").slice(5), ate = (config.natalAte || "2026-12-25").slice(5);
        return !!md && md >= de && md <= ate;
    };
    const infoEncomenda = () => {
        const data = $("enc-data").value;
        const natal = soNatal() && dentroDoNatal(data);
        const antecedencia = Number(config.encomendaAntecedencia ?? 3);
        const pct = natal ? Number(config.sinalNatal ?? 30) : Number(config.sinalEncomenda ?? 50);
        const total = calcular().total;
        const sinal = Math.round(total * pct) / 100;
        return { data, natal, pct, antecedencia, sinal, restante: Math.max(0, Math.round((total - sinal) * 100) / 100), minData: isoHoje(antecedencia) };
    };
    const atualizarEncomenda = () => {
        const enc = temEncomenda();
        $("encomenda-box").hidden = !enc;
        // Encomenda: endereço obrigatório (a Dani quer saber de onde vem o pedido). Fica guardado no celular para a próxima vez.
        $("endereco-opcional").hidden = enc;
        $("dica-endereco").textContent = enc
            ? "📍 Para encomendas, informe seu endereço: rua, número e bairro."
            : "🎁 Cadastre seu endereço para ficar por dentro das promoções da Usina!";
        // Encomenda: a data da retirada é a data da encomenda (não pede duas vezes)
        $("campo-retirada-data").hidden = enc;
        const btnEntrega = document.querySelector('.alternar-btn[data-tipo="entrega"]');
        const natalSoRetirada = soNatal() && config.natalSomenteRetirada !== false;
        // Dia sem tele (ex.: domingo e segunda): só retirada. Na encomenda, vale o dia escolhido.
        const diaAlvo = enc && $("enc-data").value ? $("enc-data").value : new Date();
        const encFutura = enc && $("enc-data").value && $("enc-data").value > isoHoje(0);
        const almocoSoRetirada = !encFutura && situacaoPausa(config).soRetirada; // intervalo com o botão "só retirada"
        const semTeleNoDia = !teleNoDia(config, diaAlvo) || almocoSoRetirada;
        btnEntrega.hidden = config.entregaDisponivel === false || natalSoRetirada || semTeleNoDia;
        if ((natalSoRetirada || semTeleNoDia) && tipoEntrega === "entrega") document.querySelector('.alternar-btn[data-tipo="retirada"]').click();
        $("aviso-sem-tele").hidden = !(semTeleNoDia && config.entregaDisponivel !== false && !natalSoRetirada);
        $("aviso-sem-tele").textContent = noPeriodoSoRetirada(config, diaAlvo) && !almocoSoRetirada
            ? `${periodoSoRetirada(config).icone} ${textoPeriodoSoRetirada(config)}`
            : almocoSoRetirada && teleNoDia(config, diaAlvo)
            ? `🏠 ${situacaoPausa(config).texto}`
            : enc && $("enc-data").value
            ? `🏠 Nesse dia (${NOMES_DIAS_LONGOS[dataLocal(diaAlvo).getDay()]}) não temos tele-entrega, só retirada no local.`
            : `🏠 ${textoSemTeleHoje(config)}`;
        if (!enc) return;
        const i = infoEncomenda();
        const antec = i.antecedencia;
        $("enc-data").min = isoHoje(antec);
        $("enc-regra").innerHTML = soNatal()
            ? `🎄 <b>Encomenda de Natal</b>: faça o pedido com pelo menos <b>${antec} dias de antecedência</b> e, para confirmar, pague um <b>sinal de ${Number(config.sinalNatal ?? 30)}%</b> no Pix.${natalSoRetirada ? " Somente retirada na loja." : ""} Para outras datas, o sinal é de ${Number(config.sinalEncomenda ?? 50)}%.`
            : `📦 <b>Produto sob encomenda</b>: faça o pedido com pelo menos <b>${antec} dias de antecedência</b> e pague um <b>sinal de ${i.pct}%</b> no Pix para confirmar.`;
        // A data sempre depende da Dani confirmar; domingo e segunda (folga) dependem da disponibilidade
        const nomeDani = config.nomeDona ? `a ${config.nomeDona}` : "a gente";
        $("enc-aviso-texto").innerHTML = `Depois de enviar o pedido, aguarde ${nomeDani} confirmar a data pelo WhatsApp: <b>só considere a encomenda certa depois da confirmação dela</b>.<br>💡 <b>Precisa para antes de ${antec} dias?</b> <a href="${linkWhats("Oi! Queria saber se consegue fazer uma encomenda para antes do prazo de " + antec + " dias.")}" target="_blank" rel="noopener">Chame no WhatsApp</a>: alguns produtos ficam prontos antes e ela pode confirmar.`;
        const folga = i.data && !teleNoDiaSemana(config, i.data);
        $("enc-folga").hidden = !folga;
        if (folga) $("enc-folga").innerHTML = `⚠️ <b>${NOMES_DIAS_LONGOS[dataLocal(i.data).getDay()].replace(/^./, (c) => c.toUpperCase())} é dia de folga</b> (não atendemos domingo e segunda). Encomendas para esse dia dependem de disponibilidade: aguarde a confirmação antes de contar com ela.`;
        $("enc-sinal-info").innerHTML = i.data
            ? `Sinal de <b>${i.pct}%</b>: <b>${formatarMoeda(i.sinal)}</b> · Restante na ${tipoEntrega === "entrega" ? "entrega" : "retirada"}: ${formatarMoeda(i.restante)}`
            : "";
        if (tipoEntrega === "retirada" && i.data) $("retirada-data").value = i.data;
    };
    $("enc-data").addEventListener("change", () => { $("enc-data").classList.remove("erro"); atualizarEncomenda(); });

    // Quantos pedidos com tele este celular já fez hoje (para a regra "1ª tele do dia grátis")
    const CHAVE_TELES = "usina_teles_hoje";
    const telesHoje = () => { try { const t = JSON.parse(localStorage.getItem(CHAVE_TELES) || "null"); return t && t.dia === isoHoje(0) ? Number(t.n) || 0 : 0; } catch (e) { return 0; } };
    const contarTeleHoje = () => { try { localStorage.setItem(CHAVE_TELES, JSON.stringify({ dia: isoHoje(0), n: telesHoje() + 1 })); } catch (e) { /* sem armazenamento */ } };

    const calcular = () => {
        const subtotal = carrinho.reduce((a, i) => a + i.preco * i.quantidade, 0);
        let desconto = 0;
        if (cupomAplicado) {
            desconto = cupomAplicado.tipo === "fixo" ? Math.min(Number(cupomAplicado.valor), subtotal) : subtotal * Number(cupomAplicado.valor) / 100;
        }
        let frete = 0, freteDefinido = false, taxaTele = 0, segundaTele = 0;
        if (tipoEntrega === "entrega") {
            const idx = $("bairro").value;
            if (idx !== "") {
                freteDefinido = true;
                frete = Number(fretes[idx]?.valor) || 0;
                if (Number(config.freteGratisAcima) > 0 && subtotal - desconto >= Number(config.freteGratisAcima)) frete = 0;
                // Depois do horário da tele-entrega: tele terceirizada (não vale para encomenda de outro dia)
                const encFutura = temEncomenda() && $("enc-data").value && $("enc-data").value > isoHoje(0);
                const tele = situacaoTele(config);
                if (tele.terceirizada && !encFutura) { taxaTele = tele.taxa; frete += taxaTele; }
                // 1ª tele do dia é grátis; do 2º pedido com tele no mesmo dia em diante, cobra (ex.: R$ 3)
                else if (frete === 0 && !encFutura && valorSegundaTele(config) > 0 && telesHoje() >= 1) { segundaTele = valorSegundaTele(config); frete += segundaTele; }
            }
        }
        return { subtotal, desconto, frete, freteDefinido, taxaTele, segundaTele, total: Math.max(0, subtotal - desconto + frete) };
    };

    const atualizarCarrinho = () => {
        const qtd = carrinho.reduce((a, i) => a + i.quantidade, 0);
        if (!carrinho.length) {
            $("carrinho-itens").innerHTML = `<div class="vazio"><i class="fa-solid fa-basket-shopping"></i>Seu carrinho está vazio.<br>Escolha seu churrasco no cardápio!</div>`;
        } else {
            $("carrinho-itens").innerHTML = carrinho.map((i) => `
                <div class="item" data-chave="${escaparHtml(i.chave)}">
                    <img ${Fotos.attr({ id: i.id, fotoV: i.fotoV, imagem: i.imagem })} alt="">
                    <div>
                        <div class="item-nome">${escaparHtml(i.nome)}${carrinhoMisturado() ? ` <span class="item-tipo ${ehItemEncomenda(i) ? "enc" : ""}">${ehItemEncomenda(i) ? "Encomenda" : "Para hoje"}</span>` : ""}</div>
                        ${detalheItem(i) ? `<div class="item-detalhe">${escaparHtml(detalheItem(i))}</div>` : ""}
                        <div class="item-preco">${formatarMoeda(i.preco * i.quantidade)}</div>
                    </div>
                    <div class="quantidade">
                        <button type="button" data-acao="menos" aria-label="Diminuir">${i.quantidade === 1 ? '<i class="fa-regular fa-trash-can" style="font-size:.9rem"></i>' : "−"}</button>
                        <span>${i.quantidade}</span>
                        <button type="button" data-acao="mais" aria-label="Aumentar">+</button>
                    </div>
                </div>`).join("");
        }
        $("aviso-misturado").hidden = !carrinhoMisturado();
        // Cupom que deixou de valer
        const c0 = calcular();
        if (cupomAplicado && cupomAplicado.valorMinimo && c0.subtotal < Number(cupomAplicado.valorMinimo)) {
            cupomAplicado = null;
            $("cupom-msg").textContent = "Cupom removido: o pedido ficou abaixo do valor mínimo.";
            $("cupom-msg").className = "cupom-msg erro";
        }
        const c = calcular();
        $("t-subtotal").textContent = formatarMoeda(c.subtotal);
        $("linha-desconto").hidden = c.desconto <= 0;
        $("t-desconto").textContent = `- ${formatarMoeda(c.desconto)}`;
        $("linha-frete").hidden = !(tipoEntrega === "entrega" && c.freteDefinido);
        $("t-frete").textContent = c.frete === 0 ? "Grátis" : formatarMoeda(c.frete) + (c.taxaTele ? " (tele terceirizada)" : c.segundaTele ? " (2º pedido do dia)" : "");
        // Aviso da tele conforme o horário (grátis agora / a partir de / terceirizada)
        const tele = situacaoTele(config);
        const ifoodAgora = tele.semEntrega && ifoodLink();
        const textoTele = ifoodAgora ? tele.texto.replace(/Agora você pode escolher "Vou buscar"\.$/, `Você pode escolher "Vou buscar" ou pedir com entrega pelo iFood.`) : tele.texto;
        $("info-tele").innerHTML = `<i class="fa-solid ${tele.terceirizada || tele.semEntrega ? "fa-moon" : "fa-motorcycle"}" aria-hidden="true"></i> <span>${escaparHtml(textoTele)}</span>`
            + (ifoodAgora ? `<a class="btn-ifood" href="${escaparHtml(ifoodAgora)}" target="_blank" rel="noopener"><i class="fa-solid fa-bag-shopping" aria-hidden="true"></i> Pedir com entrega pelo iFood</a>` : "");
        $("info-tele").classList.toggle("terceirizada", tele.terceirizada || !!tele.semEntrega);
        // Dia de chuva: pede para a cliente ficar atenta e esperar no portão
        $("caixa-chuva").hidden = !(choveHoje(config) && !tele.semEntrega);
        $("t-total").textContent = formatarMoeda(c.total);
        $("carrinho-contador").textContent = qtd;
        $("carrinho-total-topo").textContent = formatarMoeda(c.total);
        $("barra-qtd").textContent = `${qtd} ${qtd === 1 ? "item" : "itens"}`;
        $("barra-total").textContent = formatarMoeda(c.total);
        $("barra-carrinho").hidden = !carrinho.length || $("carrinho").classList.contains("aberto");
        $("avancar").disabled = !carrinho.length;

        // Dica de frete
        if (tipoEntrega === "entrega" && c.freteDefinido) {
            const faltam = Number(config.freteGratisAcima) - (c.subtotal - c.desconto);
            const valorBairro = c.frete - (c.taxaTele || 0);
            // A tele terceirizada (fora do horário) não some com o "grátis acima de": aí não mostra dica
            $("dica-frete").textContent = c.segundaTele
                ? `Você já pediu com tele hoje: a 1ª tele do dia é grátis e, a partir do 2º pedido, é ${formatarMoeda(c.segundaTele)}.`
                : c.frete === 0
                ? (valorSegundaTele(config) > 0 && !c.taxaTele ? `🎉 Entrega grátis! A 1ª tele do dia é grátis; um 2º pedido com entrega hoje paga ${formatarMoeda(valorSegundaTele(config))}. Aproveite e coloque tudo neste pedido 😉` : "🎉 Entrega grátis!")
                : (valorBairro > 0 && Number(config.freteGratisAcima) > 0 && faltam > 0 ? `Faltam ${formatarMoeda(faltam)} para a entrega sair grátis.` : "");
        } else {
            $("dica-frete").textContent = "";
        }
        atualizarEncomenda();
        if (etapa === 5) renderResumo();
    };

    $("carrinho-itens").addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-acao]");
        if (!btn) return;
        const item = carrinho.find((i) => i.chave === btn.closest(".item").dataset.chave);
        if (!item) return;
        if (btn.dataset.acao === "mais") {
            const prod = produtos.find((x) => x.id === item.id);
            if (prod && temEstoque(prod) && qtdNoCarrinho(item.id) + 1 > Number(prod.estoque)) {
                avisar(`Temos só ${prod.estoque} unidade(s) hoje.`); return;
            }
            const resta = prod && item.opcao ? restaDoSabor(prod, item.opcao) : null;
            if (resta !== null && resta < 1) {
                avisar(`De ${item.opcao} temos só ${estoqueDoSabor(prod, item.opcao)} hoje.`); return;
            }
            item.quantidade++;
        } else {
            item.quantidade--;
            if (item.quantidade <= 0) carrinho = carrinho.filter((i) => i !== item);
        }
        atualizarCarrinho();
    });

    const abrirCarrinho = () => {
        $("carrinho").classList.add("aberto");
        $("fundo-carrinho").classList.add("aberto");
        $("barra-carrinho").hidden = true;
        travar();
    };
    const fecharCarrinho = () => {
        $("carrinho").classList.remove("aberto");
        $("fundo-carrinho").classList.remove("aberto");
        destravar();
        atualizarCarrinho();
    };

    // Cupom
    $("cupom-aplicar").addEventListener("click", () => {
        const codigo = $("cupom").value.trim().toUpperCase();
        const msg = $("cupom-msg");
        const achado = cupons.find((c) => (c.codigo || "").toUpperCase() === codigo);
        const { subtotal } = calcular();
        cupomAplicado = null;
        if (!codigo) { msg.textContent = ""; }
        else if (!achado || achado.ativo === false) { msg.textContent = "Esse cupom não existe ou não vale mais."; msg.className = "cupom-msg erro"; }
        else if (achado.validade && new Date(`${achado.validade}T23:59:59`) < new Date()) { msg.textContent = "Esse cupom já venceu."; msg.className = "cupom-msg erro"; }
        else if (achado.valorMinimo && subtotal < Number(achado.valorMinimo)) { msg.textContent = `Esse cupom vale para pedidos a partir de ${formatarMoeda(achado.valorMinimo)}.`; msg.className = "cupom-msg erro"; }
        else {
            cupomAplicado = achado;
            msg.textContent = `Cupom aplicado: ${achado.tipo === "fixo" ? formatarMoeda(achado.valor) : achado.valor + "%"} de desconto!`;
            msg.className = "cupom-msg ok";
        }
        atualizarCarrinho();
    });

    // Entrega x retirada
    document.querySelectorAll(".alternar-btn").forEach((btn) => btn.addEventListener("click", () => {
        tipoEntrega = btn.dataset.tipo;
        document.querySelectorAll(".alternar-btn").forEach((b) => b.classList.toggle("ativo", b === btn));
        $("campos-entrega").hidden = tipoEntrega !== "entrega";
        $("campos-retirada").hidden = tipoEntrega !== "retirada";
        $("campo-endereco-promo").hidden = tipoEntrega !== "retirada";
        atualizarCarrinho();
    }));
    $("bairro").addEventListener("change", atualizarCarrinho);

    // Pagamento
    document.querySelectorAll('input[name="pagamento"]').forEach((r) => r.addEventListener("change", () => {
        document.querySelectorAll(".pagamento").forEach((l) => l.classList.toggle("selecionado", l.contains(r) && r.checked));
        $("campo-troco").hidden = r.value !== "Dinheiro";
        $("campo-dividir").hidden = r.value !== "Dividir";
        atualizarDividir();
        renderResumo();
    }));
    $("valor-pix-parte").addEventListener("input", () => { atualizarDividir(); renderResumo(); });
    $("troco").addEventListener("input", renderResumoDepois);
    function renderResumoDepois() { renderResumo(); }

    // Lembra nome, WhatsApp e endereço neste celular: na próxima compra já vem preenchido
    const CHAVE_CLIENTE = "usina_cliente";
    // Endereço de quem vai buscar (rua, número e bairro separados): vai junto num texto só para a Dani
    const enderecoRetirada = () => {
        const rua = $("ret-rua").value.trim(), num = $("ret-numero").value.trim(), bairro = $("ret-bairro").value.trim();
        if (!rua && !num && !bairro) return "";
        return `${rua}${num ? `, nº ${num}` : ""}${bairro ? ` — ${bairro}` : ""}`.replace(/^, /, "").replace(/^ — /, "");
    };
    const lembrarCliente = () => {
        try {
            localStorage.setItem(CHAVE_CLIENTE, JSON.stringify({
                nome: $("cliente-nome").value.trim(), telefone: formatarWhats($("cliente-telefone").value),
                endereco: $("endereco").value.trim(), numero: $("endereco-numero").value.trim(), referencia: $("referencia").value.trim(),
                bairro: fretes[$("bairro").value]?.bairro || "",
                retRua: $("ret-rua").value.trim(), retNumero: $("ret-numero").value.trim(), retBairro: $("ret-bairro").value.trim(),
            }));
        } catch (e) { /* sem armazenamento */ }
    };
    (() => {
        let c = null;
        try { c = JSON.parse(localStorage.getItem(CHAVE_CLIENTE) || "null"); } catch (e) { /* ignora */ }
        if (!c) return;
        const por = (id, v) => { if (v && !$(id).value) $(id).value = v; };
        por("cliente-nome", c.nome); por("cliente-telefone", c.telefone);
        por("endereco", c.endereco); por("endereco-numero", c.numero); por("referencia", c.referencia);
        // Quem vai buscar: usa o que guardou (ou o endereço da última entrega)
        por("ret-rua", c.retRua || c.endereco); por("ret-numero", c.retNumero || c.numero); por("ret-bairro", c.retBairro || c.bairro);
        if (c.bairro && !$("bairro").value) {
            const i = fretes.findIndex((f) => f.bairro === c.bairro);
            if (i >= 0) $("bairro").value = String(i);
        }
    })();
    $("resumo").addEventListener("click", (e) => {
        if (!e.target.closest("#corrigir-whats")) return;
        mostrarEtapa(2);
        setTimeout(() => { $("cliente-telefone").scrollIntoView({ behavior: "smooth", block: "center" }); $("cliente-telefone").focus(); $("cliente-telefone").select(); }, 150);
    });

    // Máscara do telefone (limpa +55, espaços e traços ao colar)
    $("cliente-telefone").addEventListener("input", (e) => {
        let v = digitosWhats(e.target.value).slice(0, 11);
        e.target.classList.remove("erro");
        $("tel-erro").hidden = true;
        if (v.length > 6) v = `(${v.slice(0, 2)}) ${v.slice(2, 7)}-${v.slice(7)}`;
        else if (v.length > 2) v = `(${v.slice(0, 2)}) ${v.slice(2)}`;
        else if (v.length) v = `(${v}`;
        e.target.value = v;
    });
    document.querySelectorAll(".campo input, .campo select").forEach((el) =>
        el.addEventListener("input", () => el.classList.remove("erro")));

    // ─── ETAPAS ──────────────────────────────────────────────────────────────
    const exigir = (ids) => {
        let ok = true;
        ids.forEach((id) => {
            const el = $(id);
            const vazio = !el.value.trim();
            el.classList.toggle("erro", vazio);
            if (vazio && ok) { el.focus(); ok = false; }
        });
        if (!ok) avisar("Preencha os campos marcados em vermelho.");
        return ok;
    };

    const validarEtapa = () => {
        if (etapa === 1) {
            if (!carrinho.length) { avisar("Seu carrinho está vazio."); return false; }
            if (carrinhoMisturado()) { avisar("Encomendas e produtos para hoje precisam ser pedidos diferentes. Finalize um e depois faça o outro."); $("aviso-misturado").scrollIntoView({ behavior: "smooth", block: "center" }); return false; }
            return true;
        }
        if (etapa === 2) {
            if (temEncomenda()) {
                if (!exigir(["enc-data"])) return false;
                const i = infoEncomenda();
                if (i.data < isoHoje(0)) { $("enc-data").classList.add("erro"); avisar("Essa data já passou. Escolha outro dia."); return false; }
                if (i.data < isoHoje(i.antecedencia)) {
                    $("enc-data").classList.add("erro");
                    avisar(`Encomendas precisam de ${i.antecedencia} dias de antecedência. Escolha a partir de ${dataBR(isoHoje(i.antecedencia))}, ou chame no WhatsApp para ver se dá antes.`);
                    return false;
                }
                if (!$("enc-ciente").checked) {
                    $("enc-aviso-data").classList.add("erro");
                    $("enc-aviso-data").scrollIntoView({ behavior: "smooth", block: "center" });
                    avisar("Marque que vai aguardar a confirmação da data."); return false;
                }
                if (tipoEntrega === "retirada") $("retirada-data").value = i.data;
            }
            if (tipoEntrega === "entrega") {
                const encFut = temEncomenda() && $("enc-data").value && $("enc-data").value > isoHoje(0);
                const diaEntrega = encFut ? $("enc-data").value : new Date();
                if (!teleNoDia(config, diaEntrega)) {
                    avisar(encFut && noPeriodoSoRetirada(config, diaEntrega) ? `${textoPeriodoSoRetirada(config)} Escolha "Vou buscar" ou outra data.`
                        : encFut ? "Nesse dia não temos tele-entrega, só retirada no local. Escolha \"Vou buscar\" ou outro dia." : `${textoSemTeleHoje(config)} Escolha "Vou buscar".`);
                    return false;
                }
                if (situacaoTele(config).semEntrega && !encFut) {
                    const st = situacaoTele(config);
                    const inicio = st.semMomento ? textoTeleMomento(config) : st.encerrada ? `${semPontoFinal(avisoSite(config, "teleEncerrada"))}.` : "As entregas de hoje já encerraram.";
                    avisar(ifoodLink() ? `${inicio} Escolha "Vou buscar" ou peça com entrega pelo iFood.` : `${inicio} Escolha "Vou buscar".`);
                    $("info-tele").scrollIntoView({ behavior: "smooth", block: "center" });
                    return false;
                }
                if ($("endereco").value.trim() && !$("endereco-numero").value.trim()) {
                    $("endereco-numero").classList.add("erro"); $("endereco-numero").focus();
                    avisar("Falta o número da casa. Se não tiver número, escreva S/N."); return false;
                }
                if (!exigir(["bairro", "endereco", "endereco-numero"])) return false;
                if (!$("caixa-chuva").hidden && !$("chuva-ciente").checked) {
                    $("caixa-chuva").classList.add("erro");
                    $("caixa-chuva").scrollIntoView({ behavior: "smooth", block: "center" });
                    avisar("Hoje está chovendo: marque que vai ficar atento(a) à entrega."); return false;
                }
                const { subtotal } = calcular();
                if (Number(config.pedidoMinimo) > 0 && subtotal < Number(config.pedidoMinimo)) {
                    avisar(`O pedido mínimo para entrega é ${formatarMoeda(config.pedidoMinimo)}.`); return false;
                }
            } else {
                atualizarHorariosRetirada();
                if (!exigir(["retirada-data", "retirada-hora"])) return false;
                if (!$("retirada-ciente").checked) {
                    $("caixa-retirada").classList.add("erro");
                    $("caixa-retirada").scrollIntoView({ behavior: "smooth", block: "center" });
                    avisar("Marque que vai esperar a confirmação para buscar."); return false;
                }
                const [a, m, d] = $("retirada-data").value.split("-").map(Number);
                const dia = new Date(a, m - 1, d).getDay();
                if (Array.isArray(config.retiradaDias) && !config.retiradaDias.includes(dia)) {
                    $("retirada-data").classList.add("erro");
                    avisar("Nesse dia não abrimos para retirada. Escolha outro dia."); return false;
                }
            }
            return true;
        }
        if (etapa === 4) {
            if (!exigir(["cliente-nome", "cliente-telefone"])) return false;
            const probTel = problemaWhats($("cliente-telefone").value);
            if (probTel) {
                $("cliente-telefone").classList.add("erro");
                $("tel-erro").textContent = probTel; $("tel-erro").hidden = false;
                $("cliente-telefone").focus();
                avisar(probTel); return false;
            }
            if (tipoEntrega === "retirada" && temEncomenda()) {
                const falta = [["ret-rua", 3, "a rua"], ["ret-numero", 1, "o número (se não tiver, escreva S/N)"], ["ret-bairro", 3, "o bairro"]]
                    .find(([id, min]) => $(id).value.trim().length < min);
                if (falta) {
                    $(falta[0]).classList.add("erro"); $(falta[0]).focus();
                    avisar(`Para encomendas, precisamos do seu endereço: falta ${falta[2]}.`); return false;
                }
            }
            return true;
        }
        return true;
    };

    const mostrarEtapa = (n) => {
        etapa = n;
        document.querySelectorAll(".etapa[data-etapa]").forEach((s) => { s.hidden = Number(s.dataset.etapa) !== n; });
        document.querySelectorAll("#etapas li").forEach((li) => {
            const k = Number(li.dataset.etapa);
            li.classList.toggle("ativa", k === n);
            li.classList.toggle("feita", k < n);
        });
        $("voltar").hidden = n === 1;
        $("avancar").hidden = n === 5;
        $("enviar").hidden = n !== 5;
        if (n === 5) renderResumo();
        $("carrinho-conteudo").scrollTop = 0;
    };

    // Rua e número em campos separados (os dois obrigatórios), juntos na mensagem: "Rua das Flores, nº 120"
    const ruaENumero = () => {
        const rua = $("endereco").value.trim().replace(/[\s,]+$/, "");
        const num = $("endereco-numero").value.trim();
        return num ? `${rua}, nº ${num}` : rua;
    };

    const textoEntrega = () => {
        if (tipoEntrega === "entrega") {
            const f = fretes[$("bairro").value];
            const ref = $("referencia").value.trim();
            return { titulo: "Entrega", linhas: [ruaENumero(), `Bairro: ${f ? f.bairro : ""}`, ...(ref ? [`Referência: ${ref}`] : [])] };
        }
        const [a, m, d] = ($("retirada-data").value || "--").split("-");
        const v = $("retirada-hora").value;
        const min = Number(v);
        if (v && min >= 1440) {
            const iso = `${a}-${m}-${d}`;
            return { titulo: "Retirada", linhas: [`${diaMais(iso, 1, true)} das ${faixa(min)} (madrugada — noite de ${d}/${m})`] };
        }
        const madrugada = v && madrugadaAte >= 0 && min <= madrugadaAte && min < inicioRet;
        return { titulo: "Retirada", linhas: [`${d}/${m}/${a} das ${v ? faixa(min) : ""}${madrugada ? " (madrugada)" : ""}`] };
    };

    // Pagar em duas formas: parte no Pix e o restante no cartão (maquininha na entrega)
    const valorAPagar = () => (temEncomenda() ? infoEncomenda().restante : calcular().total);
    const lerValor = (t) => { const n = Number(String(t || "").replace(/[^\d,.]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")); return n > 0 ? Math.round(n * 100) / 100 : 0; };
    const dividido = () => {
        const total = valorAPagar();
        const pix = Math.min(lerValor($("valor-pix-parte").value), total);
        return { total, pix, cartao: Math.max(0, Math.round((total - pix) * 100) / 100) };
    };
    const atualizarDividir = () => {
        const el = $("dividir-resto");
        if (!el || $("campo-dividir").hidden) return;
        const d = dividido();
        el.classList.remove("erro");
        if (!d.pix) el.innerHTML = `Total a pagar: <b>${formatarMoeda(d.total)}</b>. Digite a parte do Pix e o resto vai no cartão.`;
        else if (d.pix >= d.total) { el.classList.add("erro"); el.textContent = `O Pix já cobre tudo (${formatarMoeda(d.total)}). Se for pagar só no Pix, escolha a opção "Pix".`; }
        else el.innerHTML = `💠 Pix: <b>${formatarMoeda(d.pix)}</b> &nbsp;+&nbsp; 💳 Cartão: <b>${formatarMoeda(d.cartao)}</b>`;
    };
    const textoPagamento = () => {
        const forma = document.querySelector('input[name="pagamento"]:checked').value;
        if (forma === "Dividir") { const d = dividido(); return `Pix ${formatarMoeda(d.pix)} + Cartão ${formatarMoeda(d.cartao)} (maquininha na entrega)`; }
        if (forma !== "Dinheiro") return forma;
        const troco = $("troco").value;
        return Number(troco) > 0 ? `Dinheiro (troco para ${formatarMoeda(Number(troco))})` : "Dinheiro (sem troco)";
    };

    // Pix do pedido normal na tela de "pedido enviado": chave com botão Copiar + QR Code
    const caixaPixPedido = (valor, codigo) => {
        const pix = (config.chavePix || "").trim();
        const link = config.pixNome ? `pix.html?c=${encodeURIComponent(codigo)}&v=${Number(valor).toFixed(2)}` : "";
        return `
            <p class="enc-titulo">💠 Pagamento no Pix</p>
            <div class="enc-valores"><span>Valor</span><b>${formatarMoeda(valor)}</b></div>
            <div class="enc-pix"><span>Chave Pix: <b>${escaparHtml(pix)}</b></span><button type="button" class="btn-copiar" data-copiar="${escaparHtml(pix)}"><i class="fa-regular fa-copy" aria-hidden="true"></i> Copiar</button></div>
            ${config.pixNome ? `<p><small>${escaparHtml(config.pixNome)}${config.pixBanco ? ` · ${escaparHtml(config.pixBanco)}` : ""}</small></p>` : ""}
            ${link ? `<p><a class="btn-qr-pix" href="${link}" target="_blank" rel="noopener"><i class="fa-solid fa-qrcode" aria-hidden="true"></i> Pagar com QR Code ou copia e cola</a></p>` : ""}
            <p><small>Depois de pagar, envie o comprovante na conversa do WhatsApp. 🥰</small></p>`;
    };
    const caixaSinal = (i, depois = false) => {
        const pix = (config.chavePix || "").trim();
        return `
            <p class="enc-titulo">${i.natal ? "🎄 Encomenda de Natal" : "📦 Encomenda"} · ${escaparHtml(dataBR(i.data))}</p>
            <p>${depois ? "Sua encomenda fica <b>reservada</b>. Para confirmar, pague o sinal:" : "Para confirmar a encomenda, você paga só o sinal agora:"}</p>
            <div class="enc-valores">
                <span>Sinal (${i.pct}%) no Pix</span><b>${formatarMoeda(i.sinal)}</b>
                <span>Restante na ${tipoEntrega === "entrega" ? "entrega" : "retirada"}</span><b>${formatarMoeda(i.restante)}</b>
            </div>
            ${pix ? `<div class="enc-pix"><span>Chave Pix: <b id="${depois ? "pix-sucesso" : "pix-resumo"}">${escaparHtml(pix)}</b></span><button type="button" class="btn-copiar" data-copiar="${escaparHtml(pix)}"><i class="fa-regular fa-copy" aria-hidden="true"></i> Copiar</button></div>` : `<p><small>A chave Pix vem na resposta do WhatsApp.</small></p>`}
            <p><small>Depois de pagar, envie o comprovante na conversa do WhatsApp. A encomenda é confirmada quando o sinal chegar.</small></p>`;
    };
    document.addEventListener("click", async (e) => {
        const b = e.target.closest("[data-copiar]");
        if (!b) return;
        try { await navigator.clipboard.writeText(b.dataset.copiar); avisar("Chave Pix copiada!"); } catch { avisar("Copie a chave: " + b.dataset.copiar); }
    });

    function renderResumo() {
        atualizarDividir();
        const c = calcular();
        const enc = temEncomenda();
        $("enc-pagamento").hidden = !enc;
        $("titulo-pagamento").textContent = enc ? "Como vai pagar o restante?" : "Como vai pagar?";
        if (enc) $("enc-pagamento").innerHTML = caixaSinal(infoEncomenda());
        const ent = textoEntrega();
        $("resumo").innerHTML = `
            <h5>Itens</h5>
            <ul>${carrinho.map((i) => `<li><span>${i.quantidade}x ${escaparHtml(i.nome)}${detalheItem(i) ? ` <small>(${escaparHtml(detalheItem(i))})</small>` : ""}</span><span>${formatarMoeda(i.preco * i.quantidade)}</span></li>`).join("")}</ul>
            <h5>${ent.titulo}</h5>
            <p>${ent.linhas.map(escaparHtml).join("<br>")}</p>
            <h5>Para</h5>
            <p>${escaparHtml($("cliente-nome").value)}</p>
            <div class="conferir-whats">
                <span>📱 Vamos falar com você neste WhatsApp:</span>
                <b>${escaparHtml(formatarWhats($("cliente-telefone").value))}</b>
                <button type="button" class="link-corrigir" id="corrigir-whats">Está errado? Corrigir</button>
            </div>
            <h5>Pagamento</h5>
            <p>${escaparHtml(textoPagamento())}${cupomAplicado ? `<br>Cupom ${escaparHtml(cupomAplicado.codigo)}: - ${formatarMoeda(c.desconto)}` : ""}</p>
            ${$("observacoes").value.trim() ? `<h5>Observação</h5><p>${escaparHtml($("observacoes").value.trim())}</p>` : ""}`;
    }

    const gerarCodigo = () => {
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        let s = "US";
        for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
        return s;
    };

    const enviarPedido = async () => {
        if (!carrinho.length) return;
        const fechado = motivoFechado();
        const soEncomendaFutura = temEncomenda() && !carrinhoMisturado() && $("enc-data").value > isoHoje(0);
        if (fechado && !soEncomendaFutura) { atualizarFechado(); avisar(fechado.curto); return; }
        const formaPag = document.querySelector('input[name="pagamento"]:checked').value;
        if (formaPag === "Dividir") {
            const d = dividido();
            if (!d.pix || d.pix >= d.total) {
                $("campo-dividir").scrollIntoView({ behavior: "smooth", block: "center" });
                $("valor-pix-parte").focus();
                avisar(!d.pix ? "Digite quanto vai pagar no Pix (o resto vai no cartão)." : "O valor do Pix é igual ou maior que o total. Escolha só \"Pix\".");
                return;
            }
        }
        const c = calcular();
        const codigo = gerarCodigo();
        const ent = textoEntrega();
        const pagamento = textoPagamento();
        const obs = $("observacoes").value.trim();
        const itensTxt = carrinho.map((i) => `• ${i.quantidade}x ${i.nome}${detalheItem(i) ? ` (${detalheItem(i)})` : ""} — ${formatarMoeda(i.preco * i.quantidade)}`).join("\n");

        const enc = temEncomenda() ? infoEncomenda() : null;
        let msg = enc
            ? `*${enc.natal ? "🎄 NOVA ENCOMENDA DE NATAL" : "📦 NOVA ENCOMENDA"} — ${config.nomeLoja}*\n*Encomenda nº ${codigo}* · _aguardando o sinal no Pix_\n📅 *Para:* ${dataBR(enc.data)} _(data a confirmar)_\n${!teleNoDia(config, enc.data) ? "⚠️ *DIA DE FOLGA — confirmar disponibilidade*\n" : ""}\n${itensTxt}\n\n`
            : `*NOVO PEDIDO — ${config.nomeLoja}*\n*Pedido nº ${codigo}*\n\n${itensTxt}\n\n`;
        msg += `Subtotal: ${formatarMoeda(c.subtotal)}\n`;
        if (c.desconto > 0) msg += `Desconto (${cupomAplicado.codigo}): - ${formatarMoeda(c.desconto)}\n`;
        if (tipoEntrega === "entrega") msg += `Entrega: ${c.frete === 0 ? "Grátis" : formatarMoeda(c.frete)}${c.taxaTele ? " (tele terceirizada, fora do horário da tele-entrega)" : c.segundaTele ? " (2º pedido com tele hoje)" : ""}\n`;
        msg += `*Total: ${formatarMoeda(c.total)}*\n\n`;
        const obsRet = tipoEntrega === "retirada" ? $("retirada-obs").value.trim() : "";
        const endPromo = tipoEntrega === "retirada" ? enderecoRetirada().slice(0, 250) : "";
        msg += tipoEntrega === "retirada" ? `*Retirada (horário de preferência, a confirmar):*\n${ent.linhas.join("\n")}\n` : `*${ent.titulo}:*\n${ent.linhas.join("\n")}\n`;
        if (obsRet) msg += `📝 ${obsRet}\n`;
        if (tipoEntrega === "retirada") msg += `⏳ Vou aguardar a confirmação do horário para buscar.\n`;
        const chuvaEntrega = tipoEntrega === "entrega" && !$("caixa-chuva").hidden;
        if (chuvaEntrega) msg += `🌧️ Está chovendo: vou ficar atento(a) e esperar no portão quando a entrega sair.\n`;
        msg += `\n`;
        if (enc) msg += `*Sinal (${enc.pct}%) no Pix:* ${formatarMoeda(enc.sinal)} — vou enviar o comprovante\n*Restante:* ${formatarMoeda(enc.restante)}\n\n`;
        msg += `*Cliente:* ${$("cliente-nome").value.trim()}\n*WhatsApp:* ${$("cliente-telefone").value}\n*Pagamento${enc ? " do restante" : ""}:* ${pagamento}`;
        if (endPromo) msg += `\n*Endereço:* ${endPromo}`;
        if (obs) msg += `\n*Observação:* ${obs}`;
        // Pagamento no Pix (pedido normal): a chave já vai na conversa, para a cliente pagar sem esperar
        const pixAgora = !enc && /pix/i.test(pagamento) && (config.chavePix || "").trim();
        if (pixAgora) {
            const valorPixAgora = formaPag === "Dividir" ? dividido().pix : c.total;
            msg += `\n\n💠 *Pix para pagamento:* ${config.chavePix.trim()}${config.pixNome ? `\n${config.pixNome}${config.pixBanco ? ` · ${config.pixBanco}` : ""}` : ""}\nValor: ${formatarMoeda(valorPixAgora)}`;
        }

        // Abre o WhatsApp primeiro (alguns celulares bloqueiam se demorar)
        window.open(linkWhats(msg), "_blank");

        if (tipoEntrega === "entrega" && !(enc && enc.data > isoHoje(0))) contarTeleHoje();
        lembrarCliente();

        // Registra o pedido para aparecer no painel da Usina
        try {
            // Mesmo formato do painel (pedidos ao vivo, etapas, caixa e relatórios)
            const hojeIso = new Date().toLocaleDateString("sv-SE");
            const numeroDoDia = (await Dados.listar("pedidos")).filter((x) => x.dia === hojeIso).length + 1;
            const bairroNome = tipoEntrega === "entrega" ? (fretes[$("bairro").value]?.bairro || "") : "";
            const itensPainel = carrinho.map((i) => ({
                nome: i.nome, tamanho: i.tamanho || "", quantidade: i.quantidade, preco: i.preco, produtoId: Number(i.id) || null,
                detalhes: detalheItem(i) || "", extras: 0, adicionais: (i.adicionais || []).map((a) => String(a.nome || a)), opcao: i.opcao || "",
            }));
            await Dados.salvar("pedidos", codigo, {
                numero: numeroDoDia, codigo, dia: hojeIso, criadoEm: new Date().toISOString(), origem: "site",
                tipo: tipoEntrega === "entrega" ? "entrega" : "retirada", bairro: bairroNome,
                cliente: $("cliente-nome").value.trim(), telefone: $("cliente-telefone").value.replace(/\D/g, ""),
                endereco: tipoEntrega === "entrega" ? { rua: [ruaENumero(), $("referencia").value.trim()].filter(Boolean).join(" — "), numero: "", bairro: bairroNome, cep: "" } : null,
                retirada: tipoEntrega === "retirada" ? ent.linhas[0] : "",
                observacoes: [obs, obsRet, tipoEntrega === "retirada" && ent.linhas[0] ? `Retirada: ${ent.linhas[0]}` : ""].filter(Boolean).join(" · "),
                talher: false, troco: "", pagamento, status: "recebido", pago: false,
                itens: itensPainel, qtdItens: itensPainel.reduce((a, x) => a + x.quantidade, 0),
                subtotal: c.subtotal, desconto: c.desconto, taxaEntrega: c.frete, total: c.total,
                ...(enc ? { encomenda: { data: enc.data, tipo: "encomenda", percentual: enc.pct, sinal: enc.sinal, restante: enc.restante, sinalPago: false } } : {}),
            });
        } catch (e) {
            console.warn("Pedido enviado pelo WhatsApp, mas não foi registrado no painel:", e);
        }

        document.querySelectorAll(".etapa[data-etapa]").forEach((s) => { s.hidden = true; });
        $("etapas").hidden = true;
        $("carrinho-totais").hidden = true;
        $("carrinho-botoes").hidden = true;
        $("codigo-pedido").textContent = codigo;
        $("enc-sucesso").hidden = !enc && !pixAgora;
        if (enc) $("enc-sucesso").innerHTML = caixaSinal(enc, true);
        else if (pixAgora) $("enc-sucesso").innerHTML = caixaPixPedido(formaPag === "Dividir" ? dividido().pix : c.total, codigo);
        $("sucesso-retirada").hidden = tipoEntrega !== "retirada";
        $("sucesso-chuva").hidden = !chuvaEntrega;
        $("etapa-sucesso").hidden = false;
    };

    const novoPedido = () => {
        carrinho = []; cupomAplicado = null;
        $("cupom").value = ""; $("cupom-msg").textContent = ""; $("observacoes").value = ""; $("retirada-obs").value = ""; $("enc-data").value = ""; $("enc-ciente").checked = false;
        $("etapa-sucesso").hidden = true;
        $("etapas").hidden = false; $("carrinho-totais").hidden = false; $("carrinho-botoes").hidden = false;
        mostrarEtapa(1);
        fecharCarrinho();
    };

    // ─── EVENTOS GERAIS ──────────────────────────────────────────────────────
    $("botao-carrinho").addEventListener("click", abrirCarrinho);
    $("barra-carrinho").addEventListener("click", abrirCarrinho);
    $("carrinho-fechar").addEventListener("click", fecharCarrinho);
    $("fundo-carrinho").addEventListener("click", fecharCarrinho);
    $("avancar").addEventListener("click", () => { if (validarEtapa() && etapa < 5) mostrarEtapa(etapa + 1); });
    $("voltar").addEventListener("click", () => { if (etapa > 1) mostrarEtapa(etapa - 1); });
    $("enviar").addEventListener("click", enviarPedido);
    $("novo-pedido").addEventListener("click", novoPedido);
    $("etapas").addEventListener("click", (e) => {
        const li = e.target.closest("li");
        if (li && Number(li.dataset.etapa) < etapa) mostrarEtapa(Number(li.dataset.etapa));
    });

    document.addEventListener("click", (e) => {
        const add = e.target.closest("[data-add]");
        if (add) {
            const id = Number(add.dataset.add);
            const prod = produtos.find((x) => x.id === id);
            if (prod && precisaEscolher(prod)) abrirProduto(id);
            else adicionar(id);
            return;
        }
        const abrir = e.target.closest("[data-abrir]");
        if (abrir) abrirProduto(Number(abrir.dataset.abrir));
    });

    $("chips").addEventListener("click", (e) => {
        const chip = e.target.closest(".chip");
        if (!chip) return;
        categoriaAtiva = chip.dataset.cat || null;
        renderChips();
        renderCatalogo();
        document.getElementById("cardapio").scrollIntoView({ behavior: "smooth" });
    });

    $("busca").addEventListener("input", (e) => {
        termoBusca = e.target.value;
        if (termoBusca) { categoriaAtiva = null; renderChips(); }
        renderCatalogo();
    });

    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        if ($("modal-produto").classList.contains("aberto")) fecharProduto();
        else if ($("carrinho").classList.contains("aberto")) fecharCarrinho();
    });

    // ─── INICIAR ─────────────────────────────────────────────────────────────
    aplicarConfig();
    if (tipoEntrega === "retirada") document.querySelector('.alternar-btn[data-tipo="retirada"]').click();
    renderChips();
    renderCatalogo();
    renderVitrineNatal();
    atualizarCarrinho();
    mostrarEtapa(1);
});
