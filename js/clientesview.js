/* =========================================================
   ABA CLIENTES
   Cards com os indicadores de cada cliente (êxito nas devoluções, média de
   dias até devolver, carcaças em aberto, previsão) e a janela para ver e
   editar nome, código e telefones. Critérios do selo ficam no config.js.
   ========================================================= */

let visao = 'vendas';           // 'vendas' | 'clientes'
const filtrosCli = { busca: '', vendedor: '', selo: '', ordem: 'prioridade' };
let cliLimite = 48;
let cadastroCli = {};           // só no modo arquivo: { chaveOriginal: { nome, cod } }

const SELOS = {
    risco:   { label: 'Risco',          ordem: 0 },
    atencao: { label: 'Atenção',        ordem: 1 },
    bom:     { label: 'Bom devolvedor', ordem: 2 },
    novo:    { label: 'Sem histórico',  ordem: 3 }
};

const chaveDoCliente = r => chaveCliente(r.codCliente, r.cliente);
const DIA = 864e5;

/* ---------- Troca entre Vendas e Clientes ---------- */
function mostrarVisao(v) {
    visao = v === 'clientes' ? 'clientes' : 'vendas';
    document.getElementById('viewVendas').classList.toggle('hidden', visao !== 'vendas');
    document.getElementById('viewClientes').classList.toggle('hidden', visao !== 'clientes');
    document.querySelectorAll('.viewBtn').forEach(b => {
        const on = b.dataset.visao === visao;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on);
    });
    try { localStorage.setItem(STORAGE_KEY + '_visao', visao); } catch (e) { /* sem armazenamento: tudo bem */ }
    if (visao === 'clientes') renderClientes();
}

function visaoSalva() {
    try { return localStorage.getItem(STORAGE_KEY + '_visao') || 'vendas'; } catch (e) { return 'vendas'; }
}

function renderContagemVisoes() {
    const vivas = dados.filter(r => statusDe(r) !== 'excluida');
    document.getElementById('vwVendas').textContent = fmtNum(vivas.length);
    document.getElementById('vwClientes').textContent = fmtNum(new Set(vivas.map(chaveDoCliente).filter(Boolean)).size);
}

/* ---------- Indicadores ---------- */
function diasAteDevolver(r) {
    const d = devolucaoDe(r);
    return d ? Math.max(0, Math.round((d - r.data) / DIA)) : null;
}

// Agrupa as vendas (sem as excluídas) por cliente
function resumirClientes(linhas) {
    const m = new Map();
    [...linhas].sort((a, b) => a.data - b.data).forEach(r => {
        const st = statusDe(r);
        if (st === 'excluida') return;
        const k = chaveDoCliente(r);
        if (!k) return;
        let c = m.get(k);
        if (!c) {
            c = { chave: k, itens: 0, vendas: new Set(), concluida: 0, inconclusiva: 0, pendente: 0, andamento: 0,
                  abertas90: 0, prazos: [], abertas: [], vendedores: new Map(), pecas: new Map(), semData: 0 };
            m.set(k, c);
        }
        c.nome = r.cliente;          // mais recente vence
        c.cod = r.codCliente;
        c.primeira = c.primeira || r.data;
        c.ultima = r.data;
        c.itens++;
        c.vendas.add(r.venda || r.id);
        c[st]++;
        c.vendedores.set(r.vendedor, (c.vendedores.get(r.vendedor) || 0) + 1);
        c.pecas.set(r.peca, (c.pecas.get(r.peca) || 0) + 1);
        if (STATUS_ABERTOS.includes(st)) {
            c.abertas.push(r);
            if (r.dias > 90) c.abertas90++;
        }
        if (st === 'concluida') {
            const d = diasAteDevolver(r);
            if (d == null) c.semData++; else c.prazos.push(d);
        }
    });
    return [...m.values()];
}

function media(v) { return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; }

function completarIndicadores(c, mediaGeral) {
    c.tels = c.cod ? (numeros[c.cod] || []) : [];
    c.decididas = c.concluida + c.inconclusiva;
    c.exito = c.decididas ? c.concluida / c.decididas : null;
    c.mediaDias = media(c.prazos);
    c.prazoRef = c.mediaDias ?? mediaGeral;
    c.nAbertas = c.abertas.length;
    c.maisAntiga = c.abertas.reduce((mx, r) => Math.max(mx, r.dias), 0);
    c.vendedor = [...c.vendedores.entries()].sort((a, b) => b[1] - a[1])[0][0];

    // Previsão: data da venda + prazo habitual do cliente (ou o geral, se ele ainda não tem histórico)
    const hoje = inicioDoDia(new Date());
    c.atrasadas = 0;
    c.proxima = null;
    if (c.prazoRef != null) {
        c.abertas.forEach(r => {
            r._prevista = new Date(r.data.getTime() + Math.round(c.prazoRef) * DIA);
            if (r._prevista < hoje) c.atrasadas++;
            else if (!c.proxima || r._prevista < c.proxima) c.proxima = r._prevista;
        });
    }

    const L = SELO_CLIENTE;
    const comHistorico = c.decididas >= L.minDecididas;
    if ((comHistorico && c.exito < L.exitoRisco) || c.abertas90 >= L.abertas90Risco) c.selo = 'risco';
    else if (c.abertas90 >= 1 || (comHistorico && c.exito < L.exitoBom)) c.selo = 'atencao';
    else if (!c.decididas) c.selo = 'novo';
    else c.selo = 'bom';
    return c;
}

function calcularClientes(vendedor = '') {
    const base = vendedor ? dados.filter(r => r.vendedor === vendedor) : dados;
    const lista = resumirClientes(base);
    const prazos = lista.flatMap(c => c.prazos);
    const geral = {
        mediaDias: media(prazos),
        nPrazos: prazos.length,
        semData: lista.reduce((s, c) => s + c.semData, 0),
        concluidas: lista.reduce((s, c) => s + c.concluida, 0),
        decididas: lista.reduce((s, c) => s + c.concluida + c.inconclusiva, 0)
    };
    geral.exito = geral.decididas ? geral.concluidas / geral.decididas : null;
    lista.forEach(c => completarIndicadores(c, geral.mediaDias));
    return { lista, geral };
}

/* ---------- Formatação ---------- */
const pct = v => v == null ? '–' : Math.round(v * 100) + '%';
const diasTxt = v => v == null ? '–' : fmtNum(Math.round(v));
const plural = (n, um, varios) => `${fmtNum(n)} ${n === 1 ? um : varios}`;
const dataCurta = d => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const mesAno = d => d.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '').replace(' de ', '/');

function linksTelefones(tels) {
    return tels.map(d => {
        const wa = linkWhatsApp(d);
        const t = esc(formatarTelefone(d));
        return wa ? `<a href="${wa}" target="_blank" rel="noopener" title="Abrir conversa no WhatsApp">${t}</a>` : `<span>${t}</span>`;
    }).join('');
}

function barraSituacoes(c) {
    const partes = [['concluida', c.concluida], ['andamento', c.andamento], ['pendente', c.pendente], ['inconclusiva', c.inconclusiva]]
        .filter(p => p[1]);
    return `<div class="cliBarra" role="img" aria-label="${esc(partes.map(([k, n]) => `${n} ${STATUS[k].label.toLowerCase()}`).join(', '))}">${
        partes.map(([k, n]) => `<i class="b-${k}" style="flex:${n}" title="${STATUS[k].label}: ${n}"></i>`).join('')}</div>`;
}

function legendaSituacoes(c) {
    return [
        c.concluida && plural(c.concluida, 'concluída', 'concluídas'),
        c.andamento && `${fmtNum(c.andamento)} em andamento`,
        c.pendente && plural(c.pendente, 'pendente', 'pendentes'),
        c.inconclusiva && plural(c.inconclusiva, 'inconclusiva', 'inconclusivas')
    ].filter(Boolean).join(' · ');
}

/* ---------- Tela ---------- */
function renderClientes() {
    if (visao !== 'clientes') return;
    const { lista, geral } = calcularClientes(filtrosCli.vendedor);

    // Resumo
    document.getElementById('kcTotal').textContent = fmtNum(lista.length);
    document.getElementById('kcTotalSub').textContent = plural(lista.filter(c => c.nAbertas).length, 'com carcaça em aberto', 'com carcaças em aberto');
    document.getElementById('kcExito').textContent = pct(geral.exito);
    document.getElementById('kcExitoSub').textContent = geral.decididas
        ? `${fmtNum(geral.concluidas)} devolvidas de ${plural(geral.decididas, 'encerrada', 'encerradas')}` : 'Nenhuma venda encerrada ainda';
    document.getElementById('kcMedia').textContent = diasTxt(geral.mediaDias);
    document.getElementById('kcMediaSub').textContent = geral.nPrazos
        ? `dias, com base em ${plural(geral.nPrazos, 'devolução', 'devoluções')}` : 'dias · sem devoluções com data ainda';
    const nRisco = lista.filter(c => c.selo === 'risco').length;
    document.getElementById('kcRisco').textContent = fmtNum(nRisco);
    document.getElementById('kcRiscoSub').textContent = plural(lista.filter(c => c.selo === 'atencao').length, 'em atenção', 'em atenção');

    // Aviso sobre a data de devolução
    const aviso = document.getElementById('cliAviso');
    let txtAviso = '';
    if (modoPlanilha && !mapaPlanilha.devolucao)
        txtAviso = 'Para medir os dias até a devolução com a planilha Google, crie uma coluna chamada <b>Data devolução</b> na aba de vendas. O site preenche essa coluna sempre que uma venda for marcada como Concluída.';
    else if (geral.semData && !geral.nPrazos)
        txtAviso = `A média de dias até devolver começa a aparecer conforme as vendas forem marcadas como <b>Concluída</b>: o site guarda o dia em que isso acontece. As ${fmtNum(geral.semData)} já concluídas antes disso ficam sem data${modoPlanilha ? ' (dá para preencher na coluna Data devolução da planilha)' : ''}.`;
    aviso.innerHTML = txtAviso;
    aviso.classList.toggle('hidden', !txtAviso);

    // Vendedores
    const sel = document.getElementById('cfVend');
    const vends = [...new Set(dados.map(r => r.vendedor))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    sel.innerHTML = '<option value="">Todos</option>' + vends.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
    sel.value = vends.includes(filtrosCli.vendedor) ? filtrosCli.vendedor : '';

    // Filtro por selo (com contagem)
    const q = normalizar(filtrosCli.busca).trim();
    const qDig = filtrosCli.busca.replace(/\D/g, '');
    const buscados = lista.filter(c => !q
        || normalizar(`${c.nome} ${c.cod}`).includes(q)
        || (qDig.length >= 4 && c.tels.some(t => t.includes(qDig))));
    const cont = { '': buscados.length };
    Object.keys(SELOS).forEach(k => { cont[k] = buscados.filter(c => c.selo === k).length; });
    cont.aberto = buscados.filter(c => c.nAbertas).length;
    document.getElementById('cliSelos').innerHTML = [['', 'Todos'], ['risco', 'Risco'], ['atencao', 'Atenção'], ['bom', 'Bom devolvedor'], ['novo', 'Sem histórico'], ['aberto', 'Com carcaça em aberto']]
        .map(([k, nome]) => `<button class="tab selo-tab${filtrosCli.selo === k ? ' on' : ''}${k ? ' st-' + k : ''}" aria-pressed="${filtrosCli.selo === k}" data-selo="${k}">${nome}<b>${fmtNum(cont[k])}</b></button>`).join('');

    const visiveis = buscados.filter(c => !filtrosCli.selo || (filtrosCli.selo === 'aberto' ? c.nAbertas : c.selo === filtrosCli.selo));
    ordenarClientes(visiveis);

    const grid = document.getElementById('cliGrid');
    grid.innerHTML = visiveis.length
        ? visiveis.slice(0, cliLimite).map(cardCliente).join('')
        : `<p class="cliVazio">Nenhum cliente encontrado${q ? ` para “${esc(filtrosCli.busca)}”` : ''}.</p>`;
    const resto = visiveis.length - cliLimite;
    const mais = document.getElementById('cliMais');
    mais.classList.toggle('hidden', resto <= 0);
    mais.textContent = `Mostrar mais ${fmtNum(Math.min(resto, 48))} de ${fmtNum(resto)}`;
}

function ordenarClientes(v) {
    const nome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');
    const semValor = x => x == null;
    const porNumero = (campo, dir) => (a, b) => {
        if (semValor(a[campo]) !== semValor(b[campo])) return semValor(a[campo]) ? 1 : -1; // sem dado vai pro fim
        return ((a[campo] ?? 0) - (b[campo] ?? 0)) * dir || nome(a, b);
    };
    const criterios = {
        prioridade: (a, b) => SELOS[a.selo].ordem - SELOS[b.selo].ordem || b.abertas90 - a.abertas90 || b.atrasadas - a.atrasadas || b.nAbertas - a.nAbertas || nome(a, b),
        abertas: (a, b) => b.nAbertas - a.nAbertas || b.maisAntiga - a.maisAntiga || nome(a, b),
        exitoMenor: porNumero('exito', 1),
        exitoMaior: porNumero('exito', -1),
        lento: porNumero('mediaDias', -1),
        itens: (a, b) => b.itens - a.itens || nome(a, b),
        recente: (a, b) => b.ultima - a.ultima || nome(a, b),
        nome
    };
    v.sort(criterios[filtrosCli.ordem] || criterios.prioridade);
}

function cardCliente(c) {
    const abertasSub = c.abertas90
        ? `<small class="ruim">${plural(c.abertas90, 'há mais de 90 dias', 'há mais de 90 dias')}</small>`
        : c.nAbertas ? `<small>mais antiga: ${plural(c.maisAntiga, 'dia', 'dias')}</small>` : '<small>nada pendente</small>';
    const exitoCls = c.exito == null ? '' : c.exito >= SELO_CLIENTE.exitoBom ? ' bom' : c.exito < SELO_CLIENTE.exitoRisco ? ' ruim' : ' medio';

    let previsao = '';
    if (c.nAbertas && c.prazoRef != null) {
        previsao = c.atrasadas
            ? `<span class="aviso">${plural(c.atrasadas, 'carcaça passou', 'carcaças passaram')} do prazo habitual (${diasTxt(c.prazoRef)} dias)</span>`
            : c.proxima ? `Próxima devolução prevista: <b>${dataCurta(c.proxima)}</b>` : '';
    }

    return `<article class="cliCard cs-${c.selo}" data-chave="${esc(c.chave)}">
        <header class="cliTopo">
            <div class="cliNome">
                <h3><button class="cliAbrir" data-acao="abrir" title="Ver e editar ${esc(c.nome)}">${esc(c.nome)}</button></h3>
                <span>${c.cod ? `Cód. ${esc(c.cod)}` : 'Sem código'}</span>
            </div>
            <span class="selo selo-${c.selo}">${SELOS[c.selo].label}</span>
        </header>
        <div class="cliTels">${c.tels.length ? linksTelefones(c.tels) : '<em>Sem telefone</em>'}</div>
        <div class="cliStats">
            <div><b class="${exitoCls.trim()}">${pct(c.exito)}</b><span>êxito</span><small>${c.decididas ? `${fmtNum(c.concluida)} de ${fmtNum(c.decididas)}` : 'nenhuma encerrada'}</small></div>
            <div><b>${diasTxt(c.mediaDias)}</b><span>dias p/ devolver</span><small>${c.prazos.length ? (c.prazos.length === 1 ? '1 devolução' : `média de ${fmtNum(c.prazos.length)}`) : 'sem data ainda'}</small></div>
            <div><b class="${c.abertas90 ? 'ruim' : ''}">${fmtNum(c.nAbertas)}</b><span>em aberto</span>${abertasSub}</div>
        </div>
        ${barraSituacoes(c)}
        <p class="cliLeg">${legendaSituacoes(c) || 'Sem vendas'}</p>
        <p class="cliPrev">${previsao}</p>
        <footer class="cliRodape">
            <span>Última compra ${fmtData(c.ultima)} · ${esc(c.vendedor)}</span>
            <span class="cliAcoes">
                <button class="ic" data-acao="vendas" title="Ver as vendas deste cliente na tabela">Vendas</button>
                <button class="ic" data-acao="abrir">Ver e editar</button>
            </span>
        </footer>
    </article>`;
}

/* ---------- Janela do cliente ---------- */
let cliAberto = null; // resumo do cliente aberto
const cd = id => document.getElementById(id);

function abrirCliente(chave) {
    const c = calcularClientes().lista.find(x => x.chave === chave);
    if (!c) return;
    cliAberto = c;
    cd('cdNomeTit').textContent = c.nome;
    cd('cdSelo').className = 'selo selo-' + c.selo;
    cd('cdSelo').textContent = SELOS[c.selo].label;
    cd('cdInfo').textContent = `Cliente desde ${mesAno(c.primeira)} · ${plural(c.itens, 'carcaça', 'carcaças')} em ${plural(c.vendas.size, 'venda', 'vendas')} · vendedor principal: ${c.vendedor}`;
    cd('cdNome').value = c.nome;
    cd('cdCod').value = c.cod || '';
    cd('cdTel').value = c.tels.map(formatarTelefone).join(' / ');
    cd('cdErro').textContent = '';
    cd('cdOnde').textContent = modoPlanilha
        ? 'As alterações vão para todas as vendas deste cliente na planilha Google.'
        : 'As alterações valem para todas as vendas deste cliente e continuam quando você importar a planilha de novo.';

    const rapida = c.prazos.length ? Math.min(...c.prazos) : null;
    const lenta = c.prazos.length ? Math.max(...c.prazos) : null;
    const stat = (v, l, cls = '') => `<div><b class="${cls}">${v}</b><span>${l}</span></div>`;
    cd('cdStats').innerHTML = [
        stat(pct(c.exito), 'êxito nas devoluções'),
        stat(diasTxt(c.mediaDias), 'dias até devolver (média)'),
        stat(diasTxt(rapida), 'devolução mais rápida'),
        stat(diasTxt(lenta), 'devolução mais lenta'),
        stat(fmtNum(c.concluida), 'concluídas'),
        stat(fmtNum(c.inconclusiva), 'inconclusivas', c.inconclusiva ? 'roxo' : ''),
        stat(fmtNum(c.nAbertas), 'em aberto'),
        stat(fmtNum(c.abertas90), 'abertas há +90 dias', c.abertas90 ? 'ruim' : '')
    ].join('');

    const top = (mapa, n) => [...mapa.entries()].sort((a, b) => b[1] - a[1]).slice(0, n)
        .map(([k, v]) => `<li><span>${esc(k)}</span><b>${fmtNum(v)}</b></li>`).join('');
    cd('cdPecas').innerHTML = top(c.pecas, 4);
    cd('cdVends').innerHTML = top(c.vendedores, 4);

    const abertas = [...c.abertas].sort((a, b) => b.dias - a.dias);
    const hoje = inicioDoDia(new Date());
    cd('cdAbertasTit').textContent = `Carcaças em aberto (${fmtNum(abertas.length)})`;
    cd('cdAbertas').innerHTML = abertas.length ? `<table><thead><tr><th>Data</th><th>Nº venda</th><th>Peça</th><th>Dias</th><th>Situação</th><th>Previsão</th></tr></thead><tbody>${
        abertas.map(r => {
            const atrasada = r._prevista && r._prevista < hoje;
            return `<tr><td>${fmtData(r.data)}</td><td>${esc(r.venda || '–')}</td><td>${esc(r.peca)}</td>
                <td class="${r.dias > 90 ? 'ruim' : ''}">${fmtNum(r.dias)}</td><td>${STATUS[statusDe(r)].label}</td>
                <td class="${atrasada ? 'ruim' : ''}">${r._prevista ? fmtData(r._prevista) + (atrasada ? ' (passou)' : '') : '–'}</td></tr>`;
        }).join('')}</tbody></table>` : '<p class="cliVazio">Nenhuma carcaça em aberto.</p>';

    cd('cliDialog').showModal();
}

/* ---------- Edição ---------- */
function salvarCadastroCli() {
    if (modoPlanilha) return;
    try { localStorage.setItem(CLIENTES_KEY, JSON.stringify(cadastroCli)); }
    catch (e) { toast('Não foi possível salvar os clientes no navegador.', true); }
}

function carregarCadastroCli() {
    try { cadastroCli = JSON.parse(localStorage.getItem(CLIENTES_KEY)) || {}; }
    catch (e) { cadastroCli = {}; }
}

// Modo arquivo: reaplica nomes/códigos editados depois de cada importação
function aplicarCadastroCli(linhas) {
    if (modoPlanilha) return;
    linhas.forEach(r => {
        const k = r.cliOrig || chaveDoCliente(r);
        const o = cadastroCli[k];
        if (!o) return;
        r.cliOrig = k;
        r.cliente = o.nome;
        r.codCliente = o.cod;
    });
}

function salvarCliente() {
    const c = cliAberto;
    if (!c) return;
    const nome = cd('cdNome').value.trim().replace(/\s+/g, ' ');
    const cod = paraId(cd('cdCod').value).replace(/\s+/g, '');
    const telTxt = cd('cdTel').value.trim();
    const tels = telefonesDaCelula(telTxt);
    const erro = (msg, campo) => { cd('cdErro').textContent = msg; cd(campo).focus(); };

    if (!nome) return erro('Informe o nome do cliente.', 'cdNome');
    if (telTxt && !tels.length) return erro('Telefone inválido. Use DDD + número, ex.: (48) 99999-8888.', 'cdTel');
    if (tels.length && !cod) return erro('Para guardar o telefone, informe o código do cliente.', 'cdCod');

    const telsAntes = c.tels.join('|');
    const mudouNome = nome !== c.nome, mudouCod = cod !== (c.cod || ''), mudouTel = tels.join('|') !== telsAntes;
    if (!mudouNome && !mudouCod && !mudouTel) { cd('cliDialog').close(); return; }

    // Código que já pertence a outro cliente: as vendas passam a ser de um cliente só
    const novaChave = chaveCliente(cod, nome);
    if (novaChave !== c.chave && dados.some(r => chaveDoCliente(r) === novaChave)) {
        const outro = dados.find(r => chaveDoCliente(r) === novaChave);
        if (!confirm(`${cod ? `O código ${cod}` : `O nome "${nome}"`} já é do cliente "${outro.cliente}". Juntar as vendas dos dois num cliente só?`)) return;
    }

    if (modoPlanilha && mudouCod && !mapaPlanilha.codCliente)
        return erro('A planilha não tem coluna de código do cliente, então o código não pode ser alterado por aqui.', 'cdCod');

    const linhas = dados.filter(r => chaveDoCliente(r) === c.chave);

    // Telefones: ficam no código novo
    if (c.cod && c.cod !== cod) delete numeros[c.cod];
    if (cod) { if (tels.length) numeros[cod] = tels; else delete numeros[cod]; }

    linhas.forEach(r => {
        if (!modoPlanilha) {
            r.cliOrig = r.cliOrig || chaveDoCliente(r);
            cadastroCli[r.cliOrig] = { nome, cod };
        }
        r.cliente = nome;
        r.codCliente = cod;
    });

    if (modoPlanilha) {
        enviarClienteParaPlanilha(linhas, { nome, cod, tels, mudouNome, mudouCod, mudouTel });
    } else {
        salvar(); salvarCadastroCli(); salvarNumeros();
    }

    cd('cliDialog').close();
    montarDashboard();
    toast(`Cliente atualizado em ${plural(linhas.length, 'venda', 'vendas')}.`);
}

function enviarClienteParaPlanilha(linhas, n) {
    const campos = {};
    if (n.mudouNome || n.mudouCod) campos[mapaPlanilha.cliente] = n.nome;
    if (n.mudouCod) campos[mapaPlanilha.codCliente] = n.cod;
    const telTxt = n.tels.map(formatarTelefone).join(' / ');
    if (n.mudouTel || n.mudouCod) {
        if (colTelPlanilha) campos[colTelPlanilha] = telTxt;
        else if (n.tels.length) toast('A planilha não tem coluna de telefone: o número aparece até a próxima sincronização. Crie uma coluna "Telefone" na aba de vendas para guardar.', true);
    }
    if (!Object.keys(campos).length) return;

    const naFila = new Set(filaEnvio.map(i => i.id));
    linhas.filter(r => naFila.has(r.id)).forEach(r => {
        const i = filaEnvio.find(x => x.id === r.id);
        i.linha.cliente = n.nome;
        i.linha.codCliente = n.cod;
        i.extra.tels = n.tels;
        i.campos = { ...(i.campos || {}), ...campos };
        if (i.envio) i.envio.campos = i.campos;
    });
    salvarFila();

    const ids = linhas.map(r => r.id).filter(id => !naFila.has(id));
    if (ids.length) enviarParaPlanilha({ acao: 'linhas', alteracoes: ids.map(id => ({ id, campos })) });
}

function verVendasDoCliente(chave) {
    const c = calcularClientes().lista.find(x => x.chave === chave);
    if (!c) return;
    if (cd('cliDialog').open) cd('cliDialog').close();
    resetarFiltros();
    filtros.cliente = c.nome;
    sincronizarControles();
    mostrarVisao('vendas');
    atualizar();
    document.getElementById('tblTitle').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ---------- Eventos ---------- */
function montarClientes() {
    carregarCadastroCli();
    document.querySelectorAll('.viewBtn').forEach(b => b.addEventListener('click', () => mostrarVisao(b.dataset.visao)));

    let t;
    cd('cfBusca').addEventListener('input', e => {
        clearTimeout(t);
        t = setTimeout(() => { filtrosCli.busca = e.target.value; cliLimite = 48; renderClientes(); }, 200);
    });
    cd('cfVend').addEventListener('change', e => { filtrosCli.vendedor = e.target.value; cliLimite = 48; renderClientes(); });
    cd('cfOrdem').addEventListener('change', e => { filtrosCli.ordem = e.target.value; renderClientes(); });
    cd('cliSelos').addEventListener('click', e => {
        const b = e.target.closest('[data-selo]');
        if (!b) return;
        filtrosCli.selo = filtrosCli.selo === b.dataset.selo ? '' : b.dataset.selo;
        cliLimite = 48;
        renderClientes();
    });
    cd('cliMais').addEventListener('click', () => { cliLimite += 48; renderClientes(); });

    cd('cliGrid').addEventListener('click', e => {
        if (e.target.closest('a')) return; // link do WhatsApp
        const card = e.target.closest('.cliCard');
        if (!card) return;
        const b = e.target.closest('[data-acao]');
        if (b && b.dataset.acao === 'vendas') verVendasDoCliente(card.dataset.chave);
        else abrirCliente(card.dataset.chave);
    });

    cd('cdSalvar').addEventListener('click', salvarCliente);
    cd('cdCancelar').addEventListener('click', () => cd('cliDialog').close());
    cd('cdVendas').addEventListener('click', () => cliAberto && verVendasDoCliente(cliAberto.chave));
    ['cdNome', 'cdCod', 'cdTel'].forEach(id => cd(id).addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); salvarCliente(); }
    }));
    cd('cdTel').addEventListener('blur', () => {
        const tels = telefonesDaCelula(cd('cdTel').value);
        if (tels.length) cd('cdTel').value = tels.map(formatarTelefone).join(' / ');
    });

    mostrarVisao(visaoSalva());
}
