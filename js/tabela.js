/* =========================================================
   TABELA
   Listagem de vendas, ordenação, paginação e exportação XLSX.
   ========================================================= */

const COLS_TABELA = [
    { campo: 'data',     titulo: 'Data' },
    { campo: 'venda',    titulo: 'Nº venda' },
    { campo: 'cliente',  titulo: 'Cliente' },
    { campo: 'peca',     titulo: 'Peça' },
    { campo: 'marca',    titulo: 'Marca' },
    { campo: 'vendedor', titulo: 'Vendedor' },
    { campo: 'dias',     titulo: 'Dias' },
    { campo: 'status',   titulo: 'Situação' },
    { campo: 'obs',      titulo: 'Observação' }
];

// Linha com os dados memorizados da peça (ou convite para cadastrar)
function celulaSpecs(r, id) {
    if (!chavePeca(r)) return '';
    const resumo = resumoSpecs(r);
    return `<button class="specBtn${resumo ? '' : ' vazio'}" data-acao="peca" data-id="${id}" title="${resumo ? 'Editar dados desta peça' : 'Cadastrar dados desta peça'}">${resumo ? esc(resumo) : '+ medidas'}</button>`;
}

function valorOrdem(r, campo) {
    if (campo === 'status') return STATUS_ORDEM.indexOf(statusDe(r));
    if (campo === 'obs') return obsDe(r);
    return r[campo];
}

let paginaAtual = []; // linhas visíveis na página (para "selecionar todas")

function renderTabela() {
    const idsPagina = () => paginaAtual.map(r => r.id);
    document.getElementById('thead').innerHTML =
        `<th class="chk"><input type="checkbox" id="chkTodos" aria-label="Selecionar todas desta página"></th>` +
        COLS_TABELA.map(c => {
            const on = ordem.campo === c.campo ? ` on${ordem.dir === 'desc' ? ' desc' : ''}` : '';
            return `<th><button class="${on.trim()}" onclick="ordenar('${c.campo}')">${c.titulo}</button></th>`;
        }).join('') + '<th></th>';

    const dir = ordem.dir === 'asc' ? 1 : -1;
    const ordenados = [...filtrados].sort((a, b) => {
        const x = valorOrdem(a, ordem.campo), y = valorOrdem(b, ordem.campo);
        if (x instanceof Date || typeof x === 'number') return (x - y) * dir;
        return String(x).localeCompare(String(y), 'pt-BR', { numeric: true }) * dir;
    });

    const totalPag = Math.max(1, Math.ceil(ordenados.length / PAGE_SIZE));
    pagina = Math.min(pagina, totalPag);
    paginaAtual = ordenados.slice((pagina - 1) * PAGE_SIZE, pagina * PAGE_SIZE);

    document.getElementById('tbody').innerHTML = paginaAtual.length ? paginaAtual.map(r => {
        const f = faixaDe(r.dias);
        const st = statusDe(r);
        const obs = obsDe(r);
        const id = esc(r.id);
        const sel = selecionados.has(r.id) ? ' checked' : '';
        const controleStatus = st === 'excluida'
            ? `<span class="stBadge st-excluida">Excluída</span>`
            : `<select class="stSel st-${st}" data-id="${id}" aria-label="Situação da venda">
                    ${['pendente', 'andamento', 'concluida', 'inconclusiva'].map(k => `<option value="${k}"${k === st ? ' selected' : ''}>${STATUS[k].label}</option>`).join('')}
               </select>`;
        const acao = r.naoEnviada
            ? `<button class="ic danger" data-acao="descartar" data-id="${id}" title="Descartar esta venda que não chegou na planilha">Descartar</button>`
            : st === 'excluida'
            ? `<button class="ic" data-acao="restaurar" data-id="${id}" title="Restaurar venda">Restaurar</button>`
            : `<button class="ic danger" data-acao="excluir" data-id="${id}" title="Excluir venda" aria-label="Excluir venda">✕</button>`;
        return `<tr class="row-${st}${sel ? ' sel' : ''}${r.naoEnviada ? ' naoEnviada' : ''}">
            <td class="chk"><input type="checkbox" data-id="${id}" aria-label="Selecionar venda"${sel}></td>
            <td class="num">${fmtData(r.data)}${r.naoEnviada ? '<span class="tagFila" title="Ainda não está na planilha Google">não enviada</span>' : ''}</td>
            <td class="num">${esc(r.venda)}</td>
            <td>${esc(r.cliente)}${r.codCliente ? `<span class="sub">Cód. ${esc(r.codCliente)}</span>` : ''}${celulaNumeros(r)}</td>
            <td>${esc(r.peca)}${r.codPeca ? `<span class="sub">Cód. ${esc(r.codPeca)}</span>` : ''}${celulaSpecs(r, id)}</td>
            <td>${esc(r.marca)}</td>
            <td>${esc(r.vendedor)}</td>
            <td class="num"><span class="days" style="background:${f.hex}33;color:${f.id === 'f1' ? '#ccc' : '#fff'};border:1px solid ${f.hex}">${r.dias}</span></td>
            <td>${controleStatus}</td>
            <td class="obsCell"><button class="obsBtn${obs ? '' : ' vazio'}" data-acao="obs" data-id="${id}" title="${obs ? esc(obs) : 'Adicionar observação'}">${obs ? esc(obs) : '+ Adicionar'}</button></td>
            <td class="acts">${acao}</td>
        </tr>`;
    }).join('') : `<tr><td colspan="11" style="text-align:center;color:#666;padding:28px">Nenhuma venda encontrada com esses filtros.</td></tr>`;

    const chkTodos = document.getElementById('chkTodos');
    const ids = idsPagina();
    chkTodos.checked = ids.length > 0 && ids.every(i => selecionados.has(i));
    chkTodos.indeterminate = !chkTodos.checked && ids.some(i => selecionados.has(i));
    chkTodos.onchange = () => {
        ids.forEach(i => chkTodos.checked ? selecionados.add(i) : selecionados.delete(i));
        renderTabela();
    };

    document.getElementById('tblTitle').textContent = `Vendas (${fmtNum(filtrados.length)})`;
    document.getElementById('pgInfo').textContent = `Página ${pagina} de ${totalPag}`;
    document.getElementById('pgPrev').disabled = pagina <= 1;
    document.getElementById('pgNext').disabled = pagina >= totalPag;
    renderBulk();
}

function ordenar(campo) {
    if (ordem.campo === campo) ordem.dir = ordem.dir === 'asc' ? 'desc' : 'asc';
    else { ordem.campo = campo; ordem.dir = (campo === 'data' || campo === 'dias') ? 'desc' : 'asc'; }
    renderTabela();
}

/* ---------- Exportar XLSX do filtro atual ---------- */
// Data vai como data de verdade do Excel (número serial + formato dd/mm/aaaa),
// e não como texto — assim o Excel nunca confunde dia e mês, seja qual for o idioma.
function serialExcel(d) {
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 + 25569;
}

function exportarXLSX() {
    if (!filtrados.length) { toast('Nenhuma venda no filtro atual para exportar.', true); return; }

    const cab = ['Data', 'Nº Venda', 'Cód. Cliente', 'Nome Cliente', 'Telefone', 'Cód. Peça', 'Nome Peça', ...CAMPOS_PECA.map(c => c.titulo), 'Marca', 'Vendedor', 'Dias desde a venda', 'Situação', 'Data devolução', 'Observação'];
    const txt = v => ({ t: 's', v: v == null ? '' : String(v) }); // códigos como texto: preserva zeros à esquerda
    const linhas = filtrados.map(r => [
        r.data ? { t: 'n', v: serialExcel(r.data), z: 'dd/mm/yyyy' } : txt(''),
        txt(r.venda), txt(r.codCliente), txt(r.cliente), txt(textoNumeros(r)), txt(r.codPeca), txt(r.peca),
        ...CAMPOS_PECA.map(c => valorSpecCelula(specsDe(r)[c.campo])),
        txt(r.marca), txt(r.vendedor),
        { t: 'n', v: r.dias },
        txt(STATUS[statusDe(r)].label),
        (d => d ? { t: 'n', v: serialExcel(d), z: 'dd/mm/yyyy' } : txt(''))(devolucaoDe(r)),
        txt(obsDe(r))
    ]);

    const ws = XLSX.utils.aoa_to_sheet([cab, ...linhas]);
    ws['!cols'] = [12, 12, 12, 36, 18, 14, 36, ...CAMPOS_PECA.map(() => 14), 16, 20, 10, 14, 14, 40].map(wch => ({ wch }));
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: linhas.length, c: cab.length - 1 } }) };

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Carcaças');

    // Aba "Números" com o cadastro completo: reimportar este arquivo mantém os telefones
    const nomeCliente = {};
    dados.forEach(r => { if (r.codCliente && !nomeCliente[r.codCliente]) nomeCliente[r.codCliente] = r.cliente; });
    const cods = Object.keys(numeros).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
    if (cods.length) {
        const wsNum = XLSX.utils.aoa_to_sheet([['Cód. Cliente', 'Nome Cliente', 'Telefone'],
            ...cods.map(c => [txt(c), txt(nomeCliente[c] || ''), txt(numeros[c].map(formatarTelefone).join(' / '))])]);
        wsNum['!cols'] = [{ wch: 12 }, { wch: 36 }, { wch: 34 }];
        XLSX.utils.book_append_sheet(wb, wsNum, 'Números');
    }
    XLSX.writeFile(wb, `carcacas_${isoDia(new Date())}.xlsx`);
}
