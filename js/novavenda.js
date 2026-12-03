/* =========================================================
   NOVA VENDA
   Janela para lançar uma venda direto pelo site. Cliente e peça têm um
   menu com os já cadastrados (puxa código, nome, telefone e medidas);
   o que não existe é adicionado ali mesmo. Grava no navegador ou, com a
   planilha Google ligada, acrescenta a linha na planilha (planilha.js).
   ========================================================= */

/* ---------- Cadastros montados a partir das vendas ---------- */
function chaveCliente(cod, nome) {
    if (cod) return 'c:' + cod;
    const n = normalizar(nome || '');
    return n ? 'n:' + n : '';
}

// Um item por cliente, com o nome e os telefones mais recentes
function catalogoClientes() {
    const m = new Map();
    [...dados].sort((a, b) => a.data - b.data).forEach(r => {
        const k = chaveCliente(r.codCliente, r.cliente);
        if (!k) return;
        const c = m.get(k) || { cod: r.codCliente, nome: r.cliente, vendas: 0 };
        c.nome = r.cliente;
        c.vendas++;
        m.set(k, c);
    });
    m.forEach(c => { c.tels = c.cod ? (numeros[c.cod] || []) : []; });
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

// Um item por peça, com a marca da venda mais recente e as medidas cadastradas
function catalogoPecas() {
    const m = new Map();
    [...dados].sort((a, b) => a.data - b.data).forEach(r => {
        const k = chavePeca(r);
        if (!k) return;
        const p = m.get(k) || { chave: k, cod: r.codPeca, vendas: 0 };
        p.nome = r.peca;
        p.marca = r.marca;
        p.vendas++;
        m.set(k, p);
    });
    m.forEach(p => { p.specs = pecas[p.chave] || {}; });
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

const valoresUnicos = campo => [...new Set(dados.map(r => r[campo]).filter(v => v && !v.startsWith('(sem')))]
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

/* ---------- Menu suspenso com busca (cliente e peça) ---------- */
// opc: { input, itens(), busca(item), linha(item), rotuloNovo(texto), escolher(item), adicionar(texto) }
function criarCombo(opc) {
    const { input } = opc;
    const caixa = document.createElement('div');
    caixa.className = 'cbBox';
    input.parentNode.insertBefore(caixa, input);
    caixa.appendChild(input);
    const lista = document.createElement('ul');
    lista.className = 'cbList hidden';
    lista.setAttribute('role', 'listbox');
    lista.id = input.id + 'Lista';
    caixa.appendChild(lista);
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', lista.id);
    input.setAttribute('aria-expanded', 'false');
    input.autocomplete = 'off';

    let visiveis = [];
    let ativo = -1;
    const LIMITE = 40;

    function abrir() {
        const q = normalizar(input.value).trim();
        const todos = opc.itens();
        const achados = q ? todos.filter(it => opc.busca(it).includes(q)) : todos;
        visiveis = achados.slice(0, LIMITE);
        const resto = achados.length - visiveis.length;
        ativo = -1;
        lista.innerHTML =
            visiveis.map((it, i) => `<li role="option" class="cbItem" data-i="${i}">${opc.linha(it)}</li>`).join('') +
            (resto > 0 ? `<li class="cbMais">e mais ${fmtNum(resto)}… continue digitando para encontrar</li>` : '') +
            (!achados.length && q ? `<li class="cbVazio">Nenhum cadastro encontrado</li>` : '') +
            `<li role="option" class="cbItem cbNovo" data-i="novo">+ ${esc(opc.rotuloNovo(input.value.trim()))}</li>`;
        lista.classList.remove('hidden');
        input.setAttribute('aria-expanded', 'true');
    }

    function fechar() {
        lista.classList.add('hidden');
        input.setAttribute('aria-expanded', 'false');
        ativo = -1;
    }

    function marcar(i) {
        const itens = [...lista.querySelectorAll('.cbItem')];
        if (!itens.length) return;
        ativo = (i + itens.length) % itens.length;
        itens.forEach((el, j) => el.classList.toggle('on', j === ativo));
        itens[ativo].scrollIntoView({ block: 'nearest' });
    }

    function confirmar(el) {
        const i = el.dataset.i;
        fechar();
        if (i === 'novo') opc.adicionar(input.value.trim());
        else opc.escolher(visiveis[+i]);
    }

    input.addEventListener('focus', abrir);
    input.addEventListener('input', abrir);
    input.addEventListener('blur', () => setTimeout(fechar, 150));
    input.addEventListener('keydown', e => {
        const aberto = !lista.classList.contains('hidden');
        if (e.key === 'ArrowDown') { e.preventDefault(); aberto ? marcar(ativo + 1) : abrir(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (aberto) marcar(ativo - 1); }
        else if (e.key === 'Enter' && aberto && ativo >= 0) { e.preventDefault(); confirmar(lista.querySelectorAll('.cbItem')[ativo]); }
        else if (e.key === 'Escape' && aberto) { e.preventDefault(); e.stopPropagation(); fechar(); }
    });
    // mousedown (e não click) para escolher antes do blur fechar o menu
    lista.addEventListener('mousedown', e => {
        const el = e.target.closest('.cbItem');
        if (!el) return;
        e.preventDefault();
        confirmar(el);
    });

    return { abrir, fechar, aberto: () => !lista.classList.contains('hidden') };
}

/* ---------- Janela ---------- */
const nv = id => document.getElementById(id);
let comboCliente, comboPeca;

function montarNovaVenda() {
    nv('nvSpecs').insertAdjacentHTML('beforeend', CAMPOS_PECA.map(c => `
        <div class="f"><label for="nvSpec_${c.campo}">${esc(c.titulo)}${c.unidade ? ` <em>(${esc(c.unidade)})</em>` : ''}</label>
            <input type="text" id="nvSpec_${c.campo}" data-campo="${c.campo}" autocomplete="off" placeholder="${esc(c.exemplo || '')}"></div>`).join(''));
    nv('nvSituacao').innerHTML = STATUS_ORDEM.filter(k => k !== 'excluida')
        .map(k => `<option value="${k}">${STATUS[k].label}</option>`).join('');

    mascaraData(nv('nvData'));
    adicionarCalendario(nv('nvData'));

    comboCliente = criarCombo({
        input: nv('nvCliente'),
        itens: catalogoClientes,
        busca: c => normalizar(`${c.nome} ${c.cod} ${c.tels.join(' ')}`),
        linha: c => `<b>${esc(c.nome)}</b><span>${[c.cod && `Cód. ${esc(c.cod)}`, c.tels.length && esc(c.tels.map(formatarTelefone).join(' / '))].filter(Boolean).join(' · ') || 'Sem código'}</span>`,
        rotuloNovo: t => t ? `Adicionar cliente “${t}”` : 'Adicionar novo cliente',
        escolher: c => {
            nv('nvCliente').value = c.nome;
            nv('nvCodCliente').value = c.cod || '';
            nv('nvTelefone').value = c.tels.map(formatarTelefone).join(' / ');
            situacaoCadastros();
            nv('nvVenda').value ? nv('nvPeca').focus() : nv('nvVenda').focus();
        },
        adicionar: t => {
            if (estaCadastrado('cliente')) { nv('nvCodCliente').value = ''; nv('nvTelefone').value = ''; }
            nv('nvCliente').value = t;
            situacaoCadastros();
            nv(t ? 'nvCodCliente' : 'nvCliente').focus();
        }
    });

    comboPeca = criarCombo({
        input: nv('nvPeca'),
        itens: catalogoPecas,
        busca: p => normalizar(`${p.nome} ${p.cod} ${p.marca}`),
        linha: p => `<b>${esc(p.nome)}</b><span>${[p.cod && `Cód. ${esc(p.cod)}`, p.marca && esc(p.marca), resumoDeSpecs(p.specs)].filter(Boolean).join(' · ')}</span>`,
        rotuloNovo: t => t ? `Adicionar peça “${t}”` : 'Adicionar nova peça',
        escolher: p => {
            nv('nvPeca').value = p.nome;
            nv('nvCodPeca').value = p.cod || '';
            nv('nvMarca').value = p.marca && !p.marca.startsWith('(sem') ? p.marca : '';
            CAMPOS_PECA.forEach(c => { nv('nvSpec_' + c.campo).value = p.specs[c.campo] || ''; });
            situacaoCadastros();
            nv('nvVendedor').value ? nv('nvSituacao').focus() : nv('nvVendedor').focus();
        },
        adicionar: t => {
            if (estaCadastrado('peca')) {
                ['nvCodPeca', 'nvMarca'].forEach(id => { nv(id).value = ''; });
                CAMPOS_PECA.forEach(c => { nv('nvSpec_' + c.campo).value = ''; });
            }
            nv('nvPeca').value = t;
            situacaoCadastros();
            nv(t ? 'nvCodPeca' : 'nvPeca').focus();
        }
    });

    // Enquanto digita a busca, só mostra "Cadastrado"; o "Novo" aparece ao sair do campo
    ['nvCliente', 'nvCodCliente', 'nvPeca', 'nvCodPeca'].forEach(id => {
        nv(id).addEventListener('input', () => situacaoCadastros(true));
        nv(id).addEventListener('blur', () => setTimeout(() => situacaoCadastros(), 160));
    });
    nv('nvTelefone').addEventListener('blur', () => {
        const tels = telefonesDaCelula(nv('nvTelefone').value);
        if (tels.length) nv('nvTelefone').value = tels.map(formatarTelefone).join(' / ');
    });

    // Esc com um menu aberto fecha só o menu, não a janela
    nv('nvDialog').addEventListener('cancel', e => {
        if (comboCliente.aberto() || comboPeca.aberto()) { e.preventDefault(); comboCliente.fechar(); comboPeca.fechar(); }
    });
    nv('nvCancelar').addEventListener('click', () => nv('nvDialog').close());
    nv('nvSalvar').addEventListener('click', () => salvarNovaVenda(false));
    nv('nvSalvarOutra').addEventListener('click', () => salvarNovaVenda(true));
    nv('nvDialog').addEventListener('keydown', e => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); salvarNovaVenda(false); }
    });
}

function resumoDeSpecs(s) {
    return CAMPOS_PECA.filter(c => s[c.campo])
        .map(c => esc((c.prefixo ? c.prefixo + ' ' : '') + comUnidade(s[c.campo], c.unidade))).join(' · ');
}

// Mostra "Cadastrado" ou "Novo" ao lado de Cliente e Peça, conforme o código/nome digitado
function estaCadastrado(tipo) {
    if (tipo === 'cliente') {
        const k = chaveCliente(nv('nvCodCliente').value.trim(), nv('nvCliente').value);
        return !!k && dados.some(r => chaveCliente(r.codCliente, r.cliente) === k);
    }
    const k = chavePeca({ codPeca: nv('nvCodPeca').value.trim(), peca: nv('nvPeca').value });
    return !!k && dados.some(r => chavePeca(r) === k);
}

function situacaoCadastros(digitando = false) {
    [['cliente', 'nvClienteTag', 'nvCliente', 'Cliente cadastrado', 'Novo cliente'],
     ['peca', 'nvPecaTag', 'nvPeca', 'Peça cadastrada', 'Nova peça']].forEach(([tipo, tag, campo, sim, nao]) => {
        const el = nv(tag);
        if (!nv(campo).value.trim()) { el.textContent = ''; el.className = 'nvTag'; return; }
        const ok = estaCadastrado(tipo);
        if (!ok && digitando) { el.textContent = ''; el.className = 'nvTag'; return; }
        el.textContent = ok ? sim : nao;
        el.className = 'nvTag ' + (ok ? 'ok' : 'novo');
    });
}

function preencherSugestoes() {
    nv('nvVendedores').innerHTML = valoresUnicos('vendedor').map(v => `<option value="${esc(v)}">`).join('');
    nv('nvMarcas').innerHTML = valoresUnicos('marca').map(v => `<option value="${esc(v)}">`).join('');
}

// manter: campos que continuam preenchidos no "Salvar e adicionar outro item"
function abrirNovaVenda(manter = null) {
    if (modoPlanilha && !mapaPlanilha.cliente) {
        toast('Aguarde a planilha Google carregar para lançar vendas. Se ela estiver vazia, preencha o cabeçalho e uma primeira linha.', true);
        return;
    }
    const campos = ['nvVenda', 'nvCliente', 'nvCodCliente', 'nvTelefone', 'nvPeca', 'nvCodPeca', 'nvMarca', 'nvVendedor', 'nvObs'];
    campos.forEach(id => { nv(id).value = ''; });
    CAMPOS_PECA.forEach(c => { nv('nvSpec_' + c.campo).value = ''; });
    nv('nvData').value = dataBR(new Date());
    nv('nvSituacao').value = 'pendente';
    if (manter) Object.entries(manter).forEach(([id, v]) => { nv(id).value = v; });
    nv('nvErro').textContent = '';
    nv('nvInfo').textContent = modoPlanilha
        ? 'A venda é gravada como uma nova linha na planilha Google.'
        : 'A venda fica guardada neste navegador e continua aqui quando você importar a planilha de novo.';
    preencherSugestoes();
    situacaoCadastros();
    if (!nv('nvDialog').open) nv('nvDialog').showModal();
    nv(manter ? 'nvPeca' : 'nvData').focus();
}

/* ---------- Salvar ---------- */
function lerFormulario() {
    const v = id => nv(id).value.trim();
    const specs = {};
    CAMPOS_PECA.forEach(c => { specs[c.campo] = v('nvSpec_' + c.campo); });
    return {
        dataTxt: v('nvData'), venda: v('nvVenda').replace(/\s+/g, ''),
        cliente: v('nvCliente'), codCliente: v('nvCodCliente'), telefone: v('nvTelefone'),
        peca: v('nvPeca'), codPeca: v('nvCodPeca'), marca: v('nvMarca'),
        vendedor: v('nvVendedor'), status: nv('nvSituacao').value, obs: v('nvObs'), specs
    };
}

function validar(f) {
    const data = f.dataTxt.length === 10 ? paraData(f.dataTxt) : null;
    if (!data) return { erro: 'Confira a data da venda (dd/mm/aaaa).', campo: 'nvData' };
    if (!f.cliente) return { erro: 'Escolha ou adicione o cliente.', campo: 'nvCliente' };
    if (!f.peca) return { erro: 'Escolha ou adicione a peça.', campo: 'nvPeca' };
    if (!f.vendedor) return { erro: 'Informe o vendedor.', campo: 'nvVendedor' };
    const tels = telefonesDaCelula(f.telefone);
    if (f.telefone && !tels.length) return { erro: 'Telefone inválido. Use DDD + número, ex.: (48) 99999-8888.', campo: 'nvTelefone' };
    if (tels.length && !f.codCliente) return { erro: 'Para guardar o telefone, informe o código do cliente.', campo: 'nvCodCliente' };
    return { data, tels };
}

function salvarNovaVenda(outra) {
    const f = lerFormulario();
    const ok = validar(f);
    if (ok.erro) { nv('nvErro').textContent = ok.erro; nv(ok.campo).focus(); return; }
    const hoje = inicioDoDia(new Date());

    const r = {
        codCliente: f.codCliente, cliente: f.cliente, venda: f.venda,
        codPeca: f.codPeca, peca: f.peca, marca: f.marca || '(sem marca)', vendedor: f.vendedor,
        data: ok.data, dias: Math.max(0, Math.round((hoje - ok.data) / 864e5)), manual: true
    };

    // Mesmo nº de venda, cliente, peça e data já lançados: confirma antes de duplicar
    const base = [r.venda, r.codCliente || r.cliente, r.codPeca || r.peca, isoDia(r.data)].join('|');
    const iguais = dados.filter(x => x.id === base || x.id.startsWith(base + '#')
        || [x.venda, x.codCliente || x.cliente, x.codPeca || x.peca, isoDia(x.data)].join('|') === base).length;
    if (iguais && !confirm('Já existe uma venda com o mesmo nº, cliente, peça e data. Adicionar mais uma mesmo assim?')) return;
    r.id = modoPlanilha ? idPlanilhaNovo() : (iguais ? `${base}#${iguais + 1}` : base);

    // Peça: medidas valem para todas as vendas dela
    const chave = chavePeca(r);
    const pecaExistia = dados.some(x => chavePeca(x) === chave);
    const specsAntes = { ...(pecas[chave] || {}) };
    const specsMudaram = CAMPOS_PECA.some(c => (specsAntes[c.campo] || '') !== f.specs[c.campo]);
    if (specsMudaram) gravarSpecs(chave, f.specs);

    // Telefones do cliente (substituem os anteriores daquele código)
    if (r.codCliente && ok.tels.length) numeros[r.codCliente] = ok.tels;

    if (f.status !== 'pendente' || f.obs) registrar(r.id, { status: f.status, obs: f.obs, devolvidaEm: f.status === 'concluida' ? isoDia(new Date()) : undefined });
    dados.push(r);

    if (modoPlanilha) {
        planilhaAdicionar(r, { status: f.status, obs: f.obs, specs: f.specs, tels: ok.tels });
        if (specsMudaram && pecaExistia && r.codPeca) planilhaPeca(chave, f.specs);
    } else {
        salvar(); salvarAcomp(); salvarPecas(); salvarNumeros();
        if (!meta) meta = { arquivo: 'vendas lançadas no site', importadoEm: new Date().toISOString() };
    }

    montarDashboard();
    const visivel = filtrados.some(x => x.id === r.id);
    toast(`Venda adicionada: ${r.cliente}, ${r.peca}.${visivel ? '' : ' Ela não aparece com os filtros atuais.'}`);

    if (outra) {
        // Próximo item da mesma venda: mantém data, nº, cliente e vendedor
        abrirNovaVenda({
            nvData: f.dataTxt, nvVenda: f.venda, nvCliente: f.cliente, nvCodCliente: f.codCliente,
            nvTelefone: nv('nvTelefone').value, nvVendedor: f.vendedor
        });
    } else {
        nv('nvDialog').close();
    }
}

// Mesmo formato dos IDs criados pelo Apps Script (8 caracteres)
function idPlanilhaNovo() {
    const usados = new Set(dados.map(x => x.id));
    let id;
    do { id = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(16).slice(2) + '00000000').slice(0, 8); }
    while (usados.has(id));
    return id;
}
