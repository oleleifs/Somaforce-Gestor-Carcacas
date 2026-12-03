/* =========================================================
   PLANILHA GOOGLE
   Liga o site a uma planilha do Google Sheets pelo Apps Script (apps-script/Codigo.gs).
   - Lê a planilha ao abrir e a cada INTERVALO_SYNC (e ao voltar para a aba do navegador).
   - Situação, observação e medidas alteradas no site são gravadas na hora na planilha.
   O link do script e a chave ficam só neste navegador (não vão para o GitHub).
   ========================================================= */

let conexao = null;          // { url, chave }
let mapaPlanilha = {};       // campo interno -> cabeçalho da planilha (para gravar)
let colTelPlanilha = '';     // coluna de telefone da aba de vendas (se houver)
let infoPlanilha = null;     // { planilha, aba }
let ultimaSync = null;
let erroSync = '';
let ultimoHash = '';
let sincronizando = false;
let escritasPendentes = 0;
let fimUltimaEscrita = 0;
let timerSync = null;

/* ---------- Conexão guardada ---------- */
function carregarConexao() {
    try { conexao = JSON.parse(localStorage.getItem(PLANILHA_KEY)); }
    catch (e) { conexao = null; }
    if (!conexao || !conexao.url) conexao = null;
    return conexao;
}

function guardarConexao(c) {
    try { localStorage.setItem(PLANILHA_KEY, JSON.stringify(c)); }
    catch (e) { toast('Não foi possível guardar a conexão neste navegador.', true); }
}

// Link de acesso para a equipe: ...index.html#planilha=URL&chave=CHAVE
function lerConexaoDoLink() {
    const h = new URLSearchParams(location.hash.slice(1));
    const url = h.get('planilha');
    if (!url) return;
    guardarConexao({ url, chave: h.get('chave') || '' });
    history.replaceState(null, '', location.pathname + location.search);
}

function linkParaEquipe() {
    if (!conexao) return '';
    const p = new URLSearchParams({ planilha: conexao.url, chave: conexao.chave || '' });
    return `${location.origin}${location.pathname}#${p.toString()}`;
}

/* ---------- Comunicação com o Apps Script ---------- */
async function chamarPlanilha(metodo, corpo, c = conexao) {
    let resp;
    try {
        if (metodo === 'GET') {
            const sep = c.url.includes('?') ? '&' : '?';
            resp = await fetch(`${c.url}${sep}chave=${encodeURIComponent(c.chave || '')}&t=${Date.now()}`);
        } else {
            // Sem cabeçalho Content-Type: o navegador manda como texto e o Apps Script aceita sem bloqueio (CORS)
            resp = await fetch(c.url, { method: 'POST', body: JSON.stringify({ chave: c.chave || '', ...corpo }) });
        }
    } catch (e) {
        throw new Error('sem resposta do script. Confira a internet, o link e se ele foi publicado para "Qualquer pessoa"');
    }
    let j;
    try { j = await resp.json(); }
    catch (e) { throw new Error('o link não respondeu como o script do Gestor. Confira se é o link do "App da Web" (termina em /exec)'); }
    if (!j.ok) throw new Error(String(j.erro || 'erro desconhecido na planilha').replace(/\.+$/, ''));
    return j;
}

/* ---------- Leitura ---------- */
function aplicarDadosDaPlanilha(r) {
    const bruto = r.linhas.map(l => Object.fromEntries(r.cabecalhos.map((h, i) => [h, l[i] === '' ? null : l[i]])));
    if (!bruto.length) { toast('A aba da planilha está sem vendas.', true); return false; }

    // Planilha é a fonte da verdade: cadastros recomeçam a cada leitura
    numeros = {};
    pecas = {};
    const res = lerLinhasVendas(bruto);
    if (res.erro) { toast(res.erro, true); return false; }

    dados = res.linhas;
    dados.forEach(x => { x.id = x._idPlanilha; delete x._idPlanilha; });
    const semId = dados.filter(x => !x.id);
    if (semId.length) gerarIds(semId);

    acomp = {};
    aplicarAcompDaPlanilha(dados);
    aplicarPecasDaPlanilha(dados);
    Object.values(acomp).forEach(a => delete a.atualizadoEm);
    Object.values(pecas).forEach(p => delete p.atualizadoEm);

    mapaPlanilha = { ...res.mapa, ...res.mapaPeca };
    aplicarFila();
    colTelPlanilha = colunasTelefone(r.cabecalhos, [...Object.values(mapaPlanilha), COL_ID_PLANILHA])[0] || '';
    infoPlanilha = { planilha: r.planilha, aba: r.aba };
    meta = { arquivo: `Planilha Google "${r.planilha}"`, importadoEm: new Date().toISOString() };
    montarDashboard();
    return true;
}

async function sincronizar(manual = false) {
    if (!conexao || sincronizando || escritasPendentes) return;
    sincronizando = true;
    const inicio = Date.now();
    renderStatusPlanilha();
    try {
        const r = await chamarPlanilha('GET');
        // Se algo foi gravado enquanto a leitura estava em andamento, ela pode estar desatualizada
        if (escritasPendentes || inicio < fimUltimaEscrita) return;
        erroSync = '';
        ultimaSync = new Date();
        const hash = JSON.stringify([r.cabecalhos, r.linhas]);
        if (hash !== ultimoHash) {
            if (aplicarDadosDaPlanilha(r)) ultimoHash = hash;
        }
        if (manual) toast('Planilha atualizada.');
        // Reenvio automático: no máximo uma tentativa por ciclo de sincronização
        if (filaEnvio.some(i => i.envio) && Date.now() - ultimaTentativaFila > INTERVALO_SYNC - 2000) setTimeout(() => enviarFila(false), 500);
        renderFila();
    } catch (e) {
        erroSync = e.message;
        if (manual || !ultimaSync) toast('Não foi possível ler a planilha: ' + e.message + '.', true);
    } finally {
        sincronizando = false;
        renderStatusPlanilha();
    }
}

// Não atualiza a tela no meio de uma digitação ou com uma janela aberta
function podeSincronizarSozinho() {
    if (document.hidden || document.querySelector('dialog[open]')) return false;
    const a = document.activeElement;
    return !(a && a.matches && a.matches('.filters input, .filters select'));
}

function iniciarSync() {
    clearInterval(timerSync);
    timerSync = setInterval(() => { if (podeSincronizarSozinho()) sincronizar(); }, INTERVALO_SYNC);
}
document.addEventListener('visibilitychange', () => {
    if (modoPlanilha && !document.hidden && ultimaSync && Date.now() - ultimaSync > 5000) sincronizar();
});

/* ---------- Gravação ---------- */
// opc.aoErro(e): trata a falha por conta própria (sem o aviso padrão)
function enviarParaPlanilha(corpo, opc = {}) {
    escritasPendentes++;
    renderStatusPlanilha();
    let falhou = false;
    return chamarPlanilha('POST', corpo)
        .then(r => { if (opc.aoOk) opc.aoOk(r); })
        .catch(e => {
            falhou = true;
            if (opc.aoErro) opc.aoErro(e);
            else toast('Não foi possível gravar na planilha: ' + motivoFalha(e.message) + '. A tela volta a mostrar o que está na planilha.', true);
        })
        .finally(() => {
            escritasPendentes--;
            fimUltimaEscrita = Date.now();
            if (falhou) ultimoHash = ''; // força redesenhar com o que está na planilha
            renderStatusPlanilha();
            if (!escritasPendentes) setTimeout(() => sincronizar(), falhou ? 0 : 1500);
        });
}

function colunaOuAviso(campo, nome) {
    const col = mapaPlanilha[campo];
    if (!col) toast(`A planilha não tem a coluna "${nome}". A alteração ficou só nesta tela.`, true);
    return col;
}

// Venda ainda na fila: a mudança vai junto quando ela for enviada
function atualizarNaFila(id, extra, campo, valor) {
    const i = filaEnvio.find(x => x.id === id);
    if (!i) return false;
    Object.assign(i.extra, extra);
    const col = mapaPlanilha[campo];
    if (col) { i.campos = { ...(i.campos || {}), [col]: valor }; if (i.envio) i.envio.campos = i.campos; }
    salvarFila();
    return true;
}

function planilhaStatus(ids, status) {
    if (!modoPlanilha) return;
    const devol = id => (status === 'concluida' && acomp[id] && acomp[id].devolvidaEm) || '';
    ids = ids.filter(id => {
        if (!atualizarNaFila(id, { status }, 'status', STATUS[status].label)) return true;
        atualizarNaFila(id, {}, 'devolucao', devol(id));
        return false;
    });
    if (!ids.length) return;
    const col = colunaOuAviso('status', 'Situação');
    if (!col) return;
    // A coluna "Data devolução" é opcional: sem ela, a data fica só nesta tela
    const colDev = mapaPlanilha.devolucao;
    enviarParaPlanilha({ acao: 'linhas', alteracoes: ids.map(id => ({ id, campos: { [col]: STATUS[status].label, ...(colDev ? { [colDev]: devol(id) } : {}) } })) });
}

function planilhaObs(id, texto) {
    if (!modoPlanilha) return;
    if (atualizarNaFila(id, { obs: texto }, 'obs', texto)) return;
    const col = colunaOuAviso('obs', 'Observação');
    if (!col) return;
    enviarParaPlanilha({ acao: 'linhas', alteracoes: [{ id, campos: { [col]: texto } }] });
}

function planilhaPeca(chave, valores) {
    if (!modoPlanilha) return;
    if (!chave.startsWith('c:') || !mapaPlanilha.codPeca) {
        toast('Peça sem código: as medidas ficaram só nesta tela.', true);
        return;
    }
    const campos = {};
    CAMPOS_PECA.forEach(c => { if (mapaPlanilha[c.campo]) campos[mapaPlanilha[c.campo]] = valores[c.campo] || ''; });
    if (!Object.keys(campos).length) {
        toast('A planilha não tem colunas de medidas. As medidas ficaram só nesta tela.', true);
        return;
    }
    enviarParaPlanilha({ acao: 'peca', colCodigo: mapaPlanilha.codPeca, codigo: chave.slice(2), campos });
}

// Nova venda lançada no site: vira uma linha nova na planilha
function planilhaAdicionar(r, extra) {
    if (!modoPlanilha) return;
    const campos = {};
    const por = (campo, valor) => { if (mapaPlanilha[campo] && valor !== '' && valor != null) campos[mapaPlanilha[campo]] = valor; };
    por('codCliente', r.codCliente);
    por('cliente', r.cliente);
    por('venda', r.venda);
    por('codPeca', r.codPeca);
    por('peca', r.peca);
    por('marca', r.marca === '(sem marca)' ? '' : r.marca);
    por('vendedor', r.vendedor);
    por('status', STATUS[extra.status].label);
    por('obs', extra.obs);
    if (extra.status === 'concluida') por('devolucao', isoDia(new Date()));
    CAMPOS_PECA.forEach(c => por(c.campo, extra.specs[c.campo]));
    if (colTelPlanilha && extra.tels.length) campos[colTelPlanilha] = extra.tels.map(formatarTelefone).join(' / ');

    const avisos = [];
    if (!mapaPlanilha.status && extra.status !== 'pendente') avisos.push('Situação');
    if (!mapaPlanilha.obs && extra.obs) avisos.push('Observação');
    if (!colTelPlanilha && extra.tels.length) avisos.push('Telefone');
    if (avisos.length) toast(`A planilha não tem coluna de ${avisos.join(', ')}: isso ficou só nesta tela.`, true);

    filaEnvio.push({
        id: r.id,
        linha: { ...r, data: isoDia(r.data) },
        extra: { status: extra.status, obs: extra.obs, specs: extra.specs, tels: extra.tels },
        envio: { id: r.id, colData: mapaPlanilha.data, data: isoDia(r.data), campos },
        campos,
        erro: ''
    });
    salvarFila();
    enviarFila(true);
}

/* ---------- Fila de vendas lançadas ----------
   A venda só sai da fila quando aparece na planilha. Se a gravação falhar,
   ela continua guardada neste navegador, aparece na tabela como "não
   enviada" e o site tenta de novo a cada sincronização. */
let filaEnvio = [];
let enviandoFila = false;
let ultimaTentativaFila = 0;

function salvarFila() {
    try { localStorage.setItem(FILA_KEY, JSON.stringify(filaEnvio)); }
    catch (e) { toast('Não foi possível guardar a venda neste navegador.', true); }
}

function carregarFila() {
    try { filaEnvio = JSON.parse(localStorage.getItem(FILA_KEY)) || []; }
    catch (e) { filaEnvio = []; }
}

function motivoFalha(msg) {
    const val = msg.match(/c[ée]lula ([A-Z]+\d+).*valida[çc][ãa]o de dados.*?(?:valores?|values?):?\s*(.+?)\.?$/i);
    if (val || /violam .*valida|violates .*validation/i.test(msg))
        return `a lista suspensa da planilha${val ? ` (célula ${val[1]})` : ''} não aceita esse valor${val ? `; hoje ela só aceita ${val[2]}` : ''}. ` +
            'Acrescente a opção na lista (Dados → Validação de dados) ou atualize o Codigo.gs, que agora faz isso sozinho';
    if (/acao desconhecida|ação desconhecida/i.test(msg))
        return 'o Apps Script da planilha está na versão antiga e ainda não sabe adicionar vendas. Cole o Codigo.gs novo e publique uma nova versão (passo a passo no LEIA-ME do apps-script)';
    return msg;
}

function enviarFila(manual = false) {
    if (!modoPlanilha || enviandoFila) return;
    const itens = filaEnvio.filter(i => i.envio);
    if (!itens.length) { renderFila(); return; }
    enviandoFila = true;
    ultimaTentativaFila = Date.now();
    enviarParaPlanilha({ acao: 'adicionar', linhas: itens.map(i => i.envio) }, {
        aoOk: () => {
            // Enviada: some da fila quando a próxima leitura trouxer a linha
            itens.forEach(i => { i.enviadaEm = Date.now(); i.erro = ''; delete i.envio; });
            salvarFila();
            if (manual) toast(itens.length === 1 ? 'Venda gravada na planilha.' : `${itens.length} vendas gravadas na planilha.`);
        },
        aoErro: e => {
            const primeiraVez = itens.some(i => !i.erro);
            itens.forEach(i => { i.erro = e.message; });
            salvarFila();
            if (manual || primeiraVez) toast(`A venda não foi para a planilha: ${motivoFalha(e.message)}. Ela ficou guardada neste navegador.`, true);
        }
    }).finally(() => { enviandoFila = false; renderFila(); });
}

// Depois de ler a planilha: tira da fila o que já chegou e devolve à tela o que falta
function aplicarFila() {
    if (!filaEnvio.length) return;
    const naPlanilha = new Set(dados.map(r => r.id));
    const hoje = inicioDoDia(new Date());
    filaEnvio = filaEnvio.filter(i => {
        if (naPlanilha.has(i.id)) return false;
        // Gravada há mais de 2 minutos e não apareceu: tenta de novo
        if (!i.envio && i.enviadaEm && Date.now() - i.enviadaEm > 120000) {
            i.envio = { id: i.id, colData: mapaPlanilha.data, data: i.linha.data, campos: i.campos || {} };
            i.erro = 'a venda não apareceu na planilha depois de gravada';
        }
        return true;
    });
    salvarFila();
    filaEnvio.forEach(i => {
        const data = paraData(i.linha.data);
        dados.push({ ...i.linha, data, dias: Math.max(0, Math.round((hoje - data) / 864e5)), naoEnviada: !!i.envio || !!i.erro });
        if (i.extra.status !== 'pendente' || i.extra.obs) registrar(i.id, { status: i.extra.status, obs: i.extra.obs });
        const chave = chavePeca(i.linha);
        if (chave && !temSpecs(pecas[chave] || {})) gravarSpecs(chave, i.extra.specs || {});
        if (i.linha.codCliente && i.extra.tels && i.extra.tels.length && !numeros[i.linha.codCliente]) numeros[i.linha.codCliente] = i.extra.tels;
    });
}

function descartarDaFila(id) {
    const i = filaEnvio.find(x => x.id === id);
    if (!i || !confirm(`Descartar a venda de ${i.linha.cliente} (${i.linha.peca}) que não chegou na planilha? Ela será apagada deste navegador.`)) return;
    filaEnvio = filaEnvio.filter(x => x.id !== id);
    salvarFila();
    dados = dados.filter(r => r.id !== id);
    montarDashboard();
}

function renderFila() {
    const el = document.getElementById('filaAviso');
    if (!el) return;
    const comErro = filaEnvio.filter(i => i.erro);
    if (!modoPlanilha || !comErro.length) { el.classList.add('hidden'); el.innerHTML = ''; return; }
    const n = comErro.length;
    el.classList.remove('hidden');
    el.innerHTML = `<div><b>${n} ${n === 1 ? 'venda lançada não chegou' : 'vendas lançadas não chegaram'} na planilha.</b>
        ${n === 1 ? 'Ela está guardada neste navegador e marcada' : 'Elas estão guardadas neste navegador e marcadas'} como “não enviada” na tabela. O site tenta de novo a cada 30 segundos.
        <span class="filaMotivo">Motivo: ${esc(motivoFalha(comErro[0].erro))}.</span></div>
        <button class="btn ghost" onclick="reenviarFila()"${enviandoFila ? ' disabled' : ''}>${enviandoFila ? 'Enviando…' : 'Tentar de novo'}</button>`;
}

function reenviarFila() {
    filaEnvio.forEach(i => {
        if (!i.envio) i.envio = { id: i.id, colData: mapaPlanilha.data, data: i.linha.data, campos: i.campos || {} };
    });
    enviarFila(true);
}


/* ---------- Tela ---------- */
function horaCurta(d) { return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }

function renderStatusPlanilha() {
    const btn = document.getElementById('btnPlanilha');
    btn.classList.toggle('on', modoPlanilha);
    btn.classList.toggle('erro', modoPlanilha && !!erroSync);
    ['btnImportar', 'btnLimpar'].forEach(id => document.getElementById(id).classList.toggle('hidden', modoPlanilha || (id === 'btnLimpar' && !dados.length)));
    document.getElementById('btnSync').classList.toggle('hidden', !modoPlanilha);
    document.getElementById('emptyImportar').classList.toggle('hidden', modoPlanilha);
    if (!modoPlanilha) return;

    let txt;
    if (escritasPendentes) txt = 'Gravando na planilha…';
    else if (sincronizando && !ultimaSync) txt = 'Carregando a planilha Google…';
    else if (erroSync) txt = `Sem conexão com a planilha (${erroSync}). Tentando de novo…`;
    else if (ultimaSync) txt = `Planilha Google${infoPlanilha ? ` "${infoPlanilha.planilha}" › ${infoPlanilha.aba}` : ''} · atualizada às ${horaCurta(ultimaSync)}`;
    else txt = 'Planilha Google';
    const el = document.getElementById('metaImport');
    el.textContent = txt;
    el.classList.toggle('metaErro', !!erroSync && !escritasPendentes);
    document.getElementById('emptyMsg').textContent = ultimaSync || erroSync ? '' : 'Carregando a planilha Google…';
}

function abrirPlanilhaDialog() {
    const c = conexao || carregarConexao() || { url: '', chave: '' };
    document.getElementById('plUrl').value = c.url || '';
    document.getElementById('plChave').value = c.chave || '';
    document.getElementById('plErro').textContent = '';
    document.getElementById('plConectada').classList.toggle('hidden', !modoPlanilha);
    document.getElementById('plLink').value = modoPlanilha ? linkParaEquipe() : '';
    document.getElementById('plConectar').textContent = modoPlanilha ? 'Salvar e reconectar' : 'Conectar';
    document.getElementById('planilhaDialog').showModal();
    document.getElementById(c.url ? 'plConectar' : 'plUrl').focus();
}

async function conectarPlanilha() {
    const url = document.getElementById('plUrl').value.trim();
    const chave = document.getElementById('plChave').value.trim();
    const erro = document.getElementById('plErro');
    const btn = document.getElementById('plConectar');
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) {
        erro.textContent = 'Cole o link do App da Web do Apps Script (começa com https://script.google.com/ e termina em /exec).';
        return;
    }
    erro.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Conectando…';
    try {
        const nova = { url, chave };
        const r = await chamarPlanilha('GET', null, nova);
        conexao = nova;
        guardarConexao(nova);
        modoPlanilha = true;
        selecionados.clear();
        erroSync = '';
        ultimaSync = new Date();
        if (aplicarDadosDaPlanilha(r)) ultimoHash = JSON.stringify([r.cabecalhos, r.linhas]);
        iniciarSync();
        document.getElementById('planilhaDialog').close();
        toast(`Conectado à planilha "${r.planilha}" (${fmtNum(dados.length)} vendas).`);
    } catch (e) {
        erro.textContent = 'Não foi possível conectar: ' + e.message + '.';
    } finally {
        btn.disabled = false;
        btn.textContent = modoPlanilha ? 'Salvar e reconectar' : 'Conectar';
        renderStatusPlanilha();
    }
}

function desconectarPlanilha() {
    if (!confirm('Desligar este navegador da planilha Google? A planilha não é alterada; o site volta a usar arquivos importados.')) return;
    try { localStorage.removeItem(PLANILHA_KEY); } catch (e) {}
    location.reload();
}

async function copiarLinkEquipe() {
    const el = document.getElementById('plLink');
    try { await navigator.clipboard.writeText(el.value); toast('Link copiado. Quem abrir esse link já entra conectado à planilha.'); }
    catch (e) { el.select(); toast('Selecionei o link: copie com Ctrl+C.'); }
}

// Chamado na inicialização (app.js). Devolve true se o site está ligado a uma planilha.
function iniciarPlanilha() {
    lerConexaoDoLink();
    if (!carregarConexao()) { renderStatusPlanilha(); return false; }
    modoPlanilha = true;
    carregarFila();
    renderStatusPlanilha();
    sincronizar();
    iniciarSync();
    return true;
}
