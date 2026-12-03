# Ligar o Gestor de Carcaças à planilha Google

Com isso, o site lê a planilha do Google Sheets e grava nela. Não é mais preciso
baixar, importar e exportar o .xlsx.

- **Do Sheets para o site:** o site busca novidades a cada 30 segundos, quando você
  volta para a aba do navegador e quando clica em **Sincronizar agora**.
- **Do site para o Sheets:** situação, observação e medidas da peça são gravadas na
  hora, na linha certa. As medidas vão para todas as linhas com o mesmo código de peça.
- **Vendas novas:** o botão **+ Nova venda** do site grava uma linha nova, logo abaixo
  da última venda da aba.
- Números dos clientes, vendedores, marcas etc. são editados no próprio Sheets e
  aparecem no site.

## 1. Colar o script na planilha (uma vez só)

1. Abra a planilha no Google Sheets.
2. Menu **Extensões → Apps Script**.
3. Apague o que estiver no editor, cole todo o conteúdo de `Codigo.gs` e salve (ícone de disquete).
4. No começo do código, troque `TROQUE-ESTA-CHAVE` por uma senha só de vocês.
   Exemplo: `const CHAVE = 'soma-carcacas-2026';`
5. Se a aba de vendas não se chamar **Carcaças**, ajuste a linha `const ABA = 'Carcaças';`.

## 2. Publicar como App da Web

1. No Apps Script, clique em **Implantar → Nova implantação**.
2. Na engrenagem de "Selecione o tipo", escolha **App da Web**.
3. Preencha:
   - **Executar como:** *Eu* (sua conta)
   - **Quem pode acessar:** *Qualquer pessoa*
4. Clique em **Implantar** e autorize com a sua conta Google.
   O Google pode avisar "app não verificado": clique em **Avançado → Acessar (não seguro)**.
   O script é seu e só mexe nesta planilha.
5. Copie o **URL do app da Web** (termina em `/exec`).

## 3. Conectar o site

1. No site, clique em **Planilha Google**.
2. Cole o link `/exec` e a chave do passo 1. Depois clique em **Conectar**.
3. Para a equipe: abra **Planilha Google** de novo, clique em **Copiar** no
   "Link para a equipe" e mande para eles. Quem abrir esse link já entra conectado.
   Trate esse link como uma senha, porque ele leva a chave junto.

## Bom saber

- **Coluna `ID (não editar)`:** o script cria essa coluna no fim da aba, para saber
  qual linha alterar. Não apague nem edite. Se quiser, oculte a coluna.
  Linha nova ou copiada ganha um ID sozinha.
- **Situação:** o site grava exatamente *Pendente*, *Em andamento*, *Concluída*,
  *Inconclusiva* ou *Excluída*. Deixe essas cinco opções na lista suspensa da coluna Situação.
  Se faltar alguma, o script acrescenta sozinho na primeira vez que precisar. Se a lista
  tiver cores, confira depois se as opções novas ficaram com a cor que você quer.
  Isso vale para qualquer coluna com lista suspensa (vendedor, marca etc.).
- **Vendas lançadas pelo site:** entram na primeira linha livre abaixo da última venda.
  O script preenche só as colunas que o site conhece (data, cliente, peça, medidas,
  telefone etc.); fórmulas e listas suspensas das outras colunas daquela linha continuam.
  Se a coluna Data estiver sem formato, ela recebe dd/mm/aaaa.
- **Atualizou para a versão com "Nova venda"?** Cole o `Codigo.gs` novo e publique uma
  nova versão (item abaixo). Sem isso, o site mostra "Ação desconhecida: adicionar".
- **Data devolução (opcional, recomendada):** crie uma coluna com esse nome na aba de
  vendas. Quando uma venda é marcada como Concluída no site, ele grava ali o dia da
  devolução. É com essa data que a aba Clientes calcula a média de dias até devolver.
  Para vendas antigas, você pode preencher a data à mão.
- **Dias desde a venda:** o site calcula sozinho a partir da Data e não mexe nessa coluna.
- **Alterou o script depois?** Use **Implantar → Gerenciar implantações → editar (lápis)
  → Versão: Nova versão → Implantar**. Assim o link continua o mesmo.
  Se usar "Nova implantação", o link muda e cada pessoa precisa conectar de novo.
- **Trocou a chave?** Mande o link novo para a equipe.
- **Desconectar:** em **Planilha Google → Desconectar este navegador**. A planilha não é
  alterada, e o site volta a funcionar com arquivo importado.
