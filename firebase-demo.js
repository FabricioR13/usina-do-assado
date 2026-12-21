// ═════════════════════════════════════════════════════════════════════════════
//  BANCO DE DEMONSTRAÇÃO — imita o Firebase (Firestore + login) dentro do navegador
//  Desenvolvido por TF Solutions
//
//  O painel foi feito para o Firebase. Na demonstração não existe banco de verdade:
//  tudo fica salvo no próprio navegador (localStorage, chave "usina_demo_v1"), o mesmo
//  lugar onde a loja guarda o cardápio e os pedidos. Assim um pedido feito no site
//  aparece no painel na hora, e o que a dona muda no painel aparece no site.
//  Login da demonstração: qualquer e-mail com a senha 1234.
// ═════════════════════════════════════════════════════════════════════════════
(() => {
    const CHAVE = "usina_demo_v1";
    const CHAVE_LOGIN = "usina_painel_logado";
    const SENHA = "1234";
    const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

    // ── Timestamp e valores especiais ─────────────────────────────────────────
    class Timestamp {
        constructor(ms) { this._ms = ms; }
        static fromDate(d) { return new Timestamp(new Date(d).getTime()); }
        static fromMillis(ms) { return new Timestamp(ms); }
        static now() { return new Timestamp(Date.now()); }
        toDate() { return new Date(this._ms); }
        toMillis() { return this._ms; }
        get seconds() { return Math.floor(this._ms / 1000); }
        get nanoseconds() { return (this._ms % 1000) * 1e6; }
        valueOf() { return this._ms; }
        toJSON() { return { __ts: this._ms }; }
    }
    class Especial { constructor(tipo, valor) { this.tipo = tipo; this.valor = valor; } }
    const FieldValue = {
        serverTimestamp: () => new Especial("agora"),
        increment: (n) => new Especial("somar", n),
        delete: () => new Especial("apagar"),
        arrayUnion: (...v) => new Especial("unir", v),
        arrayRemove: (...v) => new Especial("tirar", v),
    };

    const ehObj = (v) => v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Timestamp) && !(v instanceof Especial) && !(v instanceof Date) && v.__ts === undefined;
    const msDe = (v) => v instanceof Timestamp ? v._ms : v instanceof Date ? v.getTime() : (v && v.__ts !== undefined) ? v.__ts : (typeof v === "string" && ISO.test(v)) ? Date.parse(v) : v;

    // Para guardar: Date/Timestamp viram {__ts}
    function paraGuardar(v) {
        if (v instanceof Timestamp) return { __ts: v._ms };
        if (v instanceof Date) return { __ts: v.getTime() };
        if (Array.isArray(v)) return v.map(paraGuardar);
        if (ehObj(v)) { const o = {}; for (const k in v) if (v[k] !== undefined) o[k] = paraGuardar(v[k]); return o; }
        return v;
    }
    // Para entregar ao painel: {__ts} e datas ISO viram Timestamp
    function paraLer(v) {
        if (v && typeof v === "object" && v.__ts !== undefined) return new Timestamp(v.__ts);
        if (typeof v === "string" && ISO.test(v)) return new Timestamp(Date.parse(v));
        if (Array.isArray(v)) return v.map(paraLer);
        if (v && typeof v === "object") { const o = {}; for (const k in v) o[k] = paraLer(v[k]); return o; }
        return v;
    }
    const clonar = (v) => v === undefined ? undefined : JSON.parse(JSON.stringify(v));

    // Aplica um valor (resolve serverTimestamp, increment etc.)
    function resolver(atual, novo) {
        if (novo instanceof Especial) {
            if (novo.tipo === "agora") return { __ts: Date.now() };
            if (novo.tipo === "somar") return (Number(atual) || 0) + novo.valor;
            if (novo.tipo === "unir") { const a = Array.isArray(atual) ? [...atual] : []; novo.valor.forEach((x) => { if (!a.some((y) => JSON.stringify(y) === JSON.stringify(x))) a.push(paraGuardar(x)); }); return a; }
            if (novo.tipo === "tirar") { const a = Array.isArray(atual) ? atual : []; return a.filter((y) => !novo.valor.some((x) => JSON.stringify(paraGuardar(x)) === JSON.stringify(y))); }
            return undefined;
        }
        if (ehObj(novo)) {
            const base = ehObj(atual) ? { ...atual } : {};
            for (const k in novo) { const r = resolver(base[k], novo[k]); if (r === undefined) delete base[k]; else base[k] = r; }
            return base;
        }
        if (Array.isArray(novo)) return novo.map((x) => resolver(undefined, x));
        return paraGuardar(novo);
    }
    // set sem merge: troca o documento inteiro
    function substituir(novo) {
        const o = {};
        for (const k in novo) { const r = resolver(undefined, novo[k]); if (r !== undefined) o[k] = r; }
        return o;
    }
    // update: aceita "a.b.c"
    function atualizarCampos(doc, campos) {
        const d = clonar(doc) || {};
        for (const caminho in campos) {
            const partes = caminho.split(".");
            let alvo = d;
            for (let i = 0; i < partes.length - 1; i++) { if (!ehObj(alvo[partes[i]])) alvo[partes[i]] = {}; alvo = alvo[partes[i]]; }
            const ult = partes[partes.length - 1];
            const v = campos[caminho];
            const r = ehObj(v) ? substituir(v) : resolver(alvo[ult], v);
            if (r === undefined) delete alvo[ult]; else alvo[ult] = r;
        }
        return d;
    }

    // ── Banco no navegador ────────────────────────────────────────────────────
    let _cache = null;
    function ler() {
        if (_cache) return _cache;
        try { _cache = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { _cache = null; }
        if (!_cache && window.UsinaSeed) _cache = window.UsinaSeed.criarBanco();
        if (!_cache) _cache = {};
        if (window.UsinaSeed && window.UsinaSeed.completar) window.UsinaSeed.completar(_cache);
        return _cache;
    }
    function gravar() {
        try { localStorage.setItem(CHAVE, JSON.stringify(_cache)); }
        catch (e) { console.warn("Sem espaço no navegador para a demonstração:", e); }
        avisarOuvintes();
    }
    // Outra aba (o site) mudou o banco: recarrega e avisa o painel
    window.addEventListener("storage", (e) => {
        if (e.key !== CHAVE) return;
        _cache = null;
        avisarOuvintes();
    });

    const col = (nome) => { const b = ler(); b[nome] = b[nome] || {}; return b[nome]; };
    let _seq = 0;
    const novoId = () => (Date.now().toString(36) + (_seq++).toString(36) + Math.random().toString(36).slice(2, 8)).slice(0, 20).padEnd(20, "x");

    // Ponte com a loja: pausar no painel também pausa o site
    function ponteConfig(colNome, id) {
        if (colNome !== "configuracoes" || id !== "geral") return;
        const g = col("configuracoes").geral;
        if (!g) return;
        if ("lojaPausada" in g) g.pausado = !!g.lojaPausada;
    }

    // ── Documentos e consultas ────────────────────────────────────────────────
    class DocSnap {
        constructor(ref, dados) { this.ref = ref; this.id = ref.id; this._d = dados; this.exists = dados !== undefined; }
        data() { return this._d === undefined ? undefined : paraLer(clonar(this._d)); }
        get(campo) { const d = this.data() || {}; return campo.split(".").reduce((a, k) => a == null ? undefined : a[k], d); }
    }
    class DocRef {
        constructor(colNome, id) { this._col = colNome; this.id = String(id); this.path = `${colNome}/${this.id}`; }
        get parent() { return new ColRef(this._col); }
        collection(sub) { return new ColRef(`${this._col}/${this.id}/${sub}`); }
        _ler() {
            if (this._col === "admins") return { email: this.id }; // demonstração: qualquer e-mail entra
            const d = col(this._col)[this.id];
            return d === undefined ? undefined : d;
        }
        async get() { return new DocSnap(this, this._ler()); }
        async set(dados, opc) { this._set(dados, opc); gravar(); }
        _set(dados, opc) {
            const c = col(this._col);
            c[this.id] = opc && (opc.merge || opc.mergeFields) ? resolver(c[this.id], dados) : substituir(dados);
            ponteConfig(this._col, this.id);
        }
        async update(dados) { this._update(dados); gravar(); }
        _update(dados) {
            const c = col(this._col);
            if (c[this.id] === undefined) { const e = new Error("Documento não existe: " + this.path); e.code = "not-found"; throw e; }
            c[this.id] = atualizarCampos(c[this.id], dados);
            ponteConfig(this._col, this.id);
        }
        async delete() { this._delete(); gravar(); }
        _delete() { delete col(this._col)[this.id]; }
        onSnapshot(cb, erro) {
            const o = { tipo: "doc", ref: this, cb, ultimo: undefined };
            return registrar(o);
        }
    }
    class QuerySnap {
        constructor(docs, mudancas) {
            this.docs = docs; this.size = docs.length; this.empty = !docs.length; this._mud = mudancas || docs.map((d) => ({ type: "added", doc: d }));
        }
        forEach(fn) { this.docs.forEach(fn); }
        docChanges() { return this._mud; }
    }
    const comparar = (a, b) => {
        const x = msDe(a), y = msDe(b);
        if (x === y) return 0;
        if (x === undefined || x === null) return -1;
        if (y === undefined || y === null) return 1;
        return x < y ? -1 : 1;
    };
    const campoDe = (d, campo) => campo === "__name__" ? undefined : campo.split(".").reduce((a, k) => a == null ? undefined : a[k], d);
    function passa(d, [campo, op, valor]) {
        const v = campoDe(d, campo);
        switch (op) {
            case "==": return JSON.stringify(msDe(v)) === JSON.stringify(msDe(valor));
            case "!=": return v !== undefined && JSON.stringify(msDe(v)) !== JSON.stringify(msDe(valor));
            case ">=": return v !== undefined && v !== null && comparar(v, valor) >= 0;
            case ">": return v !== undefined && v !== null && comparar(v, valor) > 0;
            case "<=": return v !== undefined && v !== null && comparar(v, valor) <= 0;
            case "<": return v !== undefined && v !== null && comparar(v, valor) < 0;
            case "in": return Array.isArray(valor) && valor.some((x) => JSON.stringify(x) === JSON.stringify(v));
            case "not-in": return Array.isArray(valor) && !valor.some((x) => JSON.stringify(x) === JSON.stringify(v));
            case "array-contains": return Array.isArray(v) && v.some((x) => JSON.stringify(x) === JSON.stringify(valor));
            case "array-contains-any": return Array.isArray(v) && Array.isArray(valor) && v.some((x) => valor.some((y) => JSON.stringify(x) === JSON.stringify(y)));
            default: return true;
        }
    }
    class Query {
        constructor(colNome, filtros = [], ordens = [], lim = null) { this._col = colNome; this._f = filtros; this._o = ordens; this._l = lim; }
        where(campo, op, valor) { return new Query(this._col, [...this._f, [campo, op, valor]], this._o, this._l); }
        orderBy(campo, dir = "asc") { return new Query(this._col, this._f, [...this._o, [campo, dir]], this._l); }
        limit(n) { return new Query(this._col, this._f, this._o, n); }
        limitToLast(n) { return new Query(this._col, this._f, this._o, n); }
        startAfter() { return this; }
        _rodar() {
            const c = col(this._col);
            let lista = Object.keys(c).map((id) => ({ id, d: c[id] })).filter(({ d }) => this._f.every((f) => passa(d, f)));
            if (this._o.length) lista.sort((a, b) => {
                for (const [campo, dir] of this._o) { const r = comparar(campoDe(a.d, campo), campoDe(b.d, campo)); if (r) return dir === "desc" ? -r : r; }
                return 0;
            });
            if (this._l) lista = lista.slice(0, this._l);
            return lista.map(({ id, d }) => new DocSnap(new DocRef(this._col, id), d));
        }
        async get() { return new QuerySnap(this._rodar()); }
        onSnapshot(cb, erro) {
            if (typeof cb === "object" && cb) { erro = cb.error; cb = cb.next; }
            return registrar({ tipo: "query", q: this, cb, ultimo: null });
        }
    }
    class ColRef extends Query {
        constructor(nome) { super(nome); this.id = nome.split("/").pop(); this.path = nome; }
        doc(id) { return new DocRef(this._col, id === undefined ? novoId() : id); }
        async add(dados) { const r = this.doc(); await r.set(dados); return r; }
    }

    // ── "Ao vivo" (onSnapshot) ────────────────────────────────────────────────
    const ouvintes = new Set();
    function rodarOuvinte(o) {
        try {
            if (o.tipo === "doc") {
                const d = o.ref._ler();
                const s = JSON.stringify(d);
                if (o.ultimo === s) return;
                o.ultimo = s;
                o.cb(new DocSnap(o.ref, d));
            } else {
                const docs = o.q._rodar();
                const mapa = new Map(docs.map((d) => [d.id, JSON.stringify(d._d)]));
                const ant = o.ultimo;
                if (ant && ant.size === mapa.size && [...mapa].every(([k, v]) => ant.get(k) === v)) return;
                const mud = [];
                docs.forEach((d) => { if (!ant || !ant.has(d.id)) mud.push({ type: "added", doc: d }); else if (ant.get(d.id) !== mapa.get(d.id)) mud.push({ type: "modified", doc: d }); });
                if (ant) ant.forEach((v, k) => { if (!mapa.has(k)) mud.push({ type: "removed", doc: new DocSnap(new DocRef(o.q._col, k), undefined) }); });
                o.ultimo = mapa;
                o.cb(new QuerySnap(docs, mud));
            }
        } catch (e) { console.warn("[demo] ouvinte:", e); }
    }
    function registrar(o) {
        ouvintes.add(o);
        setTimeout(() => rodarOuvinte(o), 0);
        return () => ouvintes.delete(o);
    }
    let _agendado = false;
    function avisarOuvintes() {
        if (_agendado) return;
        _agendado = true;
        setTimeout(() => { _agendado = false; ouvintes.forEach(rodarOuvinte); }, 0);
    }

    // ── Lotes e transações ────────────────────────────────────────────────────
    class Lote {
        constructor() { this._ops = []; }
        set(ref, d, o) { this._ops.push(() => ref._set(d, o)); return this; }
        update(ref, d) { this._ops.push(() => ref._update(d)); return this; }
        delete(ref) { this._ops.push(() => ref._delete()); return this; }
        async commit() { this._ops.forEach((f) => f()); gravar(); }
    }
    const db = {
        collection: (nome) => new ColRef(nome),
        doc: (caminho) => { const p = caminho.split("/"); return new DocRef(p.slice(0, -1).join("/"), p[p.length - 1]); },
        batch: () => new Lote(),
        async runTransaction(fn) {
            const tx = {
                get: async (ref) => ref.get(),
                set(ref, d, o) { ref._set(d, o); return tx; },
                update(ref, d) { ref._update(d); return tx; },
                delete(ref) { ref._delete(); return tx; },
            };
            const r = await fn(tx);
            gravar();
            return r;
        },
        enablePersistence: async () => {},
        settings: () => {},
    };
    // usado pelo seed para gravar datas
    db._guardar = paraGuardar;

    // ── Login de demonstração ─────────────────────────────────────────────────
    const ouvintesLogin = new Set();
    const usuarioSalvo = () => {
        try { const e = sessionStorage.getItem(CHAVE_LOGIN) || localStorage.getItem(CHAVE_LOGIN); return e ? { email: e, uid: "demo", displayName: "Demonstração" } : null; } catch (e) { return null; }
    };
    let _persistir = "local";
    const auth = {
        languageCode: "pt",
        get currentUser() { return usuarioSalvo(); },
        async setPersistence(p) { _persistir = p; },
        async signInWithEmailAndPassword(email, senha) {
            if (String(senha) !== SENHA) { const e = new Error("Senha incorreta"); e.code = "auth/wrong-password"; throw e; }
            const em = String(email || "demo@usinadosassados.com.br").trim() || "demo@usinadosassados.com.br";
            (_persistir === "session" ? sessionStorage : localStorage).setItem(CHAVE_LOGIN, em);
            const u = usuarioSalvo();
            ouvintesLogin.forEach((cb) => cb(u));
            return { user: u };
        },
        async signOut() {
            sessionStorage.removeItem(CHAVE_LOGIN); localStorage.removeItem(CHAVE_LOGIN);
            ouvintesLogin.forEach((cb) => cb(null));
        },
        async sendPasswordResetEmail() {},
        onAuthStateChanged(cb) { ouvintesLogin.add(cb); setTimeout(() => cb(usuarioSalvo()), 0); return () => ouvintesLogin.delete(cb); },
    };

    const firestore = () => db;
    firestore.FieldValue = FieldValue;
    firestore.Timestamp = Timestamp;
    const authFn = () => auth;
    authFn.Auth = { Persistence: { LOCAL: "local", SESSION: "session", NONE: "none" } };
    authFn.GoogleAuthProvider = function () {};

    window.firebase = {
        initializeApp: () => ({}),
        apps: [{}],
        app: () => ({}),
        firestore,
        auth: authFn,
        storage: () => ({ ref: () => ({ put: async () => ({ ref: { getDownloadURL: async () => "" } }) }) }),
    };
    window.UsinaDemoBanco = { ler, gravar, resetar() { localStorage.removeItem(CHAVE); _cache = null; } };
})();
