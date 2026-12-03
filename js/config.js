/* =========================================================
   CONFIGURAÇÃO
   Nomes de colunas, situações, faixas de idade. Ajustes do dia a dia ficam aqui.
   ========================================================= */

const STORAGE_KEY = 'carcacas_web_v1';
const PAGE_SIZE = 50;

// Nomes aceitos para cada coluna (comparados sem acento, maiúsculas, espaços ou pontuação).
// Se a planilha mudar o nome de uma coluna, basta acrescentar o novo nome aqui.
const COLUNAS = {
    codCliente: ['codcliente', 'codigocliente', 'codcli'],
    cliente:    ['nomecliente', 'cliente', 'razaosocial'],
    venda:      ['numvenda', 'numerovenda', 'nvenda', 'venda', 'pedido'],
    codPeca:    ['codpeca', 'codigopeca', 'codproduto', 'codigo'],
    peca:       ['nomepeca', 'peca', 'descricao', 'produto'],
    marca:      ['marca', 'fabricante'],
    vendedor:   ['nomevendedor', 'vendedor'],
    data:       ['data', 'datavenda', 'emissao', 'dataemissao'],
    status:     ['situacao', 'status', 'estagio', 'etapa'],
    obs:        ['observacao', 'observacoes', 'obs'],
    // Opcional: data em que a carcaça voltou (o site preenche ao marcar como Concluída)
    devolucao:  ['datadevolucao', 'datadadevolucao', 'datadedevolucao', 'devolucao', 'devolvidaem',
                 'devolvidoem', 'dataretorno', 'datadoretorno', 'retorno', 'dataconclusao', 'concluidaem']
};
const OBRIGATORIAS = ['cliente', 'peca', 'vendedor', 'data'];

// Dados técnicos memorizados por código de peça (cadastro de peças).
// Para acrescentar um campo novo, basta incluir uma linha aqui:
//   campo: nome interno · titulo: nome na tela e na exportação (igual ao cabeçalho da planilha)
//   unidade: aparece depois do valor ("120" vira "120 mm") · prefixo: aparece antes ("Ref. 6612")
//   aliases: nomes aceitos se a coluna vier na planilha importada
const CAMPOS_PECA = [
    { campo: 'mmCasco', titulo: 'MM do casco',      unidade: 'mm', exemplo: 'Ex.: 120',
      aliases: ['mmcasco', 'mmdocasco', 'medidacasco', 'diametrocasco', 'casco'] },
    { campo: 'nmRef',   titulo: 'Nm de referência', prefixo: 'Ref.', exemplo: 'Ex.: 6612',
      aliases: ['nmreferencia', 'nmdereferencia', 'nmref', 'nm', 'torquereferencia', 'torque'] }
];
const PECAS_KEY = STORAGE_KEY + '_pecas';

// Aba de números dos clientes (telefones), vinculada pelo código do cliente.
// ABA_NUMEROS: nomes aceitos para a aba (basta começar com um deles: "Números", "Telefones 2026"...)
// COLUNAS_NUMEROS.telefone: basta o cabeçalho começar com um deles ("Telefone 2", "Celular comprador"...)
const ABA_NUMEROS = ['numero', 'telefone', 'contato', 'fone'];
const COLUNAS_NUMEROS = {
    codCliente: ['codcliente', 'codigocliente', 'codcli', 'codigo', 'cod', 'cliente'],
    telefone:   ['numero', 'telefone', 'fone', 'celular', 'whatsapp', 'whats', 'contato', 'tel']
};
const NUMEROS_KEY = STORAGE_KEY + '_numeros';
const CLIENTES_KEY = STORAGE_KEY + '_clientes';   // nomes/códigos editados na aba Clientes (modo arquivo)

// Selo dos clientes na aba Clientes. "Encerradas" = concluídas + inconclusivas.
//   minDecididas: abaixo disso o êxito ainda não pesa no selo (pouco histórico)
//   exitoBom: a partir daqui é "Bom devolvedor" · exitoRisco: abaixo disso é "Risco"
//   abertas90Risco: quantas carcaças em aberto há +90 dias já deixam o cliente em "Risco"
//   (uma única aberta há +90 dias já deixa em "Atenção")
const SELO_CLIENTE = { minDecididas: 3, exitoBom: 0.85, exitoRisco: 0.6, abertas90Risco: 3 };

// Planilha Google ligada ao site (planilha.js + apps-script/Codigo.gs)
const PLANILHA_KEY = STORAGE_KEY + '_planilha';
const COL_ID_PLANILHA = 'ID (não editar)';   // mesma coluna do Apps Script
const INTERVALO_SYNC = 30000;                // busca novidades da planilha a cada 30 s
const FILA_KEY = STORAGE_KEY + '_fila';      // vendas lançadas que ainda não chegaram na planilha

// Situações possíveis de cada venda (sem registro = pendente)
const STATUS = {
    pendente:  { label: 'Pendente' },
    andamento: { label: 'Em andamento' },
    concluida:    { label: 'Concluída' },
    inconclusiva: { label: 'Inconclusiva' },
    excluida:     { label: 'Excluída' }
};
const STATUS_ORDEM = ['pendente', 'andamento', 'concluida', 'inconclusiva', 'excluida'];
// Situações que saem da aba "Todas" e ficam só na própria aba
const STATUS_SEPARADOS = ['inconclusiva', 'excluida'];
// Situações que contam como "em aberto" (cobrança de carcaça)
const STATUS_ABERTOS = ['pendente', 'andamento'];
const ACOMP_KEY = STORAGE_KEY + '_acompanhamento';

// Faixas de idade da carcaça (dias desde a venda)
const FAIXAS = [
    { id: 'f1', label: '0 a 30 dias',   min: 0,  max: 30,       cor: 'var(--age1)', hex: '#5A5A5A' },
    { id: 'f2', label: '31 a 60 dias',  min: 31, max: 60,       cor: 'var(--age2)', hex: '#9A6A2E' },
    { id: 'f3', label: '61 a 90 dias',  min: 61, max: 90,       cor: 'var(--age3)', hex: '#C8232D' },
    { id: 'f4', label: 'Mais de 90 dias', min: 91, max: Infinity, cor: 'var(--age4)', hex: '#7A0F14' }
];
