# SQL Viewer

Ferramenta da equipe de suporte para visualizar o resultado de consultas MySQL copiadas
do grid do cliente SQL: tabela interativa, ficha do registro, gráficos simples e saídas
(CSV, Excel e "copiar para chamado").

**Todo o processamento acontece no navegador.** Não há API routes, server actions,
analytics, logs, login nem banco de dados. Os dados colados ficam só na memória da
página e somem ao fechá-la, a não ser que você salve a sessão em arquivo. A única coisa
guardada no navegador (localStorage) é a escolha do tema claro/escuro; o cache do
aplicativo instalado (PWA) guarda só os arquivos do próprio app, nunca dados.

## Rodar localmente

Requer Node.js 20 ou superior.

```bash
npm install
```

```bash
npm run dev
```

Acesse http://localhost:3000.

Outros comandos:

```bash
npm test
```

```bash
npm run build
```

## Instalar e usar sem internet (PWA)

O SQL Viewer pode ser instalado como aplicativo: no Chrome ou no Edge, use o botão
**Instalar** no topo (ou o ícone de instalar na barra de endereço). Ele abre em janela própria
e funciona **sem internet**: colar, tabela, Tela, gráficos, comparar e exportar.

- O service worker ([`public/sw.js`](public/sw.js)) guarda só os arquivos da aplicação
  (HTML, scripts, estilos, fontes, ícones); **nunca** os dados colados.
- Com internet, a página sempre vem da rede: um deploy novo vale na próxima abertura.
- A biblioteca do Excel é buscada em segundo plano na primeira visita, para exportar
  `.xlsx` também offline.
- Para remover: desinstale pelo menu do app, ou limpe os dados do site no navegador.

## Segurança

- **Content-Security-Policy** ([`next.config.ts`](next.config.ts)): o navegador só carrega
  e só se conecta à própria aplicação. Mesmo que um script tentasse, não há origem externa
  permitida para enviar os dados colados.
- **CSV**: textos que o Excel executaria como fórmula (começando com `=`, `+`, `-`, `@`)
  saem com um apóstrofo na frente. Números negativos não mudam.
- **Sessão**: o arquivo `.json` é conferido ao abrir; o que não bater com os dados volta ao padrão.
  As edições feitas no XML (visão JSON/XML) vão junto e só voltam se a célula original for a mesma.

## CI

A cada pull request (e push na branch publicada) o GitHub Actions roda lint, checagem de
tipos, testes e build ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## Deploy na Vercel

1. Envie o repositório para o GitHub.
2. Na Vercel, clique em **Add New → Project** e importe o repositório. O framework
   (Next.js) é detectado sozinho; não há variáveis de ambiente.
3. Clique em **Deploy**. A cada push na branch principal a Vercel publica uma nova versão.

A aplicação é estática (sem funções de servidor), então qualquer plano da Vercel atende.

## Como adicionar um novo perfil

Os perfis ficam em [`config/perfis.ts`](config/perfis.ts). Eles são opcionais: qualquer
consulta funciona como "Genérica" mesmo sem perfil. Para adicionar um, inclua um objeto
na lista `PERFIS`:

```ts
{
  id: "CADCLI",                       // identificador (vira o nome padrão da aba)
  nome: "Cadastro de clientes",       // texto exibido no badge e no seletor
  assinatura: ["CLI_CODCLI", "CLI_NOMCLI"],
  colunasPadrao: ["CLI_CODCLI", "CLI_NOMCLI", "CLI_CGCCPF", "CLI_CIDADE"],
  colunasFixas: ["CLI_CODCLI"],
  colunaTitulo: "CLI_NOMCLI",
  graficoSugerido: { modo: "contagem", categoria: "CLI_ESTADO" },
  relacoes: [
    { perfil: "FATGOR", colunaOrigem: "CLI_CODCLI", colunaDestino: "FGO_CODCLI", rotulo: "Pedidos do cliente" },
  ],
  rotulosInversos: { FATGOR: "Cliente" },
},
```

Para a visão **Tela** (o registro exibido como formulário de ERP), acrescente `tela`:

```ts
  tabela: "CADCLI",                    // nome no banco para o SQL sugerido (padrão: id)
  totais: ["CLI_LIMITE"],              // colunas somadas quando esta tabela aparece como grade em outra Tela
  tela: {
    titulo: "Cliente",                 // título = "Cliente " + valor de colunaTitulo
    subtitulo: [{ coluna: "CLI_CIDADE", rotulo: "Cidade" }],
    status: [
      { coluna: "CLI_BLOQUE", rotulo: "Bloqueado",
        valores: { S: { texto: "Sim", cor: "vermelho" }, N: { texto: "Não", cor: "verde" } } },
    ],
    destaques: [{ coluna: "CLI_LIMITE", rotulo: "Limite de crédito", formato: "moeda" }],
    secoes: [
      { titulo: "Dados cadastrais", campos: [
        { coluna: "CLI_NOMCLI", rotulo: "Razão social", largo: true },
        { coluna: "CLI_DTACAD", rotulo: "Cadastro", hora: "CLI_HORCAD" },
        { coluna: "CLI_TIPPES", rotulo: "Tipo", valores: { F: "Física", J: "Jurídica" } },
      ] },
    ],
  },
```

Na Tela, colunas não citadas em nenhuma seção vão para "Outros campos"; campos NULL, vazios
ou zerados ficam ocultos até marcar "Mostrar campos vazios"; o nome técnico da coluna
aparece ao lado de cada rótulo. Sem `tela`, o formulário é montado automaticamente,
agrupado por tipo. Os rótulos da FATGOR são um ponto de partida: revise-os em
`config/perfis.ts`. Quando uma relação do perfil não tem aba aberta, a Tela sugere o
`SELECT` para buscar os registros ligados.

### Diagnóstico automático

Na Tela da FATGOR, o painel **Diagnóstico** cruza o pedido com as abas abertas e aponta
inconsistências (erro, alerta, info, ok). Na lista lateral, uma bolinha vermelha ou laranja
marca os pedidos com problema. Verificações atuais:

| Verificação | Precisa da aba | Acusa quando |
| --- | --- | --- |
| Itens × total de produtos | FATDOR | pedido sem itens, ou soma de `FDO_TOTITE` ≠ `FGO_TOTPRO` |
| NF-e | LOGNFE | fatura sem registro na LOGNFE, ou sem `NFE_DTAAUT`/retorno "Autorizado" |
| Valor faturado | — | `FGO_VALFAT` ≠ `FGO_VLRCON` |
| E-commerce sem NUMPOK | — | mensagem com "E-COMMERCE" e `FGO_NUMPOK` vazio |
| Adiantamento do pedido | ADTCLI | saldo (créditos − débitos) dos lançamentos com `ADT_NUMDOC` = `FGO_NUMDOC` ≠ 0 |
| XML da NF-e | LOGNFE, XMLNFE | XML não encontrado pela chave, de outra nota, sem protocolo ou com `cStat` ≠ 100 |
| Valor da nota no XML | LOGNFE, XMLNFE | `vNF` ≠ `FGO_VALFAT` (ou `FGO_VLRCON`) |
| Itens do XML | LOGNFE, XMLNFE, FATDOR | item faltando ou a mais, ou quantidade/valor diferente (código sem zeros à esquerda) |
| Destinatário do XML | LOGNFE, XMLNFE, CADCLI | CPF/CNPJ ou CEP do XML ≠ cadastro do cliente, ou CEP de entrega ≠ `FGO_CEPETR` |
| Frete (informativo) | HUBCIT_LOGPED | `totalFreightPrice` do HUB ≠ `FGO_TOTFRE` (ou `vFrete` do XML) |

Também há diagnóstico na Tela destas tabelas:

| Tabela | Verificação | Precisa da aba | Acusa quando |
| --- | --- | --- | --- |
| LOGNFE | Situação da NF-e | — | rejeitada/denegada (com orientação para os motivos comuns: duplicidade, certificado, IE, NCM, CFOP, endereço, data, totais), cancelada, em processamento (erro depois de 1 h, contando de `NFE_HORINI`) ou sem retorno |
| LOGNFE | Chave de acesso | — | vazia, sem 44 dígitos, dígito verificador inválido ou número/série diferentes do log |
| LOGNFE | XML | XMLNFE | autorizada sem XML, XML sem autorização (`cStat` ≠ 100) ou autorizado com o log ainda sem autorização |
| LOGNFE | Pedido | FATGOR | nenhum pedido com a fatura, cliente e empresa da nota |
| CADITE | Cadastro | — | sem descrição/unidade, NCM vazio, zerado ou sem 8 dígitos, código de barras GS1 Brasil (789/790) com dígito inválido |
| CADITE | Preços e estoque | ITEGER | estoque negativo, custo ou preço de venda zerado, venda abaixo do custo |
| CADITE | KIT | GERMAT, DETMAT | KIT sem componentes ou com componente de quantidade zerada |
| FATAUT | Situação na fila | — | erro do robô na última mensagem; sem fatura há mais de 24 h (a espera por data de coleta é só informativa); fatura com NF-e rejeitada |
| FATAUT | Robô repetindo | — | a mesma mensagem 10 vezes ou mais |
| FATAUT | Pedido | FATGOR | pedido da fila não encontrado, ou fatura da fila diferente da do pedido |
| FSPEDIDOCAB | Importação | FATGOR | marcado como importado sem FATGOR com o NUMPOK (ou com mais de uma); não importado: não liberado, `LIBPOK` = N, 2 ou mais tentativas de gravação, aguardando há 1 h ou mais |
| FSPEDIDOCAB | Itens × total | FSPEDIDOITENS | pedido sem itens, ou soma de `QTDEVENDA` × `PRECOFINAL` ≠ `TOTALLIQUIDO` (com ou sem a bonificação) |
| FSPEDIDOCAB | Itens × pedido importado | FATGOR, FATDOR | item faltando ou a mais, quantidade ou valor diferente (código sem zeros à esquerda) |
| FSPEDIDOCAB | Tempo do pedido | — | 30 min ou mais do app até o banco, ou 15 min ou mais do banco até a importação (senão, só informa o tempo) |
| FSPEDIDOCAB | Cliente | FATGOR, CADCLI | `CODIGOCLIENTE` ≠ `FGO_CODCLI`, ou `CPFCNPJ` ≠ `CLI_C_G_C_` |

Com vários pedidos colados, o painel **Diagnóstico de todos** (na coluna de ações da Tela)
roda as verificações em todos os registros filtrados: lista os que têm erro ou alerta (clique
abre o pedido), **Copiar** gera um texto para o chamado e **Baixar CSV** uma planilha com um
problema por linha.

Sem a aba necessária, a verificação aparece como "Não verificado". As regras ficam em
[`lib/diagnostico.ts`](lib/diagnostico.ts) (`REGRAS`, por id de perfil): cada regra é uma
função que lê o registro (`texto`, `numero`) e os registros ligados (`relacionado`) e
devolve achados. Para criar uma regra nova, copie uma existente e acrescente um teste em
`lib/__tests__/diagnostico.test.ts`.

### Montar consulta, comparar e sessão

- **Montar consulta** (tela "Nova consulta"): escolha o tipo (pedido por nº documento,
  NUMPOK, NF ou AUTOINCREM; NF-e; item por código, código de barras ou código do
  fabricante; **HUBCitel – Pedido** pelo `order_id`, que traz a tabela `pedidos` e os
  `itens_pedidos` do HUB — o prefixo do marketplace é retirado, então `MLB_SHML…` vira
  `SHML…`; essas tabelas ficam no **banco do HUB**, não no do ERP, e a tela avisa
  "Rodar no banco do HUB"; **HUBCitel – Itens vendidos** pelo código do item, com o
  cabeçalho do pedido no JOIN; nas duas, o campo **Domínio** (opcional) filtra o cliente), digite um ou vários valores e copie o `SELECT` — ou o JOIN completo, com
  as tabelas relacionadas. Os tipos ficam em `BUSCAS_RAPIDAS`, em `config/perfis.ts`. Nas buscas com `completarZeros` (hoje
  **Pedido – NUMDOC**, **Pedido – NUMFAT**, **FATAUT – NUMDOC** e **LOGNFE – NUMDOC**, 12 caracteres), um número só com dígitos é completado
  com zeros à esquerda: `6136` vira `000000006136`.
- **Complementar as abas abertas** (opção na tela de colar, ligada por padrão quando já há abas):
  o resultado colado — inclusive um JOIN — não duplica abas. Cada tabela que já tem aba aberta
  (mesmo perfil) recebe na própria aba só as linhas novas (as repetidas são ignoradas) e as
  colunas que faltavam, no fim; só as tabelas que ainda não estão abertas viram aba nova.
  Desligue para abrir tudo em abas novas (ex.: duas versões da mesma tabela para **Comparar abas**).
- **KIT vendido no marketplace** (`HUBCIT_INFPED` × `HUBCIT_INFPED_AUX`): na `HUBCIT_INFPED`
  fica o item vendido (o KIT, com o código do anúncio); na `HUBCIT_INFPED_AUX`, os componentes
  do KIT com o valor rateado, um por linha, ligados pelo `INF_SEQDET` = `INF_AUTINC` do item.
  O JOIN do pedido (FATGOR) já traz as duas. Na Tela do item aparecem os componentes (ou
  "Não é KIT") e a visão Valores confere se a soma de `INF_TOTITE` e de `INF_VALTAX` (tarifa)
  dos componentes fecha com o item (na tarifa, poucos centavos costumam ser arredondamento do rateio).
- **Pedido do Força de Vendas** (app de terceiros, `FSPEDIDOCAB` + `FSPEDIDOITENS`, no banco do ERP):
  o pedido digitado pelo vendedor cai nessas tabelas e, quando importado (`IMPORTADO` = S), vira a
  FATGOR com `FGO_NUMPOK` = `NUMEROPEDIDO` (ex.: `AC_179631108144524-004`); não passa pelas
  tabelas `HUBCIT_*`. No **Montar consulta**, grupo **Força de Vendas**: **Pedido** (pelo
  `NUMEROPEDIDO`; o JOIN traz os itens, o cadastro dos produtos e, pela FATGOR, o resto do fluxo:
  FATDOR, NF-e, FATAUT, adiantamentos…) e **Itens** (pelo código do produto, com o cabeçalho de
  cada pedido). O JOIN da FATGOR também traz o pedido do Força de Vendas e os itens dele. Na Tela
  do pedido do Força de Vendas, o **Diagnóstico** confere: importado sem FATGOR (ou mais de uma),
  por que ainda não foi importado (não liberado, `LIBPOK` = N, várias tentativas de gravação ou há
  quanto tempo espera), soma dos itens (`QTDEVENDA` × `PRECOFINAL`) × `TOTALLIQUIDO`, itens × FATDOR
  (código, quantidade e valor) e cliente/CPF-CNPJ × FATGOR e cadastro.
  **Tempo do pedido**: a Tela mostra quanto o pedido levou do fim no app (`DATAPEDIDO` + `HORAFINAL`,
  gravada sem separadores: `122400` = 12:24:00) até chegar ao banco (`DATAINCLUSAO`) e até ser
  importado (`DATAIMPORTACAO` + `HORAIMPORTACAO`); vira alerta com 30 min ou mais até o banco
  (aparelho sem internet/sem sincronizar) ou 15 min ou mais até a importação (`LIMITES_TEMPO_FV`,
  em `lib/diagnostico.ts`). A busca **Força de Vendas – Tempo dos pedidos (data)** lista todos os
  pedidos das datas (vendedor opcional), dos mais demorados aos não importados; ao colar, o
  **Diagnóstico de todos** aponta os demorados.
- **Pedido no Autcom × pedido no HUBCitel**: o pedido integrado no Autcom tem o número do
  marketplace com prefixo (`FGO_NUMPOK` = `MLB_SHML…`, `AMZ_…`, `MGL_…`, `SHP_…`, `IFD_…`); no
  HUB, o `order_id` fica sem ele. As duas tabelas se ligam convertendo o número para o formato
  de cada lado. Como o HUB fica em **outro servidor/banco**, essa ligação **nunca entra no JOIN**:
  no **Ver também** da Tela aparece o `SELECT` separado com o aviso de outro banco, e o
  **Montar consulta** avisa que o pedido do outro lado precisa ser consultado à parte. Com as
  duas abas abertas, a Tela de um mostra o registro ligado do outro.
- **Comparar**: marque 2 linhas na tabela e clique em **Comparar** para ver só as colunas
  que diferem (com o rótulo da Tela ao lado do nome técnico). **UPDATE B ← A** / **A ← B**
  copia o `UPDATE` que leva os valores de um registro para o outro, nas colunas diferentes
  listadas (o filtro de colunas restringe quais entram); o registro é identificado pela
  `chave` do perfil ou, sem ela, pelos valores atuais.
- **Comparar abas**: com duas abas da mesma tabela abertas (antes × depois de uma correção,
  produção × homologação), casa os registros por uma chave (uma ou duas colunas) e mostra
  os iguais, os diferentes (coluna a coluna), os que só existem em A e os que só existem em
  B. Dá para ignorar colunas pelo nome (ex.: datas de alteração) e copiar o `UPDATE` de
  todos os diferentes, em qualquer sentido, ou o `INSERT` dos que faltam em B.
- **Copiar como SQL SELECT**: o `WHERE` usa só a coluna que identifica o registro — a
  `chave` do perfil, a coluna em destaque (ex.: NUMPOK) ou a coluna fixada na tabela, a
  primeira que estiver preenchida. Sem nenhuma, usa os valores das colunas copiadas.
- **Resumo** (na Tela): copia um texto pronto para o chamado, com a identificação do
  registro, situação, valores, o resultado do diagnóstico e os registros ligados.

Os SQL de correção (`UPDATE`/`INSERT`) são rascunhos: revise antes de executar.
- **Salvar/abrir sessão** (ícones no topo): baixa um arquivo `.json` com as abas abertas
  (dados, colunas, filtros e seleção) e o abre de novo depois, acrescentando as abas às
  abertas. O arquivo contém os dados das consultas: guarde-o com o mesmo cuidado. Nada é
  salvo no navegador.

### JOIN de tudo de uma vez

No "Ver também" da Tela há a opção **Tudo de uma vez (JOIN)**: uma única consulta com
`LEFT JOIN` em todas as tabelas relacionadas ao registro (pela coluna `chave` do perfil,
ex.: `AUTOINCREM` da FATGOR). O JOIN desce também um nível pelas relações declaradas
nas tabelas ligadas: o da FATGOR traz a CADITE (cadastro) dos itens da FATDOR. Antes das colunas de cada tabela o SELECT inclui um
marcador `'' AS \`>>TABELA\``. Ao colar o resultado, o app usa esses marcadores para abrir
**uma aba por tabela**, remove as linhas repetidas que o JOIN gera (ex.: itens ×
adiantamentos) e as linhas vazias dos `LEFT JOIN` sem correspondência. Tabelas sem
registros ligados abrem como abas vazias, para deixar claro que não há dados. Qualquer
resultado com colunas `>>NOME` é separado assim, então dá para montar JOINs à mão no mesmo
formato.

O que cada campo faz:

| Campo | Obrigatório | Uso |
| --- | --- | --- |
| `id` | sim | Identificador único. A aba recebe esse nome ("CADCLI", "CADCLI 2"...). |
| `nome` | sim | Descrição exibida na interface. |
| `assinatura` | sim | Colunas que **todas** precisam existir no resultado para reconhecer a tabela. Escolha colunas que só essa tabela tem. |
| `colunasPadrao` | não | Colunas visíveis ao abrir, nesta ordem. As demais começam ocultas. Se nenhuma existir no resultado, todas aparecem. |
| `colunasFixas` | não | Colunas fixadas à esquerda. |
| `colunaTitulo` | não | Coluna usada como título da ficha do registro. |
| `graficoSugerido` | não | Gráfico inicial: `contagem` por `categoria`, ou `soma` de `valor` por `categoria`. Se as colunas não existirem, o gráfico é sugerido automaticamente. |
| `cadastros` | não | Chaves estrangeiras para tabelas de cadastro (`{ coluna, tabela, colunaTabela, rotulo }`, ex.: `FGO_CODVEN` → `CADOPE.OPE_CODOPE`). Aparecem em "Ver também" → **Cadastros** como `SELECT` individual, fora do JOIN; colunas vazias são omitidas e colunas com o mesmo código viram uma linha só, com o rótulo `grupo` (ex.: "Operador"); a lista começa recolhida. |
| `relacoes` | não | Ligações com outros perfis. Valem nos dois sentidos: basta declarar em um dos lados. |
| `chave` | não | Coluna que identifica um único registro, usada no `WHERE` do JOIN sugerido (padrão: `colunaTitulo`). |
| `destaque` | não | Coluna-chave destacada em todas as visões, ex.: `{ coluna: "FGO_NUMPOK", rotulo: "NUMPOK" }`. Fica fixada na tabela, em destaque no cabeçalho da Tela, na lista lateral e no topo da ficha. |
| `tabela` | não | Nome da tabela no banco usado no SQL sugerido (padrão: o `id`). |
| `totais` | não | Colunas somadas no rodapé quando a tabela aparece como grade na Tela de outra (padrão: todas as decimais). |
| `tela` | não | Layout da visão Tela: `titulo`, `subtitulo`, `status` (chips coloridos), `indicadores` (caixas em evidência, com `detalhes`, `cores` por valor, `cor` padrão e `ocultarVazio` — ex.: liberações e motivo da baixa da FATGOR), `destaques` (cartões de valores), `secoes`. Campos aceitam `formato` (`moeda`, `percentual`, `chaveAcesso`), `hora`, `valores` e `largo`. |
| `saldo` | não | Para extratos (ex.: ADTCLI): `{ valor, tipo, credito: ["C"], debito: ["D"] }`. Quando a tabela aparece como grade em outra Tela, o rodapé mostra créditos, débitos e saldo. |
| `rotulosInversos` | não | Rótulo exibido **neste** perfil para uma relação declarada em outro (chave = id do perfil que declarou). Sem ele, aparece o `nome` do outro perfil. |

Para destacar uma coluna mesmo sem perfil (consultas genéricas e JOINs), use
`DESTAQUES_GLOBAIS` no mesmo arquivo. Hoje qualquer coluna terminada em `NUMPOK`
(`FGO_NUMPOK`, `MCA_NUMPOK`, `INF_NUMPOK`...) é destacada.

Regras da detecção:

- Se vários perfis casarem e a assinatura de um contiver a do outro, vence a mais longa.
- Se casarem perfis de tabelas diferentes (resultado de JOIN), a consulta vira
  **"Consulta combinada"** (genérica) e o usuário é avisado.
- Colunas declaradas no perfil que não vierem no resultado são ignoradas sem erro.
- O usuário sempre pode trocar o perfil (ou escolher "Genérica") pelo seletor do resumo.
- As chaves das relações são comparadas como texto (com trim), nunca como número, para
  preservar zeros à esquerda e chaves de 20 dígitos.

Depois de editar, rode `npm test` (há testes de detecção em `lib/__tests__/perfis.test.ts`)
e, se quiser, acrescente um caso para o novo perfil.

## Estrutura

```
app/                 página única (Next.js App Router)
components/          interface: abas, entrada, tabela virtualizada, ficha, gráficos, saídas
config/perfis.ts     perfis de tabela (editável)
lib/parser.ts        parser do texto copiado + inferência de tipos
lib/perfis.ts        detecção de perfil e chaves de relação
lib/estado.ts        estado das abas (useReducer)
lib/filtragem.ts     busca, filtros e ordenação
lib/graficos.ts      candidatas e agregação dos gráficos
lib/exportar.ts      CSV, Excel e "copiar para chamado"
lib/compararAbas.ts  comparação de duas abas pela chave
lib/update.ts        UPDATE de correção a partir das comparações
lib/resumoChamado.ts resumo do registro para o chamado
fixtures/            exemplos de resultado (FATGOR, LOGNFE, CADITE e ADTCLI, este com nome fictício)
```

### Formato aceito

Primeira linha = cabeçalho; colunas separadas por TAB; valores entre aspas duplas ou sem
aspas. `\N` e `NULL` sem aspas são NULL; `"NULL"` entre aspas é texto; `""` é string vazia
(diferente de NULL). Campos entre aspas podem conter TAB, quebra de linha e `""` (aspa
escapada). Todo valor é guardado como o texto original; os tipos inferidos (inteiro,
decimal, data, hora, data-hora, texto/código) servem só para exibir, ordenar e calcular.
Valores com zero à esquerda ou com mais de 15 dígitos são sempre texto/código.
