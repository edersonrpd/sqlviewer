/**
 * Perfis de tabela: camada opcional de conveniência.
 *
 * A aplicação funciona com qualquer resultado; um perfil só ajusta as colunas
 * visíveis por padrão, as colunas fixas, o título da ficha, o gráfico inicial e
 * os atalhos de relacionamento entre abas e a "Tela" (visão de formulário, como
 * a tela do ERP). Veja o README para adicionar um novo.
 */

/** Como o valor aparece na Tela. Sem formato, segue o tipo detectado da coluna. */
/** "log": texto com várias entradas "dd/mm/aaaa hh:mm:ss - mensagem" resumido (mensagens iguais agrupadas). */
/** "json": texto JSON indentado (se não for JSON válido, aparece como veio). */
/** "horaCompacta": hora gravada sem separadores ("121800" → 12:18:00), ex.: Força de Vendas. */
/** "appForcaVendas": app de origem pelo prefixo do nº do pedido (AC → Acacia, V → Faith). */
export type FormatoCampo = "moeda" | "percentual" | "chaveAcesso" | "log" | "json" | "horaCompacta" | "appForcaVendas";

export type CorStatus = "verde" | "amarelo" | "vermelho" | "azul" | "cinza";

export type CampoTela = {
  coluna: string;
  rotulo: string;
  formato?: FormatoCampo;
  /** coluna de hora exibida junto (ex.: data + hora de entrada) */
  hora?: string;
  /** tradução de valores (ex.: { S: "Sim", N: "Não" }) */
  valores?: Record<string, string>;
  /** ocupa 2 colunas do formulário (textos longos) */
  largo?: boolean;
  /**
   * valor tirado de dentro do JSON da `coluna`, pelo caminho (ex.: "customer.name");
   * `*` percorre uma lista (ex.: "products.*.name"), um valor por linha
   */
  json?: string;
};

/**
 * Parcela de uma conciliação de valores. Sem `perfil`, vem do próprio registro; com
 * `perfil`, soma as linhas ligadas na aba aberta daquele perfil. `json` lê de dentro
 * do JSON da coluna (soma quando o caminho tem `*`).
 */
export type TermoConciliacao = {
  perfil?: string;
  coluna: string;
  json?: string;
  rotulo: string;
  /** -1 subtrai (ex.: tarifa) */
  sinal?: 1 | -1;
};

/** Conta "esperado = comparado" mostrada na visão Valores (ex.: itens × total do pedido). */
export type Conciliacao = {
  rotulo: string;
  esperado: TermoConciliacao[];
  comparado: TermoConciliacao[];
  /** dica mostrada quando não bate */
  dica?: string;
  /**
   * "cada": confere cada parcela do comparado com o esperado, uma a uma
   * (ex.: o mesmo frete gravado em várias tabelas). Padrão: soma as parcelas.
   */
  modo?: "soma" | "cada";
};

export type StatusTela = {
  coluna: string;
  rotulo: string;
  /** texto e cor por valor; valores não listados aparecem em cinza, como vieram */
  valores?: Record<string, { texto: string; cor: CorStatus }>;
};

export type SecaoTela = {
  titulo: string;
  campos: CampoTela[];
  /** começa fechada; abre com um clique (ex.: textos longos como o log do robô) */
  recolhida?: boolean;
  /** vai para depois de todas as outras seções, inclusive "Outros campos" */
  noFim?: boolean;
};

/**
 * Indicador de destaque intermediário (menor que o `destaque` do perfil, maior
 * que um chip de status): valor em evidência com detalhes logo abaixo.
 */
export type IndicadorTela = CampoTela & {
  /** campos exibidos em linha abaixo do valor (ex.: operador e data) */
  detalhes?: CampoTela[];
  /** cor por valor; valores não listados usam `cor` (padrão: azul) */
  cores?: Record<string, CorStatus>;
  cor?: CorStatus;
  /** não exibe o indicador quando o valor está vazio/NULL */
  ocultarVazio?: boolean;
  /**
   * cor pelo texto de outra coluna (ex.: retorno da SEFAZ): a 1ª regra cujo trecho aparece
   * no texto (sem diferenciar maiúsculas e acentos) vence; sem nenhuma, valem `cores`/`cor`
   */
  corPorTexto?: { coluna: string; regras: { contem: string; cor: CorStatus }[] };
};

/**
 * Etapa da linha do tempo no topo da Tela (ex.: entrada → liberado → faturado).
 * Concluída quando `coluna` está preenchida (ou, com `feito`, quando o valor está na lista).
 */
export type EtapaTela = {
  rotulo: string;
  coluna: string;
  feito?: string[];
  /** valores exibidos abaixo do rótulo quando preenchidos (ex.: data e operador) */
  detalhes?: CampoTela[];
};

export type Tela = {
  /** ex.: "Pedido" — exibido antes do valor de colunaTitulo */
  titulo?: string;
  /** linha do tempo no cabeçalho */
  etapas?: EtapaTela[];
  /** colunas exibidas abaixo do título */
  subtitulo?: CampoTela[];
  status?: StatusTela[];
  /** indicadores em evidência no cabeçalho (ex.: liberações) */
  indicadores?: IndicadorTela[];
  /** cartões de destaque (valores principais) */
  destaques?: CampoTela[];
  secoes: SecaoTela[];
};

export type HistoricoTela = {
  /** colunas que identificam o registro logado (as linhas iguais nelas formam uma linha do tempo) */
  grupo: string[];
  data: string;
  hora?: string;
  /** o que aconteceu (ex.: MCA_DESCRI: INCLUSÃO, BAIXA…) */
  evento: string;
  /** cor por trecho do evento (sem diferenciar maiúsculas e acentos); a 1ª que aparecer vence */
  cores?: { contem: string; cor: CorStatus }[];
  /** mostrados em cada operação (ex.: tela e operador) */
  detalhes?: CampoTela[];
  /** fora da comparação "o que mudou" (chave, data/hora do log…) */
  ignorar?: string[];
};

export type Relacao = {
  /** id do perfil da outra tabela */
  perfil: string;
  /** coluna deste perfil */
  colunaOrigem: string;
  /** coluna do perfil de destino */
  colunaDestino: string;
  /**
   * Outras colunas que também precisam ser iguais (chave composta), ex.: o
   * adiantamento do pedido é o do mesmo nº de documento, espécie e empresa.
   */
  extras?: { origem: string; destino: string }[];
  /** texto exibido na ficha do registro */
  rotulo: string;
  /**
   * fica fora do JOIN "tudo de uma vez" deste perfil: só o SELECT individual em
   * "Ver também" (a ligação com a aba aberta continua valendo)
   */
  foraDoJoin?: boolean;
  /**
   * no sentido inverso (a outra tabela olhando para esta) a ligação fica fora do
   * JOIN, ex.: a CADITE não traz no JOIN do produto todos os KITs que usam o item
   */
  inversoForaDoJoin?: boolean;
  /**
   * nenhum registro ligado é normal (não é erro): mostra este texto em cinza no
   * lugar do aviso vermelho, ex.: item sem GERMAT = "Não é KIT"
   */
  vazioNormal?: string;
  /** o mesmo, no sentido inverso (a outra tabela olhando para esta) */
  inversoVazioNormal?: string;
  /**
   * no JOIN da outra tabela (sentido inverso), desce também pelas relações deste perfil,
   * ex.: o pedido do Força de Vendas traz a FATGOR e, por ela, itens, NF-e, fila…
   */
  inversoDesceNoJoin?: boolean;
  /**
   * só neste sentido: a outra tabela não enxerga esta (ex.: o log de anúncios do HUB, que
   * sem o domínio no WHERE trava o banco, não vira consulta sugerida no cadastro do item)
   */
  semInverso?: boolean;
  /** tabelas que ficam fora dessa descida (ex.: o pedido do Força de Vendas não passa pelas HUBCIT_*) */
  inversoDesceExceto?: string[];
  /**
   * a chave é o número do pedido no marketplace, com o prefixo no ERP (MLB_SHML…, AMZ_…,
   * MGL_…, SHP_…) e sem ele no HUB (SHML…): o valor é convertido para o formato do destino
   */
  chaveMarketplace?: boolean;
};

/**
 * Tabela de cadastro apontada por uma coluna (chave estrangeira), ex.: vendedor
 * em CADOPE. Aparece em "Ver também" só como SELECT individual, fora do JOIN.
 */
export type Cadastro = {
  coluna: string;
  tabela: string;
  colunaTabela: string;
  rotulo: string;
  /** rótulo único quando várias colunas apontam para o mesmo registro (ex.: "Operador") */
  grupo?: string;
};

export type Perfil = {
  id: string;
  nome: string;
  /** colunas que precisam existir no resultado para reconhecer a tabela */
  assinatura: string[];
  /** visíveis por padrão, nesta ordem (as demais começam ocultas) */
  colunasPadrao?: string[];
  /** fixadas à esquerda */
  colunasFixas?: string[];
  /** usada como título da ficha do registro */
  colunaTitulo?: string;
  /**
   * nome/descrição do registro, mostrado ao lado do código na Tela de quem aponta para ele
   * (ex.: "167 · VENDAS MERCADO LIVRE"); sem ela, usa a 1ª coluna de nome/descrição da tabela
   */
  colunaNome?: string;
  /** coluna que identifica um único registro, usada no WHERE do JOIN sugerido (padrão: colunaTitulo) */
  chave?: string;
  /**
   * demais colunas que, junto com a chave, identificam o registro no WHERE do JOIN
   * (ex.: o nº da NF-e se repete entre empresas e clientes)
   */
  chaveExtras?: string[];
  /**
   * SQL SELECT copiado: filtra pela coluna em destaque do registro pai (ex.: itens da
   * FATDOR pelo NUMPOK da FATGOR), quando a aba do pai está aberta:
   * `WHERE coluna IN (SELECT colunaPai FROM pai WHERE destaque = …)`
   */
  selectPeloPai?: { perfil: string; coluna: string; colunaPai: string };
  /** coluna-chave destacada em todas as visões (ex.: NUMPOK do pedido) */
  destaque?: { coluna: string; rotulo: string };
  graficoSugerido?: { modo: "contagem" | "soma"; categoria: string; valor?: string };
  relacoes?: Relacao[];
  /** cadastros apontados por colunas deste perfil (chaves estrangeiras) */
  cadastros?: Cadastro[];
  /**
   * Rótulo da relação quando vista a partir do perfil de destino
   * (ex.: na ficha de um item da FATDOR, "Pedido (cabeçalho)").
   * Chave = id do perfil que declarou a relação.
   */
  rotulosInversos?: Record<string, string>;
  /** nome da tabela no banco, usado no SQL sugerido (padrão: o id) */
  tabela?: string;
  /** banco onde a tabela fica, quando não é o do ERP (ex.: "HUB"); o Montar consulta avisa onde rodar */
  banco?: string;
  /** colunas somadas no rodapé quando esta tabela aparece como grade em outra Tela
      (padrão: todas as colunas decimais) */
  totais?: string[];
  /**
   * Extrato com créditos e débitos: quando a tabela aparece como grade em outra
   * Tela, o rodapé mostra créditos, débitos e saldo em vez de somar tudo junto.
   */
  saldo?: { valor: string; tipo: string; credito: string[]; debito: string[] };
  /** contas conferidas na visão Valores */
  conciliacoes?: Conciliacao[];
  /**
   * Colunas de uma tabela ligada (por uma relação deste perfil) mostradas na Tela
   * do registro quando a aba dela está aberta, ex.: medidas da DESSIT no item.
   * Só entram as que o resultado deste perfil não tiver; cite-as nas seções da `tela`.
   */
  colunasLigadas?: { perfil: string; colunas: string[] }[];
  /** visão em que a aba abre (padrão: "tela" com layout de Tela, senão "tabela"), ex.: "json" para o XML da NF-e */
  visaoInicial?: "tela" | "tabela" | "json";
  /** layout da visão "Tela"; colunas não citadas vão para "Outros campos" */

  tela?: Tela;
  /**
   * tabela de log: na Tela, linha do tempo com todas as linhas do mesmo grupo (ex.: mesma
   * parcela), em ordem de data/hora, mostrando o que mudou de uma operação para a outra
   */
  historico?: HistoricoTela;
};

const SIM_NAO = { S: "Sim", N: "Não" };

/** Tabelas de cadastro com perfil mínimo: [id/tabela, nome, coluna-chave]. */
const CADASTROS_SIMPLES: [string, string, string][] = [
  ["CADOPE", "Cadastro de operadores", "OPE_CODOPE"],
  ["CADEMP", "Cadastro de empresas", "EMP_CODEMP"],
  ["CADTRA", "Cadastro de transportadoras", "TRA_CODTRA"],
  ["CADCND", "Condições de pagamento", "CND_CODIGO"],
  ["CADFPG", "Formas de pagamento", "FPG_CODIGO"],
  ["CADFIN", "Financeiras", "FIN_CODIGO"],
  ["CADDIV", "Divisões", "DIV_CODDIV"],
  ["CADCID", "Cidades", "CID_CODCID"],
];

/* Rótulos da FATGOR: ponto de partida a revisar pela equipe. O nome técnico da
   coluna aparece ao lado de cada rótulo na Tela. */
const TELA_FATGOR: Tela = {
  titulo: "Pedido",
  etapas: [
    { rotulo: "Entrada", coluna: "FGO_DTAENT", detalhes: [{ coluna: "FGO_DTAENT", rotulo: "Em", hora: "FGO_HORENT" }] },
    {
      rotulo: "Liberado",
      coluna: "FGO_LIBERA",
      feito: ["1", "S"],
      detalhes: [
        { coluna: "FGO_DTALIB", rotulo: "Em", hora: "FGO_HORLIB" },
        { coluna: "FGO_OPELIB", rotulo: "Operador" },
      ],
    },
    {
      rotulo: "Faturado",
      coluna: "FGO_JAFATU",
      feito: ["1", "S"],
      detalhes: [
        { coluna: "FGO_NUMFAT", rotulo: "NF" },
        { coluna: "FGO_DTAFAT", rotulo: "Em" },
      ],
    },
    {
      rotulo: "Entrega",
      coluna: "FGO_DTENTR",
      detalhes: [
        { coluna: "FGO_DTENTR", rotulo: "Em" },
        { coluna: "FGO_PREVIS", rotulo: "Previsão" },
      ],
    },
  ],
  subtitulo: [
    { coluna: "FGO_CODEMP", rotulo: "Empresa" },
    { coluna: "FGO_ESPDOC", rotulo: "Espécie" },
    { coluna: "FGO_CODCLI", rotulo: "Cliente" },
    { coluna: "FGO_DTAENT", rotulo: "Entrada", hora: "FGO_HORENT" },
    { coluna: "FGO_ORIGEM", rotulo: "Origem" },
  ],
  status: [
    { coluna: "FGO_JAFATU", rotulo: "Já faturado" },
    { coluna: "FGO_PEDSIT", rotulo: "Situação" },
    { coluna: "FGO_CORTPD", rotulo: "Corte", valores: { S: { texto: "Sim", cor: "amarelo" }, N: { texto: "Não", cor: "cinza" } } },
  ],
  indicadores: [
    {
      coluna: "FGO_LIBERA",
      rotulo: "Liberação",
      detalhes: [
        { coluna: "FGO_OPELIB", rotulo: "Operador" },
        { coluna: "FGO_DTALIB", rotulo: "Em", hora: "FGO_HORLIB" },
        { coluna: "FGO_MOTLIB", rotulo: "Motivo" },
      ],
    },
    {
      coluna: "FGO_LIBCOM",
      rotulo: "Liberação comercial",
      detalhes: [
        { coluna: "FGO_OPELIC", rotulo: "Operador" },
        { coluna: "FGO_DTALIC", rotulo: "Em", hora: "FGO_HORLIC" },
      ],
    },
    // só aparece quando o pedido foi baixado
    { coluna: "FGO_MOTBAI", rotulo: "Motivo da baixa", cor: "amarelo", ocultarVazio: true, largo: true },
  ],
  destaques: [
    { coluna: "FGO_VLRCON", rotulo: "Valor contábil", formato: "moeda" },
    { coluna: "FGO_TOTPRO", rotulo: "Total de produtos", formato: "moeda" },
    { coluna: "FGO_VALFAT", rotulo: "Valor faturado", formato: "moeda" },
    { coluna: "FGO_TOTICM", rotulo: "ICMS", formato: "moeda" },
    { coluna: "FGO_TOTFRE", rotulo: "Frete", formato: "moeda" },
  ],
  secoes: [
    {
      titulo: "Identificação",
      campos: [
        { coluna: "FGO_NUMDOC", rotulo: "Nº documento" },
        { coluna: "AUTOINCREM", rotulo: "Sequência (AUTOINCREM)" },
        { coluna: "FGO_CODEMP", rotulo: "Empresa" },
        { coluna: "FGO_ESPDOC", rotulo: "Espécie" },
        { coluna: "FGO_SERIE_", rotulo: "Série" },
        { coluna: "FGO_DTAENT", rotulo: "Entrada", hora: "FGO_HORENT" },
        { coluna: "FGO_NUMPOK", rotulo: "Nº pedido HUB" },
        { coluna: "FGO_TIPPED", rotulo: "Tipo de pedido" },
        { coluna: "FGO_TIPOPE", rotulo: "Tipo de operação" },
        { coluna: "FGO_TABPRE", rotulo: "Tabela de preço" },
        { coluna: "FGO_ORIGEM", rotulo: "Origem" },
      ],
    },
    {
      titulo: "Cliente e vendedor",
      campos: [
        { coluna: "FGO_CODCLI", rotulo: "Cliente" },
        { coluna: "FGO_CGCCPF", rotulo: "CPF/CNPJ" },
        { coluna: "FGO_ESTADO", rotulo: "UF" },
        { coluna: "FGO_CODVEN", rotulo: "Vendedor" },
        { coluna: "FGO_CODTRA", rotulo: "Transportadora" },
        { coluna: "FGO_CODDIG", rotulo: "Digitador" },
      ],
    },
    {
      titulo: "Consumidor",
      campos: [
        { coluna: "FGO_NOMCON", rotulo: "Nome", largo: true },
        { coluna: "FGO_CGCCON", rotulo: "CPF/CNPJ" },
        { coluna: "FGO_IESCON", rotulo: "Inscrição estadual" },
        { coluna: "FGO_ENDCON", rotulo: "Endereço", largo: true },
        { coluna: "FGO_BAICON", rotulo: "Bairro" },
        { coluna: "FGO_CIDCON", rotulo: "Cidade" },
        { coluna: "FGO_ESTCON", rotulo: "UF" },
        { coluna: "FGO_CEPCON", rotulo: "CEP" },
        { coluna: "FGO_TELCON", rotulo: "Telefone" },
        { coluna: "FGO_EMLCON", rotulo: "E-mail", largo: true },
      ],
    },
    {
      titulo: "Valores",
      campos: [
        { coluna: "FGO_VLRCON", rotulo: "Valor contábil", formato: "moeda" },
        { coluna: "FGO_TOTPRO", rotulo: "Total de produtos", formato: "moeda" },
        { coluna: "FGO_TOTSER", rotulo: "Total de serviços", formato: "moeda" },
        { coluna: "FGO_TOTFRE", rotulo: "Frete", formato: "moeda" },
        { coluna: "FGO_SEGURO", rotulo: "Seguro", formato: "moeda" },
        { coluna: "FGO_DESACE", rotulo: "Despesas acessórias", formato: "moeda" },
        { coluna: "FGO_DESESP", rotulo: "Desconto especial", formato: "moeda" },
        { coluna: "FGO_DESCON", rotulo: "Desconto", formato: "moeda" },
        { coluna: "FGO_PORDES", rotulo: "% desconto", formato: "percentual" },
        { coluna: "FGO_DESFIN", rotulo: "Desconto financeiro", formato: "moeda" },
        { coluna: "FGO_TOTCUS", rotulo: "Custo total", formato: "moeda" },
        { coluna: "FGO_TOTMED", rotulo: "Custo médio", formato: "moeda" },
        { coluna: "FGO_MARGEM", rotulo: "Margem" },
      ],
    },
    {
      titulo: "Impostos",
      campos: [
        { coluna: "FGO_BASICM", rotulo: "Base ICMS", formato: "moeda" },
        { coluna: "FGO_ALQICM", rotulo: "Alíquota ICMS", formato: "percentual" },
        { coluna: "FGO_TOTICM", rotulo: "Valor ICMS", formato: "moeda" },
        { coluna: "FGO_BASIPI", rotulo: "Base IPI", formato: "moeda" },
        { coluna: "FGO_ALQIPI", rotulo: "Alíquota IPI", formato: "percentual" },
        { coluna: "FGO_TOTIPI", rotulo: "Valor IPI", formato: "moeda" },
        { coluna: "FGO_BASRET", rotulo: "Base ST", formato: "moeda" },
        { coluna: "FGO_ALQRET", rotulo: "Alíquota ST", formato: "percentual" },
        { coluna: "FGO_TOTRET", rotulo: "Valor ST", formato: "moeda" },
        { coluna: "FGO_BASSIM", rotulo: "Base Simples", formato: "moeda" },
        { coluna: "FGO_PERISS", rotulo: "% ISS", formato: "percentual" },
        { coluna: "FGO_VALISS", rotulo: "Valor ISS", formato: "moeda" },
      ],
    },
    {
      titulo: "Pagamento",
      campos: [
        { coluna: "FGO_CONPAG", rotulo: "Condição de pagamento" },
        { coluna: "FGO_CODCND", rotulo: "Condição" },
        { coluna: "FGO_CODFPG", rotulo: "Forma de pagamento" },
        { coluna: "FGO_CODFIN", rotulo: "Financeira" },
        { coluna: "FGO_QTDPAR", rotulo: "Parcelas" },
        { coluna: "FGO_VPGANT", rotulo: "Pagamento antecipado", formato: "moeda" },
        ...Array.from({ length: 12 }, (_, k) => ({
          coluna: `FGO_VPAR${String(k + 1).padStart(2, "0")}`,
          rotulo: `Parcela ${k + 1}`,
          formato: "moeda" as const,
        })),
      ],
    },
    {
      titulo: "Faturamento",
      campos: [
        { coluna: "FGO_JAFATU", rotulo: "Já faturado" },
        { coluna: "FGO_TIPFAT", rotulo: "Tipo" },
        { coluna: "FGO_NUMFAT", rotulo: "Nº fatura / NF" },
        { coluna: "FGO_DTAFAT", rotulo: "Data" },
        { coluna: "FGO_VALFAT", rotulo: "Valor faturado", formato: "moeda" },
        { coluna: "FGO_VENFAT", rotulo: "Vendedor (faturamento)" },
        { coluna: "FGO_CNDFAT", rotulo: "Condição (faturamento)" },
        { coluna: "FGO_EMPFAT", rotulo: "Empresa de faturamento" },
        { coluna: "FGO_ENTFAT", rotulo: "Entrega na fatura" },
        { coluna: "FGO_FATNOT", rotulo: "Fatura / nota" },
      ],
    },
    {
      titulo: "Liberação",
      campos: [
        { coluna: "FGO_LIBERA", rotulo: "Liberação" },
        { coluna: "FGO_OPELIB", rotulo: "Operador" },
        { coluna: "FGO_DIGLIB", rotulo: "Digitador" },
        { coluna: "FGO_DTALIB", rotulo: "Data", hora: "FGO_HORLIB" },
        { coluna: "FGO_OBSL01", rotulo: "Observação 1", largo: true },
        { coluna: "FGO_OBSL02", rotulo: "Observação 2", largo: true },
        { coluna: "FGO_LIBCOM", rotulo: "Liberação comercial" },
        { coluna: "FGO_MOTLIB", rotulo: "Motivo" },
        { coluna: "FGO_OPELIC", rotulo: "Operador (comercial)" },
        { coluna: "FGO_DIGLIC", rotulo: "Digitador (comercial)" },
        { coluna: "FGO_DTALIC", rotulo: "Data (comercial)", hora: "FGO_HORLIC" },
        { coluna: "FGO_OBSLC1", rotulo: "Observação comercial 1", largo: true },
        { coluna: "FGO_OBSLC2", rotulo: "Observação comercial 2", largo: true },
      ],
    },
    {
      titulo: "Entrega e transporte",
      campos: [
        { coluna: "FGO_TIPFRE", rotulo: "Tipo de frete" },
        { coluna: "FGO_PRAENT", rotulo: "Prazo de entrega" },
        { coluna: "FGO_DTENTR", rotulo: "Data de entrega" },
        { coluna: "FGO_PREVIS", rotulo: "Previsão", hora: "FGO_HPREVI" },
        { coluna: "FGO_PESBRU", rotulo: "Peso bruto" },
        { coluna: "FGO_PESLIQ", rotulo: "Peso líquido" },
        { coluna: "FGO_VOLUME", rotulo: "Volumes" },
        { coluna: "FGO_ESPECI", rotulo: "Espécie (volumes)" },
        { coluna: "FGO_MARCA_", rotulo: "Marca" },
        { coluna: "FGO_ENTFUT", rotulo: "Entrega futura", valores: SIM_NAO },
        { coluna: "FGO_ENT_CD", rotulo: "Entrega pelo CD", valores: SIM_NAO },
        { coluna: "FGO_ENDETR", rotulo: "Endereço de entrega", largo: true },
        { coluna: "FGO_BAIETR", rotulo: "Bairro" },
        { coluna: "FGO_CIDETR", rotulo: "Cidade" },
        { coluna: "FGO_ESTETR", rotulo: "UF" },
        { coluna: "FGO_CEPETR", rotulo: "CEP" },
        { coluna: "FGO_DTAETR", rotulo: "Data (entrega)", hora: "FGO_HORETR" },
      ],
    },
    {
      titulo: "Romaneio",
      campos: [
        { coluna: "FGO_NUMROM", rotulo: "Nº romaneio" },
        { coluna: "FGO_DTAROM", rotulo: "Data", hora: "FGO_HORROM" },
        { coluna: "FGO_OPEROM", rotulo: "Operador" },
        { coluna: "FGO_VALROM", rotulo: "Valor", formato: "moeda" },
        { coluna: "FGO_EMPROM", rotulo: "Empresa" },
        { coluna: "FGO_ROMIMP", rotulo: "Impresso", valores: SIM_NAO },
      ],
    },
    {
      titulo: "Mensagens e observações",
      campos: [
        { coluna: "FGO_MOTBAI", rotulo: "Motivo da baixa", largo: true },
        { coluna: "FGO_MEN001", rotulo: "Mensagem 1", largo: true },
        { coluna: "FGO_MEN002", rotulo: "Mensagem 2", largo: true },
        { coluna: "FGO_MENEXP", rotulo: "Mensagem expedição 1", largo: true },
        { coluna: "FGO_MENEX2", rotulo: "Mensagem expedição 2", largo: true },
        { coluna: "FGO_MENEX3", rotulo: "Mensagem expedição 3", largo: true },
        { coluna: "FGO_MENEX4", rotulo: "Mensagem expedição 4", largo: true },
      ],
    },
    {
      titulo: "Situação e controle",
      campos: [
        { coluna: "FGO_PEDSIT", rotulo: "Situação do pedido" },
        { coluna: "FGO_FATSIT", rotulo: "Situação do faturamento" },
        { coluna: "FGO_FPGSIT", rotulo: "Situação do pagamento" },
        { coluna: "FGO_STASIT", rotulo: "Status" },
        { coluna: "FGO_ULTALT", rotulo: "Última alteração" },
        { coluna: "FGO_DTAORI", rotulo: "Data original" },
        { coluna: "FGO_NTRAVA", rotulo: "Não travar" },
      ],
    },
  ],
};


/* Rótulos da FATDOR: ponto de partida. Colunas que não vierem no resultado são
   ignoradas; as não citadas vão para "Outros campos". */
const TELA_FATDOR: Tela = {
  titulo: "Item",
  subtitulo: [
    { coluna: "FDO_NUMDOC", rotulo: "Pedido" },
    { coluna: "FDO_CODEMP", rotulo: "Empresa" },
    { coluna: "FDO_CODCLI", rotulo: "Cliente" },
    { coluna: "FDO_CODVEN", rotulo: "Vendedor" },
  ],
  destaques: [
    { coluna: "FDO_QTDITE", rotulo: "Quantidade" },
    { coluna: "FDO_UNITAR", rotulo: "Valor unitário", formato: "moeda" },
    { coluna: "FDO_TOTITE", rotulo: "Total do item", formato: "moeda" },
  ],
  secoes: [
    {
      titulo: "Item",
      campos: [
        { coluna: "FDO_CODITE", rotulo: "Código do item" },
        { coluna: "FDO_CODMAR", rotulo: "Marca" },
        { coluna: "FDO_CODDIV", rotulo: "Divisão" },
        { coluna: "FDO_NUMLOT", rotulo: "Lote" },
        { coluna: "FDO_QTDITE", rotulo: "Quantidade" },
        { coluna: "FDO_UNITAR", rotulo: "Valor unitário", formato: "moeda" },
        { coluna: "FDO_TOTITE", rotulo: "Total do item", formato: "moeda" },
      ],
    },
    {
      titulo: "Pedido",
      campos: [
        { coluna: "FDO_SEQGER", rotulo: "Pedido (AUTOINCREM da FATGOR)" },
        { coluna: "FDO_NUMDOC", rotulo: "Nº documento" },
        { coluna: "FDO_CODEMP", rotulo: "Empresa" },
        { coluna: "FDO_CODCLI", rotulo: "Cliente" },
        { coluna: "FDO_CODVEN", rotulo: "Vendedor" },
        { coluna: "AUTOINCREM", rotulo: "Sequência do item (AUTOINCREM)" },
      ],
    },
  ],
};

/* Rótulos da CADITE: ponto de partida a revisar pela equipe. Colunas não citadas
   (tabela nutricional, fiscais específicas etc.) vão para "Outros campos".
   O cadastro é único para todas as empresas: ITE_CODITE sozinho identifica o item. */
// Estrutura de produto (KIT): a árvore completa fica na visão Estrutura
const TELA_GERMAT: Tela = {
  titulo: "KIT",
  subtitulo: [
    { coluna: "GMT_CODEMP", rotulo: "Empresa" },
    { coluna: "GMT_TIPQTD", rotulo: "Tipo de quantidade" },
  ],
  secoes: [
    {
      titulo: "Estrutura",
      campos: [
        { coluna: "GMT_CODITE", rotulo: "Código do KIT" },
        { coluna: "GMT_CODEMP", rotulo: "Empresa" },
        { coluna: "GMT_REFERE", rotulo: "Referência" },
        { coluna: "GMT_TIPQTD", rotulo: "Tipo de quantidade" },
        { coluna: "GMT_QTDETI", rotulo: "Qtd. de etiquetas" },
        { coluna: "GMT_ULTALT", rotulo: "Última alteração" },
        { coluna: "AUTOINCREM", rotulo: "Sequência (liga com DMT_SEQGER)" },
      ],
    },
  ],
};

const TELA_DETMAT: Tela = {
  titulo: "Componente",
  subtitulo: [
    { coluna: "DMT_QTDITE", rotulo: "Quantidade por KIT" },
    { coluna: "DMT_SEQGER", rotulo: "Estrutura" },
  ],
  destaques: [
    { coluna: "DMT_QTDITE", rotulo: "Quantidade por KIT" },
    { coluna: "DMT_CUSITE", rotulo: "Custo gravado", formato: "moeda" },
  ],
  secoes: [
    {
      titulo: "Componente",
      campos: [
        { coluna: "DMT_ITESUB", rotulo: "Código do componente" },
        { coluna: "DMT_SEQUEN", rotulo: "Sequência" },
        { coluna: "DMT_REFERE", rotulo: "Referência" },
        { coluna: "DMT_QTDITE", rotulo: "Quantidade por KIT" },
        { coluna: "DMT_CUSITE", rotulo: "Custo gravado", formato: "moeda" },
        { coluna: "DMT_PRESUB", rotulo: "DMT_PRESUB" },
        { coluna: "DMT_CODEMP", rotulo: "Empresa" },
      ],
    },
  ],
};

const TELA_ITEGER: Tela = {
  titulo: "Item",
  subtitulo: [{ coluna: "ITE_CODEMP", rotulo: "Empresa" }],
  destaques: [
    { coluna: "ITE_SALDOS", rotulo: "Saldo" },
    { coluna: "ITE_PRECUS", rotulo: "Custo", formato: "moeda" },
    { coluna: "ITE_PREULT", rotulo: "Última compra", formato: "moeda" },
    { coluna: "ITE_PRECOM", rotulo: "Preço de compra", formato: "moeda" },
    { coluna: "ITE_PREVE1", rotulo: "Preço de venda 1", formato: "moeda" },
  ],
  secoes: [
    {
      titulo: "Estoque",
      campos: [
        { coluna: "ITE_SALDOS", rotulo: "Saldo" },
        { coluna: "ITE_ESTMIN", rotulo: "Estoque mínimo" },
        { coluna: "ITE_ESTMAX", rotulo: "Estoque máximo" },
        { coluna: "ITE_LOCFIS", rotulo: "Localização física" },
      ],
    },
    {
      titulo: "Custos e preços",
      campos: [
        { coluna: "ITE_PRECUS", rotulo: "Custo", formato: "moeda" },
        { coluna: "ITE_PREULT", rotulo: "Preço da última compra", formato: "moeda" },
        { coluna: "ITE_DTAULT", rotulo: "Data da última compra" },
        { coluna: "ITE_PRECOM", rotulo: "Preço de compra", formato: "moeda" },
        { coluna: "ITE_PREMED", rotulo: "Preço médio", formato: "moeda" },
        { coluna: "ITE_PREVE1", rotulo: "Preço de venda 1", formato: "moeda" },
        { coluna: "ITE_PREVE2", rotulo: "Preço de venda 2", formato: "moeda" },
      ],
    },
  ],
};

const TELA_CADITE: Tela = {
  titulo: "Item",
  subtitulo: [
    { coluna: "ITE_DESITE", rotulo: "Descrição" },
    { coluna: "ITE_CODGRU", rotulo: "Grupo" },
    { coluna: "ITE_CODMAR", rotulo: "Marca" },
    { coluna: "MAR_DESMAR", rotulo: "Nome da marca" },
  ],
  secoes: [
    {
      titulo: "Identificação",
      campos: [
        { coluna: "ITE_CODITE", rotulo: "Código do item" },
        { coluna: "ITE_DESITE", rotulo: "Descrição", largo: true },
        { coluna: "ITE_DESSIM", rotulo: "Descrição simplificada" },
        { coluna: "ITE_DESFAB", rotulo: "Descrição do fabricante" },
        { coluna: "ITE_CODEMP", rotulo: "Empresa do cadastro" },
        { coluna: "ITE_CODGRU", rotulo: "Grupo" },
        { coluna: "ITE_CODMAR", rotulo: "Marca" },
        { coluna: "MAR_DESMAR", rotulo: "Nome da marca (CADMAR)" },
        { coluna: "ITE_CODUNI", rotulo: "Unidade" },
        { coluna: "ITE_CODSIM", rotulo: "Código do similar" },
        { coluna: "AUTOINCREM", rotulo: "Sequência (AUTOINCREM)" },
      ],
    },
    {
      titulo: "Códigos e referências",
      campos: [
        { coluna: "ITE_REFERE", rotulo: "Referência" },
        { coluna: "ITE_CODFAB", rotulo: "Código do fabricante" },
        { coluna: "ITE_CODBAR", rotulo: "Código de barras" },
        { coluna: "ITE_BARRAS", rotulo: "Códigos de barras", largo: true },
        { coluna: "ITE_FABRIC", rotulo: "Códigos do fabricante", largo: true },
        { coluna: "ITE_CODFOR", rotulo: "Fornecedor" },
      ],
    },
    {
      titulo: "Fiscal",
      campos: [
        { coluna: "ITE_CLAIPI", rotulo: "NCM" },
        { coluna: "ITE_CDCEST", rotulo: "CEST" },
        { coluna: "ITE_CSTORI", rotulo: "Origem (CST)" },
        { coluna: "ITE_INCPIS", rotulo: "Incide PIS/COFINS", valores: SIM_NAO },
        { coluna: "ITE_CODABF", rotulo: "Abrangência fiscal" },
      ],
    },
    {
      titulo: "Embalagem e venda",
      campos: [
        { coluna: "ITE_PESOIT", rotulo: "Peso" },
        { coluna: "ITE_PESLIQ", rotulo: "Peso líquido" },
        // medidas da DESSIT: vêm da aba da DESSIT ligada (colunasLigadas) ou copiadas no JOIN do produto
        { coluna: "ITE_EXPALT", rotulo: "Altura (DESSIT)" },
        { coluna: "ITE_EXPLAR", rotulo: "Largura (DESSIT)" },
        { coluna: "ITE_EXPPRO", rotulo: "Profundidade (DESSIT)" },
        { coluna: "ITE_EMBALA", rotulo: "Embalagem" },
        { coluna: "ITE_QTDEMB", rotulo: "Quantidade na embalagem" },
        { coluna: "ITE_MLTCOM", rotulo: "Múltiplo de compra" },
        { coluna: "ITE_MLTVEN", rotulo: "Múltiplo de venda" },
        { coluna: "ITE_TMPGAR", rotulo: "Tempo de garantia" },
        { coluna: "ITE_APLICA", rotulo: "Aplicação", largo: true },
      ],
    },
    {
      titulo: "Controle",
      campos: [
        { coluna: "ITE_DTACAD", rotulo: "Cadastro" },
        { coluna: "ITE_ULTALT", rotulo: "Última alteração", hora: "ITE_HULALT" },
        { coluna: "ITE_DTAINA", rotulo: "Inativação" },
        { coluna: "ITE_CODOPE", rotulo: "Operador" },
        { coluna: "ITE_CODDEP", rotulo: "Departamento" },
        { coluna: "ITE_PESQUI", rotulo: "Texto de pesquisa", largo: true },
      ],
    },
  ],
};

/* DESSIT: dados do item para o site (medidas, imagem, descrição); o peso fica na CADITE.ITE_PESLIQ. */
const TELA_DESSIT: Tela = {
  titulo: "Dados do item para o site",
  subtitulo: [
    { coluna: "ITE_NOMITE", rotulo: "Nome" },
    { coluna: "ITE_DESTAQ", rotulo: "Destaque" },
  ],
  secoes: [
    {
      titulo: "Identificação",
      campos: [
        { coluna: "ITE_CODITE", rotulo: "Código do item" },
        { coluna: "ITE_NOMITE", rotulo: "Nome", largo: true },
        { coluna: "ITE_CODCAT", rotulo: "Categoria" },
        { coluna: "ITE_DESTAQ", rotulo: "Destaque", valores: SIM_NAO },
        { coluna: "ITE_ATZPRE", rotulo: "Atualiza preço", valores: SIM_NAO },
        { coluna: "ITE_CRODOC", rotulo: "CRODOC", valores: SIM_NAO },
        { coluna: "ITE_DESSIT", rotulo: "ITE_DESSIT" },
      ],
    },
    {
      titulo: "Medidas",
      campos: [
        { coluna: "ITE_EXPALT", rotulo: "Altura" },
        { coluna: "ITE_EXPLAR", rotulo: "Largura" },
        { coluna: "ITE_EXPPRO", rotulo: "Profundidade" },
      ],
    },
    {
      titulo: "Conteúdo",
      campos: [
        { coluna: "ITE_URLIMG", rotulo: "Imagem (URL)", largo: true },
        { coluna: "ITE_DESITE", rotulo: "Descrição", largo: true },
        { coluna: "ITE_APLITE", rotulo: "Aplicação", largo: true },
        { coluna: "ITE_DADTEC", rotulo: "Dados técnicos", largo: true },
        { coluna: "ITE_INCLUS", rotulo: "Itens inclusos", largo: true },
      ],
    },
  ],
};

/* HUBCIT_LOGPED (banco do Autcom): JSON do pedido recebido do HUB; os dados principais saem do LOG_JSON. */
/* Log de atualização de anúncios do HUB (atualizacao_marketplaces_log) */
const DADOS_ENVIADOS = (json: string, rotulo: string, extra: Partial<CampoTela> = {}): CampoTela => ({ coluna: "dados_cadatrais", json, rotulo, ...extra });
const TELA_HUB_LOG_MARKETPLACES: Tela = {
  titulo: "Anúncio",
  etapas: [
    { rotulo: "Evento", coluna: "evento_data", detalhes: [{ coluna: "evento_tipo", rotulo: "Tipo" }] },
    { rotulo: "Enviado com sucesso", coluna: "evento_status", feito: ["Sucesso"] },
    { rotulo: "Resolvido", coluna: "resolvido", feito: ["1"], detalhes: [{ coluna: "resolvido_data", rotulo: "Em" }, { coluna: "resolvido_usuario_id", rotulo: "Usuário" }] },
  ],
  subtitulo: [
    { coluna: "id_empresa", rotulo: "Domínio" },
    { coluna: "marketplace", rotulo: "Marketplace" },
    { coluna: "marketplace_type", rotulo: "Tipo do marketplace" },
    { coluna: "produto_codigo_externo", rotulo: "Código externo" },
    { coluna: "evento_data", rotulo: "Evento" },
  ],
  status: [
    {
      coluna: "evento_status",
      rotulo: "Status",
      valores: { Sucesso: { texto: "Sucesso", cor: "verde" }, Erro: { texto: "Erro", cor: "vermelho" } },
    },
    { coluna: "evento_tipo", rotulo: "Tipo" },
    {
      coluna: "resolvido",
      rotulo: "Resolvido",
      valores: { "0": { texto: "Não", cor: "amarelo" }, "1": { texto: "Sim", cor: "verde" } },
    },
  ],
  destaques: [
    { coluna: "preco", rotulo: "Preço enviado", formato: "moeda" },
    { coluna: "estoque", rotulo: "Estoque enviado" },
    { coluna: "estoque_real", rotulo: "Estoque real" },
    { coluna: "estoque_minimo", rotulo: "Estoque mínimo" },
  ],
  secoes: [
    {
      titulo: "Registro",
      campos: [
        { coluna: "id", rotulo: "ID" },
        { coluna: "id_empresa", rotulo: "Domínio (id_empresa)" },
        { coluna: "marketplace_type", rotulo: "Tipo do marketplace" },
        { coluna: "marketplace", rotulo: "Marketplace" },
        { coluna: "produto_codigo_externo", rotulo: "Código externo (item)" },
        { coluna: "produto_id_marketplace", rotulo: "Anúncio no marketplace" },
        { coluna: "promocoes_id", rotulo: "Promoção" },
      ],
    },
    {
      titulo: "Evento",
      campos: [
        { coluna: "evento_data", rotulo: "Data" },
        { coluna: "evento_tipo", rotulo: "Tipo" },
        { coluna: "evento_status", rotulo: "Status" },
        { coluna: "evento_status_adicional", rotulo: "Retorno", largo: true },
        { coluna: "evento_status_adicional_traduzido", rotulo: "Retorno traduzido", largo: true },
        { coluna: "resolvido", rotulo: "Resolvido", valores: { "0": "Não", "1": "Sim" } },
        { coluna: "resolvido_data", rotulo: "Resolvido em" },
        { coluna: "resolvido_usuario_id", rotulo: "Resolvido por (usuário)" },
      ],
    },
    {
      titulo: "Dados enviados (JSON)",
      campos: [
        DADOS_ENVIADOS("available_quantity", "Quantidade disponível"),
        DADOS_ENVIADOS("locations.*.store_id", "Depósito (store_id)"),
        DADOS_ENVIADOS("locations.*.network_node_id", "Network node"),
        DADOS_ENVIADOS("locations.*.type", "Tipo do depósito"),
        DADOS_ENVIADOS("locations.*.quantity", "Quantidade por depósito"),
        { coluna: "dados_cadatrais", rotulo: "Conteúdo", largo: true },
      ],
    },
  ],
};

const LOG_JSON = (json: string, rotulo: string, extra: Partial<CampoTela> = {}): CampoTela => ({ coluna: "LOG_JSON", json, rotulo, ...extra });
const VERDADEIRO_FALSO = { true: "Sim", false: "Não" };
const TELA_HUBCIT_LOGPED: Tela = {
  titulo: "Log do pedido",
  subtitulo: [
    { coluna: "LOG_DTAENT", rotulo: "Entrada" },
    LOG_JSON("domain", "Domínio"),
    LOG_JSON("origin", "Origem"),
    { coluna: "LOG_CODEMP", rotulo: "Empresa" },
  ],
  status: [
    {
      coluna: "LOG_VERIFICADO",
      rotulo: "Verificado",
      valores: { S: { texto: "Sim (S)", cor: "verde" }, N: { texto: "Não (N)", cor: "amarelo" } },
    },
  ],
  destaques: [
    { coluna: "LOG_VLRCON", rotulo: "Valor do pedido", formato: "moeda" },
    { coluna: "LOG_TOTPRO", rotulo: "Total dos produtos", formato: "moeda" },
    LOG_JSON("totalReceivable", "A receber (JSON)", { formato: "moeda" }),
  ],
  secoes: [
    {
      titulo: "Registro",
      campos: [
        { coluna: "ID", rotulo: "ID" },
        { coluna: "LOG_PEDIDO", rotulo: "Pedido (NUMPOK)" },
        { coluna: "LOG_DTAENT", rotulo: "Entrada" },
        { coluna: "LOG_VERIFICADO", rotulo: "Verificado", valores: SIM_NAO },
        { coluna: "LOG_CODEMP", rotulo: "Empresa" },
        { coluna: "LOG_VLRCON", rotulo: "Valor do pedido", formato: "moeda" },
        { coluna: "LOG_TOTPRO", rotulo: "Total dos produtos", formato: "moeda" },
      ],
    },
    {
      titulo: "Pedido no marketplace (JSON)",
      campos: [
        LOG_JSON("domain", "Domínio"),
        LOG_JSON("marketplaceOrderCode", "Pedido no marketplace"),
        LOG_JSON("packId", "Pack"),
        LOG_JSON("origin", "Origem"),
        LOG_JSON("status", "Status"),
        LOG_JSON("createdDate", "Criado em"),
        LOG_JSON("deliveryMode", "Modo de entrega"),
        LOG_JSON("isFulfillment", "Fulfillment", { valores: VERDADEIRO_FALSO }),
        LOG_JSON("observation", "Observação"),
        LOG_JSON("integrated", "Integrado"),
        LOG_JSON("nfKey", "Chave da NF-e", { formato: "chaveAcesso", largo: true }),
        LOG_JSON("errorMessage", "Mensagem de erro", { largo: true }),
      ],
    },
    {
      titulo: "Produtos (JSON)",
      campos: [
        LOG_JSON("products.*.externalCode", "Código do item"),
        LOG_JSON("products.*.quantity", "Quantidade"),
        LOG_JSON("products.*.totalUnitPrice", "Preço unitário", { formato: "moeda" }),
        LOG_JSON("products.*.saleFee", "Tarifa de venda", { formato: "moeda" }),
        LOG_JSON("products.*.advertisementType", "Tipo do anúncio"),
        LOG_JSON("products.*.marketplaceCode", "Anúncio"),
        LOG_JSON("products.*.name", "Nome", { largo: true }),
      ],
    },
    {
      titulo: "Valores (JSON)",
      campos: [
        LOG_JSON("totalProductsPrice", "Produtos", { formato: "moeda" }),
        LOG_JSON("totalFreightPrice", "Frete", { formato: "moeda" }),
        LOG_JSON("totalFreightPriceDebit", "Débito de frete", { formato: "moeda" }),
        LOG_JSON("totalDiscountPrice", "Desconto", { formato: "moeda" }),
        LOG_JSON("totalMarketplaceDiscount", "Desconto do marketplace", { formato: "moeda" }),
        LOG_JSON("totalTax", "Impostos", { formato: "moeda" }),
        LOG_JSON("totalPrice", "Total", { formato: "moeda" }),
        LOG_JSON("totalReceivable", "A receber", { formato: "moeda" }),
        LOG_JSON("payment.paymentType", "Pagamento"),
        LOG_JSON("payment.installmentCount", "Parcelas"),
        LOG_JSON("payment.totalValue", "Valor pago", { formato: "moeda" }),
      ],
    },
    {
      titulo: "Cliente (JSON)",
      campos: [
        LOG_JSON("customer.name", "Nome", { largo: true }),
        LOG_JSON("customer.cpf_Cnpj", "CPF/CNPJ"),
        LOG_JSON("customer.nickName", "Apelido"),
        LOG_JSON("customer.stateRegistration", "Inscrição estadual"),
        LOG_JSON("customer.email", "E-mail"),
        LOG_JSON("customer.city", "Cidade"),
        LOG_JSON("customer.state", "UF"),
      ],
    },
    {
      titulo: "Entrega (JSON)",
      campos: [
        LOG_JSON("shipping.shippingId", "Envio"),
        LOG_JSON("shipping.shippingType", "Tipo de envio"),
        LOG_JSON("shipping.deliveryProviderName", "Transportadora"),
        LOG_JSON("trackingCode", "Rastreio"),
        LOG_JSON("shipmentDueDate", "Prazo de envio"),
        LOG_JSON("estimatedDeliveryDate", "Previsão de entrega"),
        LOG_JSON("faturedAddress.receiverName", "Recebedor"),
        LOG_JSON("deliveryAddress.addressName", "Endereço", { largo: true }),
        LOG_JSON("deliveryAddress.number", "Número"),
        LOG_JSON("deliveryAddress.district", "Bairro"),
        LOG_JSON("deliveryAddress.city", "Cidade"),
        LOG_JSON("deliveryAddress.state", "UF"),
        LOG_JSON("deliveryAddress.zipCode", "CEP"),
      ],
    },
    // JSON inteiro: por último e fechado (clique para ver)
    { titulo: "JSON completo", campos: [{ coluna: "LOG_JSON", rotulo: "LOG_JSON", formato: "json", largo: true }], recolhida: true, noFim: true },
  ],
};

/* Status do HUB com cor (texto original entre parênteses); os demais aparecem como vierem. */
const STATUS_HUB_PEDIDO: StatusTela["valores"] = {
  paid: { texto: "Pago (paid)", cor: "verde" },
  CanceledOrder: { texto: "Cancelado (CanceledOrder)", cor: "vermelho" },
};
const STATUS_HUB_ITEM: StatusTela["valores"] = {
  paid: { texto: "Pago (paid)", cor: "verde" },
  cancelled: { texto: "Cancelado (cancelled)", cor: "vermelho" },
};

/* HUBCitel – tabela `pedidos` (banco do HUB). Rótulos: ponto de partida a revisar. */
const TELA_HUB_PEDIDOS: Tela = {
  titulo: "Pedido HUB",
  subtitulo: [
    { coluna: "dominio", rotulo: "Domínio" },
    { coluna: "origem_pedido", rotulo: "Origem" },
    { coluna: "canal", rotulo: "Canal" },
    { coluna: "data_pedido", rotulo: "Pedido em" },
  ],
  status: [
    {
      coluna: "status",
      rotulo: "Status",
      valores: STATUS_HUB_PEDIDO,
    },
    { coluna: "situacao", rotulo: "Situação" },
    { coluna: "sincronizado_marketplace", rotulo: "Sincronizado no marketplace", valores: { "1": { texto: "Sim", cor: "verde" }, "0": { texto: "Não", cor: "cinza" } } },
  ],
  destaques: [
    { coluna: "valor_total", rotulo: "Valor total", formato: "moeda" },
    { coluna: "valor_itens", rotulo: "Itens", formato: "moeda" },
    { coluna: "valor_frete", rotulo: "Frete", formato: "moeda" },
    { coluna: "valor_total_liquido_receber", rotulo: "Líquido a receber", formato: "moeda" },
  ],
  secoes: [
    {
      titulo: "Identificação",
      campos: [
        { coluna: "order_id", rotulo: "Order ID" },
        { coluna: "id_hub", rotulo: "ID no HUB" },
        { coluna: "dominio", rotulo: "Domínio" },
        { coluna: "order_id_marketplace", rotulo: "Order ID no marketplace" },
        { coluna: "pack_id", rotulo: "Pack ID" },
        { coluna: "shipping_id", rotulo: "Shipping ID" },
        { coluna: "id_cliente", rotulo: "Cliente" },
        { coluna: "tipo_pedido", rotulo: "Tipo de pedido" },
        { coluna: "origem_pedido", rotulo: "Origem do pedido" },
        { coluna: "origem_venda", rotulo: "Origem da venda" },
        { coluna: "canal", rotulo: "Canal" },
        { coluna: "status", rotulo: "Status" },
        { coluna: "situacao", rotulo: "Situação" },
        { coluna: "sincronizado_marketplace", rotulo: "Sincronizado no marketplace", valores: { "1": "Sim", "0": "Não" } },
      ],
    },
    {
      titulo: "Datas",
      campos: [
        { coluna: "data_pedido", rotulo: "Pedido" },
        { coluna: "data_aprovacao", rotulo: "Aprovação" },
        { coluna: "data_cadastro", rotulo: "Cadastro no HUB" },
        { coluna: "data_ultima_integracao", rotulo: "Última integração" },
        { coluna: "data_previsao_fat", rotulo: "Previsão de faturamento" },
        { coluna: "data_disponivel_envio", rotulo: "Disponível para envio" },
        { coluna: "data_limite_envio", rotulo: "Limite de envio" },
        { coluna: "data_estimada_entrega_inicio", rotulo: "Entrega estimada (início)" },
        { coluna: "data_estimada_entrega", rotulo: "Entrega estimada" },
      ],
    },
    {
      titulo: "Valores",
      campos: [
        { coluna: "valor_itens", rotulo: "Itens", formato: "moeda" },
        { coluna: "valor_frete", rotulo: "Frete", formato: "moeda" },
        { coluna: "valor_desconto", rotulo: "Desconto", formato: "moeda" },
        { coluna: "valor_taxa", rotulo: "Taxa", formato: "moeda" },
        { coluna: "valor_total", rotulo: "Total", formato: "moeda" },
        { coluna: "valor_total_liquido_receber", rotulo: "Líquido a receber", formato: "moeda" },
        { coluna: "valor_receber_debito", rotulo: "A receber (débito)", formato: "moeda" },
        { coluna: "valor_frete_debito", rotulo: "Frete (débito)", formato: "moeda" },
        { coluna: "custo_frete_flex", rotulo: "Custo do frete Flex", formato: "moeda" },
        { coluna: "desconto_marketplace", rotulo: "Desconto do marketplace", formato: "moeda" },
        { coluna: "desconto_frete_marketplace", rotulo: "Desconto de frete do marketplace", formato: "moeda" },
        { coluna: "desconto_promocoes", rotulo: "Desconto de promoções", formato: "moeda" },
        { coluna: "tipo_calculo", rotulo: "Tipo de cálculo" },
      ],
    },
    {
      titulo: "Envio e transporte",
      campos: [
        { coluna: "modo_entrega", rotulo: "Modo de entrega" },
        { coluna: "tipo_envio", rotulo: "Tipo de envio" },
        { coluna: "fulfillment", rotulo: "Fulfillment", valores: { "1": "Sim", "0": "Não" } },
        { coluna: "id_servico", rotulo: "ID do serviço" },
        { coluna: "nome_transportadora", rotulo: "Serviço / transportadora" },
        { coluna: "transportadora_nome", rotulo: "Transportadora" },
        { coluna: "cnpj_transportadora", rotulo: "CNPJ da transportadora" },
        { coluna: "id_marketplace_transportadora", rotulo: "ID da transportadora no marketplace" },
        { coluna: "tag_impressa", rotulo: "Etiqueta impressa", valores: { "1": "Sim", "0": "Não" } },
        { coluna: "coleta_endereco_id_marketplace", rotulo: "Coleta – endereço (marketplace)" },
        { coluna: "coleta_hora_id_marketplace", rotulo: "Coleta – horário (marketplace)" },
        { coluna: "deposito_marketplace_codigo", rotulo: "Depósito no marketplace" },
      ],
    },
    {
      titulo: "Endereço de entrega",
      campos: [
        { coluna: "endereco_entrega", rotulo: "Endereço", largo: true },
        { coluna: "numero_entrega", rotulo: "Número" },
        { coluna: "complemento_entrega", rotulo: "Complemento" },
        { coluna: "bairro_entrega", rotulo: "Bairro" },
        { coluna: "cidade_entrega", rotulo: "Cidade" },
        { coluna: "uf_entrega", rotulo: "UF" },
        { coluna: "cep_entrega", rotulo: "CEP" },
      ],
    },
    {
      titulo: "Observações",
      campos: [
        { coluna: "observacao", rotulo: "Observação", largo: true },
        { coluna: "observacao_complementar", rotulo: "Observação complementar", largo: true },
      ],
    },
  ],
};

/* HUBCitel – tabela `itens_pedidos`. */
const TELA_HUB_ITENS: Tela = {
  titulo: "Item do pedido HUB",
  subtitulo: [
    { coluna: "codigo_item", rotulo: "Item" },
    { coluna: "nome", rotulo: "Nome" },
    { coluna: "dominio", rotulo: "Domínio" },
    { coluna: "anuncio_id", rotulo: "Anúncio" },
  ],
  status: [
    { coluna: "order_status", rotulo: "Status no marketplace", valores: STATUS_HUB_ITEM },
    // vem só na busca de itens vendidos (copiado do cabeçalho)
    { coluna: "status_pedido", rotulo: "Status do pedido", valores: STATUS_HUB_PEDIDO },
  ],
  destaques: [
    { coluna: "quantidade", rotulo: "Quantidade" },
    { coluna: "valor_unitario", rotulo: "Valor unitário", formato: "moeda" },
    { coluna: "taxa_venda", rotulo: "Taxa de venda", formato: "moeda" },
  ],
  secoes: [
    {
      titulo: "Item",
      campos: [
        { coluna: "codigo_item", rotulo: "Código do item (SKU)" },
        { coluna: "nome", rotulo: "Nome", largo: true },
        { coluna: "ean", rotulo: "EAN" },
        { coluna: "quantidade", rotulo: "Quantidade" },
        { coluna: "valor_unitario", rotulo: "Valor unitário", formato: "moeda" },
        { coluna: "taxa_venda", rotulo: "Taxa de venda", formato: "moeda" },
        { coluna: "tabela_preco", rotulo: "Tabela de preço" },
        { coluna: "descricao_variacao", rotulo: "Variação", largo: true },
        { coluna: "variacao_id", rotulo: "ID da variação" },
      ],
    },
    {
      titulo: "Anúncio",
      campos: [
        { coluna: "anuncio_id", rotulo: "Anúncio" },
        { coluna: "tipo_anuncio", rotulo: "Tipo de anúncio" },
        { coluna: "loja_nome", rotulo: "Loja" },
        { coluna: "frete_gratis", rotulo: "Frete grátis", valores: { "1": "Sim", "0": "Não" } },
        { coluna: "publicidade", rotulo: "Publicidade" },
      ],
    },
    {
      titulo: "Pedido",
      campos: [
        { coluna: "order_id", rotulo: "Order ID" },
        { coluna: "dominio", rotulo: "Domínio" },
        { coluna: "order_origem", rotulo: "Pedido de origem (marketplace)" },
        { coluna: "order_status", rotulo: "Status no marketplace" },
        { coluna: "data_pedido", rotulo: "Data do pedido" },
        { coluna: "status_pedido", rotulo: "Status do pedido" },
        { coluna: "valor_total_pedido", rotulo: "Valor total do pedido", formato: "moeda" },
        { coluna: "id", rotulo: "ID do item" },
      ],
    },
    {
      titulo: "Tintométrico e depósito",
      campos: [
        { coluna: "md5_tintometrico", rotulo: "MD5 tintométrico" },
        { coluna: "sigla_tintometrico", rotulo: "Sigla tintométrico" },
        { coluna: "deposito_marketplace_codigo", rotulo: "Depósito no marketplace" },
        { coluna: "deposito_codigo", rotulo: "Depósito" },
      ],
    },
  ],
};

/** Buscas da tela "Nova consulta": monta o SELECT (ou o JOIN) a partir de um número. */
export type BuscaRapida = {
  id: string;
  /** grupo no menu do "Montar consulta" (ex.: "Autcom", "HUB") */
  grupo: string;
  rotulo: string;
  perfil: string;
  coluna: string;
  exemplo: string;
  /** acrescenta o prefixo do marketplace ao número digitado (SHML… → MLB_SHML…), ver lib/marketplace.ts */
  prefixarMarketplace?: boolean;
  /** tira o prefixo do marketplace do número digitado (MLB_SHML… → SHML…), ex.: order_id do HUBCitel */
  removerPrefixoMarketplace?: boolean;
  /** completa com zeros à esquerda os números digitados até este tamanho (ex.: 6136 → 000000006136 num varchar(12)) */
  completarZeros?: number;
  /** valores separados só por vírgula/ponto e vírgula/linha, não por espaço (ex.: nome de marca "MOTUL BRASIL") */
  separarSoPorVirgula?: boolean;
  /** junta números escritos em blocos com espaço (chave de acesso "3526 1205 …" como no DANFE) */
  juntarBlocosDeDigitos?: boolean;
  /** segundo campo, opcional, que entra no WHERE com AND (ex.: domínio do cliente no HUB) */
  /** `obrigatorio`: sem ele não gera SQL (ex.: tabela de log enorme, filtrada pelo índice da empresa) */
  filtroExtra?: { coluna: string; rotulo: string; exemplo: string; obrigatorio?: boolean };
  /**
   * consulta própria no lugar do JOIN pelas relações (ex.: "estrutura": KIT + componentes + cadastro e preços de cada um;
   * "logMarketplaces": log de atualização de anúncios do HUB com o nome do marketplace)
   */
  consulta?: "estrutura" | "logMarketplaces";
  /**
   * no JOIN, colunas de uma tabela repetidas na aba de outra (para filtrar/ordenar ali);
   * padrão: na aba da tabela principal, ou na de `para`
   */
  copiarColunas?: { perfil: string; colunas: { coluna: string; alias?: string }[]; para?: string }[];
  /**
   * no JOIN, usa só estas ligações (no lugar das relações do perfil), ex.: produto
   * com a marca, sem trazer os pedidos do item
   */
  joins?: Relacao[];
};

// a primeira é a opção inicial do "Montar consulta"; no menu, agrupadas por `grupo`, nesta ordem
export const BUSCAS_RAPIDAS: BuscaRapida[] = [
  { id: "numpok", grupo: "Autcom", rotulo: "Pedido – NUMPOK", perfil: "FATGOR", coluna: "FGO_NUMPOK", exemplo: "SHML48393430410", prefixarMarketplace: true },
  { id: "pedido", grupo: "Autcom", rotulo: "Pedido – NUMDOC", perfil: "FATGOR", coluna: "FGO_NUMDOC", exemplo: "000001000001", completarZeros: 12 },
  { id: "nf", grupo: "Autcom", rotulo: "Pedido – NUMFAT", perfil: "FATGOR", coluna: "FGO_NUMFAT", exemplo: "000000053684", completarZeros: 12 },
  // estrutura de produto (KIT): componentes, com cadastro, custos e saldo de cada um (visão Estrutura)
  {
    id: "estrutura",
    grupo: "Autcom",
    rotulo: "Estrutura (KIT) – item",
    perfil: "GERMAT",
    coluna: "GMT_CODITE",
    exemplo: "12188",
    filtroExtra: { coluna: "GMT_CODEMP", rotulo: "Empresa", exemplo: "001" },
    consulta: "estrutura",
  },
  // pedidos em que o item aparece (CADITE → FATDOR)
  { id: "item", grupo: "Autcom", rotulo: "Pedido – CADITE", perfil: "CADITE", coluna: "ITE_CODITE", exemplo: "00004" },
  { id: "fataut", grupo: "Autcom", rotulo: "FATAUT – NUMDOC", perfil: "FATAUT", coluna: "FAT_NUMDOC", exemplo: "000000970818", completarZeros: 12 },
  { id: "logmca", grupo: "Autcom", rotulo: "LOGMCA – log de cartões (NUMPOK)", perfil: "LOGMCA", coluna: "MCA_NUMPOK", exemplo: "SHML48409012995", prefixarMarketplace: true },
  { id: "nfe", grupo: "Autcom", rotulo: "LOGNFE – NUMDOC", perfil: "LOGNFE", coluna: "NFE_NUMDOC", exemplo: "000000053684", completarZeros: 12 },
  // chave que o cliente manda no chamado: log da NF-e, XML e o pedido (FATGOR) da nota
  {
    id: "nfechave",
    grupo: "Autcom",
    rotulo: "NF-e – chave de acesso",
    perfil: "LOGNFE",
    coluna: "NFE_ACESSO",
    exemplo: "35261205914556000107550010000195321923549114",
    juntarBlocosDeDigitos: true,
  },
  {
    id: "xmlnfe",
    grupo: "Autcom",
    rotulo: "XMLNFE – chave de acesso",
    perfil: "XMLNFE",
    coluna: "NFE_ACESSO",
    exemplo: "35261205914556000107550010000195321923549114",
    juntarBlocosDeDigitos: true,
  },
  // cadastro do produto com as tabelas de cadastro ligadas (marca…)
  {
    id: "produto",
    grupo: "Autcom",
    rotulo: "Produto – CADITE",
    perfil: "CADITE",
    coluna: "ITE_CODITE",
    exemplo: "00004",
    joins: [
      { perfil: "CADMAR", colunaOrigem: "ITE_CODMAR", colunaDestino: "MAR_CODMAR", rotulo: "Marca" },
      { perfil: "DESSIT", colunaOrigem: "ITE_CODITE", colunaDestino: "ITE_CODITE", rotulo: "Dados para o site" },
    ],
    // medidas da DESSIT também na aba do item, ao lado do peso (ITE_PESLIQ)
    copiarColunas: [{ perfil: "DESSIT", colunas: [{ coluna: "ITE_EXPALT" }, { coluna: "ITE_EXPLAR" }, { coluna: "ITE_EXPPRO" }] }],
  },
  // todos os produtos de uma marca, pelo nome (CADMAR → CADITE)
  {
    id: "marca",
    grupo: "Autcom",
    rotulo: "Produto – MARCA",
    perfil: "CADMAR",
    coluna: "MAR_DESMAR",
    exemplo: "NAKATA, CONTROIL",
    // várias marcas: separadas por vírgula ou uma por linha (o espaço faz parte do nome)
    separarSoPorVirgula: true,
    joins: [{ perfil: "CADITE", colunaOrigem: "MAR_CODMAR", colunaDestino: "ITE_CODMAR", rotulo: "Itens da marca" }],
    // nome da marca também na aba dos itens, para filtrar e agrupar por marca ali
    copiarColunas: [{ perfil: "CADMAR", colunas: [{ coluna: "MAR_DESMAR" }], para: "CADITE" }],
  },
  // Força de Vendas (app de terceiros): o pedido cai na FSPEDIDOCAB/FSPEDIDOITENS e, ao ser importado,
  // vira a FATGOR com FGO_NUMPOK = NUMEROPEDIDO; o JOIN traz também o pedido do Autcom e o resto do fluxo
  { id: "fspedido", grupo: "Força de Vendas", rotulo: "Força de Vendas – Pedido", perfil: "FSPEDIDOCAB", coluna: "NUMEROPEDIDO", exemplo: "AC_179631108144524-004" },
  {
    id: "fscliente",
    grupo: "Força de Vendas",
    rotulo: "Força de Vendas – Cliente novo",
    perfil: "FSCLIENTE",
    coluna: "CLI_CODIGOCLIENTE",
    exemplo: "C000079124126311711",
  },
  // pedidos do Força de Vendas com o item, com o cabeçalho de cada pedido
  {
    id: "fsitem",
    grupo: "Força de Vendas",
    rotulo: "Força de Vendas – Itens (código do produto)",
    perfil: "FSPEDIDOITENS",
    coluna: "CODIGOPRODUTO",
    exemplo: "01266",
    joins: [{ perfil: "FSPEDIDOCAB", colunaOrigem: "NUMEROPEDIDO", colunaDestino: "NUMEROPEDIDO", rotulo: "Pedido (cabeçalho)" }],
    // data, cliente e importação também na aba de itens, para filtrar ali
    copiarColunas: [
      {
        perfil: "FSPEDIDOCAB",
        colunas: [{ coluna: "DATAPEDIDO" }, { coluna: "CODIGOCLIENTE" }, { coluna: "CODIGOVENDEDOR" }, { coluna: "IMPORTADO" }],
      },
    ],
  },
  // HUBCitel: o order_id fica sem o prefixo do marketplace (MLB_SHML… → SHML…)
  // o banco do HUB tem todos os clientes, separados por domínio
  {
    id: "hubpedido",
    grupo: "HUB",
    rotulo: "HUBCitel – Pedido (order_id)",
    perfil: "HUB_PEDIDOS",
    coluna: "order_id",
    exemplo: "SHML48412293490",
    removerPrefixoMarketplace: true,
    filtroExtra: { coluna: "dominio", rotulo: "Domínio", exemplo: "ulitintas" },
  },
  // log de atualização de anúncios (preço/estoque) no HUB: id_empresa obrigatório para usar o índice
  {
    id: "hublogmkt",
    grupo: "HUB",
    rotulo: "HUB – Log de atualização de anúncios (anúncio ou código externo)",
    perfil: "HUB_LOG_MARKETPLACES",
    coluna: "produto_id_marketplace",
    exemplo: "MLB1234567890",
    // id_empresa = domínio do cliente no HUB (ex.: andraort, refrigas)
    filtroExtra: { coluna: "id_empresa", rotulo: "Domínio", exemplo: "andraort", obrigatorio: true },
    consulta: "logMarketplaces",
  },
  // itens vendidos de um cliente, com o cabeçalho do pedido (como FATDOR + FATGOR)
  {
    id: "hubitem",
    grupo: "HUB",
    rotulo: "HUBCitel – Itens vendidos (código do item)",
    perfil: "HUB_ITENS_PEDIDOS",
    coluna: "codigo_item",
    exemplo: "06377",
    filtroExtra: { coluna: "dominio", rotulo: "Domínio", exemplo: "ulitintas" },
    // data e situação do pedido também na aba de itens, para filtrar as vendas por data
    copiarColunas: [
      {
        perfil: "HUB_PEDIDOS",
        colunas: [
          { coluna: "data_pedido" },
          { coluna: "status", alias: "status_pedido" },
          { coluna: "valor_total", alias: "valor_total_pedido" },
        ],
      },
    ],
  },
];

/**
 * Colunas destacadas mesmo sem perfil (consultas genéricas e JOINs).
 * O primeiro padrão que casar com uma coluna do resultado vence.
 */
export const DESTAQUES_GLOBAIS: { padrao: RegExp; rotulo: string }[] = [
  { padrao: /(^|_)NUMPOK$/, rotulo: "NUMPOK" },
];

export const PERFIS: Perfil[] = [
  {
    id: "FATGOR",
    nome: "Pedidos – cabeçalho",
    assinatura: ["AUTOINCREM", "FGO_NUMDOC", "FGO_ESPDOC", "FGO_JAFATU"],
    colunasPadrao: [
      "AUTOINCREM", "FGO_CODEMP", "FGO_NUMDOC", "FGO_NUMPOK", "FGO_DTAENT", "FGO_HORENT",
      "FGO_CODCLI", "FGO_CODVEN", "FGO_ESTADO", "FGO_VLRCON", "FGO_JAFATU", "FGO_NUMFAT",
      "FGO_LIBERA", "FGO_LIBCOM",
    ],
    // NUMPOK (destaque) e motivo da baixa ficam sempre à vista na tabela
    colunasFixas: ["FGO_NUMDOC", "FGO_NUMPOK", "FGO_MOTBAI"],
    chave: "AUTOINCREM",
    destaque: { coluna: "FGO_NUMPOK", rotulo: "NUMPOK" },
    colunaTitulo: "FGO_NUMDOC",
    graficoSugerido: { modo: "soma", categoria: "FGO_CODVEN", valor: "FGO_VLRCON" },
    tela: TELA_FATGOR,
    conciliacoes: [
      {
        rotulo: "Itens × total de produtos",
        esperado: [{ coluna: "FGO_TOTPRO", rotulo: "Total de produtos" }],
        comparado: [{ perfil: "FATDOR", coluna: "FDO_TOTITE", rotulo: "Soma dos itens" }],
      },
      {
        rotulo: "Pedido × HUB",
        esperado: [{ coluna: "FGO_VLRCON", rotulo: "Valor contábil do pedido" }],
        comparado: [{ perfil: "HUBCIT_LOGPED", coluna: "LOG_VLRCON", rotulo: "Valor no log do HUB" }],
      },
      {
        rotulo: "Tarifa: HUB × cartão",
        esperado: [{ perfil: "HUBCIT_INFPED", coluna: "INF_VALTAX", rotulo: "Tarifa no HUB" }],
        comparado: [{ perfil: "MOVCAR", coluna: "MCA_VALTAX", rotulo: "Tarifa no cartão" }],
      },
      {
        rotulo: "Da venda ao recebível",
        esperado: [
          { perfil: "HUBCIT_LOGPED", coluna: "LOG_JSON", json: "totalPrice", rotulo: "Venda (totalPrice)" },
          { perfil: "HUBCIT_LOGPED", coluna: "LOG_JSON", json: "totalFreightPrice", rotulo: "Frete pago pelo comprador", sinal: -1 },
          { perfil: "HUBCIT_INFPED", coluna: "INF_VALTAX", rotulo: "Tarifa do marketplace", sinal: -1 },
          { perfil: "HUBCIT_LOGPED", coluna: "LOG_JSON", json: "totalFreightPriceDebit", rotulo: "Frete cobrado do vendedor", sinal: -1 },
        ],
        comparado: [{ perfil: "MOVCAR", coluna: "MCA_VALORI", rotulo: "Valor original no cartão" }],
        dica: "Compare com totalReceivable no JSON do HUB (visão JSON da aba HUBCIT_LOGPED).",
      },
      {
        rotulo: "Frete cobrado do vendedor",
        modo: "cada",
        esperado: [{ perfil: "HUBCIT_LOGPED", coluna: "LOG_JSON", json: "totalFreightPriceDebit", rotulo: "Frete no JSON do HUB" }],
        comparado: [
          { perfil: "HUBCIT_INFPED", coluna: "INF_FREVEN", rotulo: "Dados do pedido no HUB" },
          { perfil: "MOVCAR", coluna: "MCA_FREMKT", rotulo: "Movimentação de cartões" },
          { perfil: "EXTGOR", coluna: "FGO_FREMKP", rotulo: "Extensão do pedido" },
        ],
        dica: "O frete cobrado pelo marketplace deveria ser o mesmo em todas as tabelas; a que diverge não recebeu o valor do HUB.",
      },
    ],
    // o pedido do HUBCitel (outro banco) aparece no "Ver também" do pedido
    rotulosInversos: { HUB_PEDIDOS: "Pedido no HUBCitel" },
    relacoes: [
      { perfil: "FATDOR", colunaOrigem: "AUTOINCREM", colunaDestino: "FDO_SEQGER", rotulo: "Itens do pedido" },
      { perfil: "EXTGOR", colunaOrigem: "AUTOINCREM", colunaDestino: "FGO_SEQFGO", rotulo: "Extensão do pedido" },
      // cliente no JOIN do pedido: a procedure do faturamento automático exige o cadastro (INNER JOIN CADCLI)
      // e algumas regras usam colunas dele (ex.: CLI_CGCCPF)
      { perfil: "CADCLI", colunaOrigem: "FGO_CODCLI", colunaDestino: "CLI_CODCLI", rotulo: "Cliente" },
      { perfil: "MOVCAR", colunaOrigem: "FGO_NUMPOK", colunaDestino: "MCA_NUMPOK", rotulo: "Movimentação de cartões" },
      { perfil: "HUBCIT_INFPED", colunaOrigem: "FGO_NUMPOK", colunaDestino: "INF_NUMPOK", rotulo: "Dados do pedido no HUB" },
      { perfil: "HUBCIT_LOGPED", colunaOrigem: "FGO_NUMPOK", colunaDestino: "LOG_PEDIDO", rotulo: "Log do pedido recebido do HUB" },
      // pedido digitado no Força de Vendas (app de terceiros): FSPEDIDOCAB.NUMEROPEDIDO vira o FGO_NUMPOK
      // na importação. No JOIN do pedido do Força de Vendas, a FATGOR traz o resto do fluxo (itens, NF-e…)
      {
        perfil: "FSPEDIDOCAB",
        colunaOrigem: "FGO_NUMPOK",
        colunaDestino: "NUMEROPEDIDO",
        rotulo: "Pedido no Força de Vendas",
        vazioNormal: "Pedido não veio do Força de Vendas",
        inversoVazioNormal: "Pedido ainda não importado no Autcom (nenhuma FATGOR com este NUMPOK)",
        inversoDesceNoJoin: true,
        // o pedido do Força de Vendas é outra integração: não grava nada nas tabelas do HUB
        inversoDesceExceto: ["HUBCIT_INFPED", "HUBCIT_LOGPED"],
      },
      // o nº da nota se repete entre empresas/clientes: mesma fatura, cliente e empresa do pedido;
      // no JOIN do pedido traz também o XML (LOGNFE → XMLNFE); pedido sem nota não abre essas abas
      {
        perfil: "LOGNFE",
        colunaOrigem: "FGO_NUMFAT",
        colunaDestino: "NFE_NUMDOC",
        extras: [
          { origem: "FGO_CODCLI", destino: "NFE_CODCLI" },
          { origem: "FGO_CODEMP", destino: "NFE_CODEMP" },
        ],
        rotulo: "Log da NF-e",
      },
      // só os lançamentos deste pedido (crédito e o débito da emissão), não o extrato inteiro do cliente
      {
        perfil: "ADTCLI",
        colunaOrigem: "FGO_NUMDOC",
        colunaDestino: "ADT_NUMDOC",
        extras: [
          { origem: "FGO_ESPDOC", destino: "ADT_ESPDOC" },
          { origem: "FGO_CODEMP", destino: "ADT_CODEMP" },
        ],
        rotulo: "Adiantamentos do pedido",
      },
      // fila do faturamento automático: a procedure do cliente insere o pedido aqui (só consulta)
      {
        perfil: "FATAUT",
        colunaOrigem: "FGO_NUMDOC",
        colunaDestino: "FAT_NUMDOC",
        extras: [
          { origem: "FGO_ESPDOC", destino: "FAT_ESPDOC" },
          { origem: "FGO_CODEMP", destino: "FAT_EMPDOC" },
        ],
        rotulo: "Faturamento automático (FATAUT)",
      },
    ],
    // chaves estrangeiras da FATGOR no banco
    cadastros: [
      { coluna: "FGO_CODCLI", tabela: "CADCLI", colunaTabela: "CLI_CODCLI", rotulo: "Cliente" },
      { coluna: "FGO_CLICTT", tabela: "CLICTT", colunaTabela: "AUTOINCREM", rotulo: "Contato do cliente" },
      { coluna: "FGO_CODVEN", tabela: "CADOPE", colunaTabela: "OPE_CODOPE", rotulo: "Vendedor", grupo: "Operador" },
      { coluna: "FGO_VENFAT", tabela: "CADOPE", colunaTabela: "OPE_CODOPE", rotulo: "Vendedor do faturamento", grupo: "Operador" },
      { coluna: "FGO_CODDIG", tabela: "CADOPE", colunaTabela: "OPE_CODOPE", rotulo: "Digitador", grupo: "Operador" },
      { coluna: "FGO_OPELIB", tabela: "CADOPE", colunaTabela: "OPE_CODOPE", rotulo: "Operador da liberação", grupo: "Operador" },
      { coluna: "FGO_DIGLIB", tabela: "CADOPE", colunaTabela: "OPE_CODOPE", rotulo: "Digitador da liberação", grupo: "Operador" },
      { coluna: "FGO_OPELIC", tabela: "CADOPE", colunaTabela: "OPE_CODOPE", rotulo: "Operador da liberação comercial", grupo: "Operador" },
      { coluna: "FGO_DIGLIC", tabela: "CADOPE", colunaTabela: "OPE_CODOPE", rotulo: "Digitador da liberação comercial", grupo: "Operador" },
      { coluna: "FGO_OPEROM", tabela: "CADOPE", colunaTabela: "OPE_CODOPE", rotulo: "Operador do romaneio", grupo: "Operador" },
      { coluna: "FGO_CODTRA", tabela: "CADTRA", colunaTabela: "TRA_CODTRA", rotulo: "Transportadora" },
      { coluna: "FGO_CODEMP", tabela: "CADEMP", colunaTabela: "EMP_CODEMP", rotulo: "Empresa", grupo: "Empresa" },
      { coluna: "FGO_EMPFAT", tabela: "CADEMP", colunaTabela: "EMP_CODEMP", rotulo: "Empresa de faturamento", grupo: "Empresa" },
      { coluna: "FGO_EMPROM", tabela: "CADEMP", colunaTabela: "EMP_CODEMP", rotulo: "Empresa do romaneio", grupo: "Empresa" },
      { coluna: "FGO_EMPFOR", tabela: "CADEMP", colunaTabela: "EMP_CODEMP", rotulo: "Empresa (EMPFOR)", grupo: "Empresa" },
      { coluna: "FGO_CODCND", tabela: "CADCND", colunaTabela: "CND_CODIGO", rotulo: "Condição de pagamento" },
      { coluna: "FGO_CODFPG", tabela: "CADFPG", colunaTabela: "FPG_CODIGO", rotulo: "Forma de pagamento" },
      { coluna: "FGO_CODFIN", tabela: "CADFIN", colunaTabela: "FIN_CODIGO", rotulo: "Financeira" },
      { coluna: "FGO_CODDIV", tabela: "CADDIV", colunaTabela: "DIV_CODDIV", rotulo: "Divisão" },
      { coluna: "FGO_CIDCON", tabela: "CADCID", colunaTabela: "CID_CODCID", rotulo: "Cidade do consumidor", grupo: "Cidade" },
      { coluna: "FGO_CIDETR", tabela: "CADCID", colunaTabela: "CID_CODCID", rotulo: "Cidade de entrega", grupo: "Cidade" },
    ],
  },
  {
    id: "FATDOR",
    nome: "Pedidos – itens",
    assinatura: ["FDO_SEQGER", "FDO_CODITE"],
    colunasPadrao: ["FDO_SEQGER", "FDO_CODITE", "FDO_QTDITE", "FDO_UNITAR", "FDO_TOTITE"],
    colunaTitulo: "FDO_CODITE",
    // cada item é identificado pelo próprio AUTOINCREM (FDO_CODITE se repete em vários pedidos)
    chave: "AUTOINCREM",
    selectPeloPai: { perfil: "FATGOR", coluna: "FDO_SEQGER", colunaPai: "AUTOINCREM" },
    relacoes: [
      { perfil: "CADITE", colunaOrigem: "FDO_CODITE", colunaDestino: "ITE_CODITE", rotulo: "Cadastro do item" },
      // no JOIN do pedido, mostra quais itens são KIT (os componentes vêm pela visão Estrutura)
      {
        perfil: "GERMAT",
        colunaOrigem: "FDO_CODITE",
        colunaDestino: "GMT_CODITE",
        extras: [{ origem: "FDO_CODEMP", destino: "GMT_CODEMP" }],
        rotulo: "Estrutura (KIT) do item",
        inversoForaDoJoin: true,
        vazioNormal: "Não é KIT (o item não tem estrutura)",
        inversoVazioNormal: "Nenhum pedido com o KIT nas abas abertas",
      },
    ],
    cadastros: [
      { coluna: "FDO_CODCLI", tabela: "CADCLI", colunaTabela: "CLI_CODCLI", rotulo: "Cliente" },
      { coluna: "FDO_CODVEN", tabela: "CADOPE", colunaTabela: "OPE_CODOPE", rotulo: "Vendedor", grupo: "Operador" },
      { coluna: "FDO_CODEMP", tabela: "CADEMP", colunaTabela: "EMP_CODEMP", rotulo: "Empresa", grupo: "Empresa" },
      { coluna: "FDO_CODDIV", tabela: "CADDIV", colunaTabela: "DIV_CODDIV", rotulo: "Divisão" },
    ],
    totais: ["FDO_QTDITE", "FDO_TOTITE"],
    graficoSugerido: { modo: "soma", categoria: "FDO_CODITE", valor: "FDO_TOTITE" },
    tela: TELA_FATDOR,
    rotulosInversos: { FATGOR: "Pedido (cabeçalho)" },
  },
  {
    // Fila de faturamento automático. Quem insere é uma procedure (ex.: esp_InserePedidosFATAUT)
    // com regras próprias de cada cliente; aqui só se consulta o que foi gravado.
    id: "FATAUT",
    nome: "Faturamento automático",
    assinatura: ["FAT_NUMDOC", "FAT_EMPDOC", "FAT_DTAINS"],
    colunasPadrao: [
      "FAT_NUMDOC", "FAT_ESPDOC", "FAT_EMPDOC", "FAT_DTAINS", "FAT_LOGDTA", "FAT_NUMFAT", "FAT_SERFAT",
      "FAT_EMPFAT", "FAT_TIPFAT", "FAT_RETNFE", "FAT_LOGMSG", "FAT_FDOGER",
    ],
    colunasFixas: ["FAT_NUMDOC"],
    chave: "AUTOINCREM",
    colunaTitulo: "FAT_NUMDOC",
    rotulosInversos: { FATGOR: "Pedido (cabeçalho)" },
    tela: {
      titulo: "Fila automática – pedido",
      subtitulo: [
        { coluna: "FAT_ESPDOC", rotulo: "Espécie" },
        { coluna: "FAT_EMPDOC", rotulo: "Empresa" },
        { coluna: "FAT_DTAINS", rotulo: "Inserido em" },
        { coluna: "FAT_LOGDTA", rotulo: "Último log" },
      ],
      secoes: [
        {
          titulo: "Faturamento",
          campos: [
            { coluna: "FAT_NUMFAT", rotulo: "Nº da fatura" },
            { coluna: "FAT_SERFAT", rotulo: "Série" },
            { coluna: "FAT_EMPFAT", rotulo: "Empresa da fatura" },
            { coluna: "FAT_TIPFAT", rotulo: "Tipo de faturamento" },
            { coluna: "FAT_CLIFAT", rotulo: "Cliente da fatura" },
            { coluna: "FAT_RETNFE", rotulo: "Retorno da NF-e", largo: true },
            { coluna: "FAT_DTLBEX", rotulo: "Liberação de expedição" },
            { coluna: "FAT_SMART_", rotulo: "Smart" },
          ],
        },
        {
          titulo: "Etiqueta",
          campos: [
            { coluna: "FAT_ETIMKP", rotulo: "Etiqueta do marketplace" },
            { coluna: "FAT_ETIDTA", rotulo: "Data da etiqueta" },
            { coluna: "FAT_ETIPAT", rotulo: "Caminho da etiqueta", largo: true },
            { coluna: "FAT_ETIINC", rotulo: "Etiqueta incluída" },
          ],
        },
        {
          titulo: "Ligações",
          campos: [
            { coluna: "FAT_NUMDOC", rotulo: "Nº documento" },
            { coluna: "FAT_FDOGER", rotulo: "Pedido (AUTOINCREM da FATGOR)" },
            { coluna: "FAT_SEQGER", rotulo: "Sequência" },
            { coluna: "AUTOINCREM", rotulo: "AUTOINCREM" },
          ],
        },
        // log longo: por último e fechado (clique para ver)
        {
          titulo: "Log do robô",
          campos: [{ coluna: "FAT_LOGMSG", rotulo: "Mensagens (iguais agrupadas)", formato: "log", largo: true }],
          recolhida: true,
          noFim: true,
        },
      ],
    },
  },
  {
    id: "EXTGOR",
    nome: "Pedidos – extensão",
    assinatura: ["FGO_SEQFGO"],
    colunasPadrao: ["FGO_SEQFGO", "FGO_EMPEXP", "FGO_DTCOAG", "FGO_CANHUB"],
    rotulosInversos: { FATGOR: "Pedido (cabeçalho)" },
  },
  {
    id: "MOVCAR",
    nome: "Movimentação de cartões",
    assinatura: ["MCA_NUMPOK"],
    destaque: { coluna: "MCA_NUMPOK", rotulo: "NUMPOK" },
    colunasPadrao: ["MCA_NUMPOK", "MCA_VALORI", "MCA_VALDUP", "MCA_VALSTA", "MCA_VALTAX", "MCA_VALREC", "MCA_HIST01"],
    rotulosInversos: { FATGOR: "Pedido (cabeçalho)" },
    // histórico de cada alteração do registro (inclusão, baixa, estorno…); entra também no JOIN do pedido
    relacoes: [
      {
        perfil: "LOGMCA",
        colunaOrigem: "MCA_NUMPOK",
        colunaDestino: "MCA_NUMPOK",
        // cada parcela tem o próprio log: sem isto o JOIN cruza o log de uma parcela com a outra
        extras: [
          { origem: "MCA_PARCEL", destino: "MCA_PARCEL" },
          { origem: "MCA_CODEMP", destino: "MCA_CODEMP" },
        ],
        rotulo: "Log da movimentação de cartões",
      },
    ],
  },
  {
    // LOGMCA: log da MOVCAR, uma linha por operação (MCA_DESCRI: INCLUSÃO, ALTERAÇÃO, BAIXA, ESTORNO…)
    id: "LOGMCA",
    nome: "Log da movimentação de cartões",
    tabela: "LOGMCA",
    assinatura: ["MCA_NUMPOK", "MCA_DTALOG", "MCA_HORLOG", "MCA_NOMFRM"],
    destaque: { coluna: "MCA_NUMPOK", rotulo: "NUMPOK" },
    colunasPadrao: [
      "MCA_DTALOG", "MCA_HORLOG", "MCA_DESCRI", "MCA_NOMFRM", "MCA_OPELOG", "MCA_NUMPOK", "MCA_NUMDUP", "MCA_PARCEL",
      "MCA_DTAVEN", "MCA_DTABAI", "MCA_DTAREC", "MCA_VALORI", "MCA_VALDUP", "MCA_VALSTA", "MCA_VALTAX", "MCA_VALREC",
      "MCA_VALANT", "MCA_FREMKT", "MCA_FREANT", "MCA_PERCAR", "MCA_HISBAI", "MCA_DOCBAN", "MCA_CHACON",
    ],
    colunasFixas: ["MCA_DTALOG", "MCA_HORLOG"],
    colunaTitulo: "MCA_DESCRI",
    chave: "AUTOINCREM",
    graficoSugerido: { modo: "contagem", categoria: "MCA_DESCRI" },
    rotulosInversos: { MOVCAR: "Movimentação de cartões" },
    historico: {
      grupo: ["MCA_NUMPOK", "MCA_PARCEL", "MCA_CODEMP"],
      data: "MCA_DTALOG",
      hora: "MCA_HORLOG",
      evento: "MCA_DESCRI",
      cores: [
        { contem: "ESTORNO", cor: "vermelho" },
        { contem: "EXCLUS", cor: "vermelho" },
        { contem: "BAIXA", cor: "verde" },
        { contem: "INCLUS", cor: "azul" },
        { contem: "ALTERA", cor: "amarelo" },
      ],
      detalhes: [
        { coluna: "MCA_NOMFRM", rotulo: "Tela" },
        { coluna: "MCA_OPELOG", rotulo: "Operador" },
      ],
      ignorar: ["AUTOINCREM", "MCA_DTALOG", "MCA_HORLOG", "MCA_DESCRI", "MCA_NOMFRM", "MCA_OPELOG"],
    },
    tela: {
      titulo: "Log",
      subtitulo: [
        { coluna: "MCA_NUMDUP", rotulo: "Duplicata" },
        { coluna: "MCA_PARCEL", rotulo: "Parcela" },
        { coluna: "MCA_CODEMP", rotulo: "Empresa" },
        { coluna: "MCA_CODCLI", rotulo: "Cliente" },
        { coluna: "MCA_CODCAR", rotulo: "Cartão" },
      ],
      indicadores: [
        {
          coluna: "MCA_DESCRI",
          rotulo: "Operação",
          detalhes: [
            { coluna: "MCA_DTALOG", rotulo: "Em", hora: "MCA_HORLOG" },
            { coluna: "MCA_NOMFRM", rotulo: "Tela" },
            { coluna: "MCA_OPELOG", rotulo: "Operador" },
          ],
          corPorTexto: {
            coluna: "MCA_DESCRI",
            regras: [
              { contem: "ESTORNO", cor: "vermelho" },
              { contem: "BAIXA", cor: "verde" },
              { contem: "ALTERA", cor: "amarelo" },
            ],
          },
        },
      ],
      destaques: [
        { coluna: "MCA_VALORI", rotulo: "Valor original", formato: "moeda" },
        { coluna: "MCA_VALDUP", rotulo: "Valor da duplicata", formato: "moeda" },
        { coluna: "MCA_VALSTA", rotulo: "Saldo (VALSTA)", formato: "moeda" },
        { coluna: "MCA_VALTAX", rotulo: "Tarifa", formato: "moeda" },
        { coluna: "MCA_VALREC", rotulo: "Recebido", formato: "moeda" },
        { coluna: "MCA_PERCAR", rotulo: "% cartão", formato: "percentual" },
      ],
      secoes: [
        {
          titulo: "Datas",
          campos: [
            { coluna: "MCA_DTACAD", rotulo: "Cadastro" },
            { coluna: "MCA_DTAVEN", rotulo: "Vencimento" },
            { coluna: "MCA_DTABAI", rotulo: "Baixa" },
            { coluna: "MCA_DTAREC", rotulo: "Recebimento" },
            { coluna: "MCA_DTABAN", rotulo: "Banco" },
            { coluna: "MCA_DTACUP", rotulo: "Cupom" },
          ],
        },
        {
          titulo: "Baixa",
          campos: [
            { coluna: "MCA_TIPBAI", rotulo: "Tipo de baixa" },
            { coluna: "MCA_OPEBAI", rotulo: "Operador da baixa" },
            { coluna: "MCA_HISBAI", rotulo: "Histórico da baixa", largo: true },
            { coluna: "MCA_CHACON", rotulo: "Chave de conciliação", largo: true },
            { coluna: "MCA_FORBTX", rotulo: "Fornecedor da tarifa" },
            { coluna: "MCA_PORBAI", rotulo: "Portador da baixa" },
            { coluna: "MCA_CTABAI", rotulo: "Conta da baixa" },
            { coluna: "MCA_CTABTX", rotulo: "Conta da tarifa" },
            { coluna: "MCA_CTADEB", rotulo: "Conta de débito" },
            { coluna: "MCA_DOCBAN", rotulo: "Doc. banco" },
            { coluna: "MCA_DOCBTX", rotulo: "Doc. tarifa" },
            { coluna: "MCA_DOCDEB", rotulo: "Doc. débito" },
            { coluna: "MCA_DOCFRE", rotulo: "Doc. frete" },
          ],
        },
        {
          titulo: "Valores de marketplace",
          campos: [
            { coluna: "MCA_VALANT", rotulo: "Antecipado", formato: "moeda" },
            { coluna: "MCA_TAXANT", rotulo: "Tarifa da antecipação", formato: "moeda" },
            { coluna: "MCA_FREMKT", rotulo: "Frete marketplace", formato: "moeda" },
            { coluna: "MCA_FREANT", rotulo: "Frete antecipado", formato: "moeda" },
            { coluna: "MCA_FREPED", rotulo: "Frete do pedido", formato: "moeda" },
            { coluna: "MCA_CUPMKT", rotulo: "Cupom marketplace", formato: "moeda" },
            { coluna: "MCA_VALAJU", rotulo: "Ajuste", formato: "moeda" },
            { coluna: "MCA_BRUANT", rotulo: "Bruto antecipado", formato: "moeda" },
            { coluna: "MCA_TAXFIX", rotulo: "Tarifa fixa", formato: "moeda" },
          ],
        },
        {
          titulo: "Pedido",
          campos: [
            { coluna: "MCA_DOCUME", rotulo: "Documento" },
            { coluna: "MCA_NUMCCD", rotulo: "Nº no cartão" },
            { coluna: "MCA_NUMNSU", rotulo: "NSU" },
            { coluna: "MCA_CONTRO", rotulo: "Controle" },
            { coluna: "MCA_CODVEN", rotulo: "Vendedor" },
            { coluna: "MCA_CONPAG", rotulo: "Condição de pagamento" },
            { coluna: "MCA_HIST01", rotulo: "Histórico 1", largo: true },
            { coluna: "MCA_HIST02", rotulo: "Histórico 2", largo: true },
          ],
        },
        {
          titulo: "Execução",
          recolhida: true,
          campos: [
            { coluna: "MCA_NOMEXE", rotulo: "Programa" },
            { coluna: "MCA_VEREXE", rotulo: "Versão" },
            { coluna: "MCA_DTAEXE", rotulo: "Data", hora: "MCA_HOREXE" },
          ],
        },
      ],
    },
  },
  {
    id: "HUBCIT_INFPED",
    nome: "Pedidos no HUB",
    assinatura: ["INF_NUMPOK"],
    destaque: { coluna: "INF_NUMPOK", rotulo: "NUMPOK" },
    colunasPadrao: ["INF_NUMPOK", "INF_VALTAX"],
    chave: "INF_AUTINC",
    rotulosInversos: { FATGOR: "Pedido (cabeçalho)" },
    // item vendido como KIT: os componentes ficam na HUBCIT_INFPED_AUX (INF_SEQDET = INF_AUTINC)
    relacoes: [
      {
        perfil: "HUBCIT_INFPED_AUX",
        colunaOrigem: "INF_AUTINC",
        colunaDestino: "INF_SEQDET",
        rotulo: "Componentes do KIT",
        vazioNormal: "Não é KIT (item sem componentes na HUBCIT_INFPED_AUX)",
      },
    ],
    conciliacoes: [
      {
        rotulo: "Componentes do KIT × item",
        esperado: [{ coluna: "INF_TOTITE", rotulo: "Total do item" }],
        comparado: [{ perfil: "HUBCIT_INFPED_AUX", coluna: "INF_TOTITE", rotulo: "Soma dos componentes" }],
        dica: "O valor do KIT é rateado entre os componentes; a soma deveria fechar com o total do item.",
      },
      {
        rotulo: "Tarifa dos componentes × tarifa do item",
        esperado: [{ coluna: "INF_VALTAX", rotulo: "Tarifa do item" }],
        comparado: [{ perfil: "HUBCIT_INFPED_AUX", coluna: "INF_VALTAX", rotulo: "Soma das tarifas dos componentes" }],
        dica: "A tarifa do KIT é rateada entre os componentes (com 4 casas); diferença de poucos centavos costuma ser arredondamento do rateio.",
      },
    ],
  },
  {
    // componentes do KIT vendido no marketplace, um por linha (INF_SEQDET = INF_AUTINC da HUBCIT_INFPED)
    id: "HUBCIT_INFPED_AUX",
    nome: "Componentes do KIT no HUB",
    assinatura: ["INF_NUMPOK", "INF_SEQDET"],
    destaque: { coluna: "INF_NUMPOK", rotulo: "NUMPOK" },
    colunasPadrao: [
      "INF_SEQDET", "INF_NUMPOK", "INF_CODITE", "INF_DESITE", "INF_QTDITE", "INF_UNITAR", "INF_TOTITE",
      "INF_FREVEN", "INF_VALTAX", "INF_DESESP",
    ],
    colunasFixas: ["INF_CODITE"],
    colunaTitulo: "INF_CODITE",
    colunaNome: "INF_DESITE",
    chave: "INF_AUTINC",
    totais: ["INF_TOTITE", "INF_DESESP", "INF_FRECOM", "INF_FREVEN", "INF_VALTAX"],
    rotulosInversos: { HUBCIT_INFPED: "Item do pedido no HUB (KIT)" },
  },
  {
    // tabela do Autcom (não do banco do HUB): cada pedido recebido do HUB, com o JSON original
    id: "HUBCIT_LOGPED",
    nome: "Log de pedidos do HUB",
    assinatura: ["LOG_PEDIDO", "LOG_JSON", "LOG_VERIFICADO"],
    destaque: { coluna: "LOG_PEDIDO", rotulo: "NUMPOK" },
    colunasPadrao: ["ID", "LOG_PEDIDO", "LOG_DTAENT", "LOG_VLRCON", "LOG_TOTPRO", "LOG_VERIFICADO", "LOG_CODEMP", "LOG_JSON"],
    colunasFixas: ["LOG_PEDIDO"],
    colunaTitulo: "LOG_PEDIDO",
    chave: "ID",
    graficoSugerido: { modo: "contagem", categoria: "LOG_VERIFICADO" },
    rotulosInversos: { FATGOR: "Pedido (cabeçalho)" },
    tela: TELA_HUBCIT_LOGPED,
  },
  {
    id: "LOGNFE",
    nome: "Log de NF-e",
    assinatura: ["NFE_NUMDOC", "NFE_ACESSO", "NFE_STATUS"],
    colunasPadrao: [
      "NFE_NUMDOC", "NFE_ESPDOC", "NFE_SERIE_", "NFE_CODEMP", "NFE_CODCLI", "NFE_STATUS",
      "NFE_HORINI", "NFE_DTAAUT", "NFE_OBSERV", "NFE_ACESSO",
    ],
    colunasFixas: ["NFE_NUMDOC"],
    colunaTitulo: "NFE_NUMDOC",
    // o mesmo nº de nota existe em outra empresa/cliente/série: o JOIN filtra por todos
    chaveExtras: ["NFE_CODEMP", "NFE_CODCLI", "NFE_SERIE_"],
    graficoSugerido: { modo: "contagem", categoria: "NFE_STATUS" },
    rotulosInversos: { FATGOR: "Pedido (cabeçalho)" },
    // XML autorizado da nota, pela chave de acesso (visão JSON/XML com as colunas do log marcadas)
    relacoes: [{ perfil: "XMLNFE", colunaOrigem: "NFE_ACESSO", colunaDestino: "NFE_ACESSO", rotulo: "XML da NF-e" }],
    tela: {
      titulo: "NF-e",
      subtitulo: [
        { coluna: "NFE_ESPDOC", rotulo: "Espécie" },
        { coluna: "NFE_SERIE_", rotulo: "Série" },
        { coluna: "NFE_CODEMP", rotulo: "Empresa" },
        { coluna: "NFE_CODCLI", rotulo: "Cliente" },
      ],
      indicadores: [
        {
          coluna: "NFE_STATUS",
          rotulo: "Status",
          // cor pelo retorno da SEFAZ (os códigos do NFE_STATUS variam; o texto do retorno não)
          corPorTexto: {
            coluna: "NFE_OBSERV",
            regras: [
              { contem: "cancel", cor: "amarelo" },
              { contem: "denega", cor: "vermelho" },
              { contem: "rejei", cor: "vermelho" },
              { contem: "duplicidade", cor: "vermelho" },
              { contem: "erro", cor: "vermelho" },
              { contem: "autoriza", cor: "verde" },
              { contem: "process", cor: "amarelo" },
            ],
          },
          detalhes: [
            { coluna: "NFE_DTAAUT", rotulo: "Autorizada em" },
            { coluna: "NFE_OBSERV", rotulo: "Retorno" },
          ],
        },
      ],
      secoes: [
        {
          titulo: "Documento",
          campos: [
            { coluna: "NFE_NUMDOC", rotulo: "Nº documento" },
            { coluna: "NFE_ESPDOC", rotulo: "Espécie" },
            { coluna: "NFE_SERIE_", rotulo: "Série" },
            { coluna: "NFE_CODEMP", rotulo: "Empresa" },
            { coluna: "NFE_CODCLI", rotulo: "Cliente" },
            { coluna: "NFE_DTAEMI", rotulo: "Emissão" },
            { coluna: "NFE_ACESSO", rotulo: "Chave de acesso", formato: "chaveAcesso", largo: true },
          ],
        },
        {
          titulo: "Autorização",
          campos: [
            { coluna: "NFE_STATUS", rotulo: "Status" },
            { coluna: "NFE_CODAUT", rotulo: "Protocolo / cód. autorização" },
            { coluna: "NFE_HORINI", rotulo: "Início" },
            { coluna: "NFE_DTAAUT", rotulo: "Autorização" },
            { coluna: "NFE_EMPROC", rotulo: "Em processamento" },
            { coluna: "NFE_OBSERV", rotulo: "Retorno da SEFAZ", largo: true },
          ],
        },
        {
          titulo: "Impressão e envio",
          campos: [
            { coluna: "NFE_PONIMP", rotulo: "Ponto de impressão", largo: true },
            { coluna: "NFE_VIANFE", rotulo: "Via" },
            { coluna: "NFE_TIP_FC", rotulo: "Tipo" },
            { coluna: "NFE_NOMARQ", rotulo: "Arquivo", largo: true },
            { coluna: "NFE_NUM_IP", rotulo: "IP" },
          ],
        },
      ],
    },
  },
  {
    // XML da NF-e (nfeProc: nota + protocolo de autorização), um por chave de acesso
    id: "XMLNFE",
    nome: "XML da NF-e",
    assinatura: ["NFE_ACESSO", "NFE_ARQXML"],
    colunasPadrao: ["NFE_ACESSO", "NFE_ARQXML"],
    colunasFixas: ["NFE_ACESSO"],
    colunaTitulo: "NFE_ACESSO",
    chave: "NFE_ACESSO",
    rotulosInversos: { LOGNFE: "Log da NF-e" },
    visaoInicial: "json",
    // na Tela: chave decodificada e o resumo da nota (lido do XML); o XML bruto fica recolhido no fim
    tela: {
      titulo: "XML da NF-e",
      secoes: [
        { titulo: "Chave de acesso", campos: [{ coluna: "NFE_ACESSO", rotulo: "Chave de acesso", formato: "chaveAcesso", largo: true }] },
        { titulo: "XML", campos: [{ coluna: "NFE_ARQXML", rotulo: "XML gravado", largo: true }], recolhida: true, noFim: true },
      ],
    },
  },
  {
    id: "ADTCLI",
    nome: "Adiantamentos do cliente",
    assinatura: ["ADT_CODCLI", "ADT_VALLAN", "ADT_TIPLAN"],
    colunasPadrao: [
      "ADT_DTALAN", "ADT_HORLAN", "ADT_TIPLAN", "ADT_VALLAN", "ADT_DESCRI", "ADT_NUMDOC",
      "ADT_ESPDOC", "ADT_CODEMP", "ADT_OPELAN", "ADT_ESTORN", "ADT_SEQCON", "ADT_CODCLI",
    ],
    colunaTitulo: "ADT_SEQCON",
    chave: "AUTOINCREM",
    graficoSugerido: { modo: "soma", categoria: "ADT_TIPLAN", valor: "ADT_VALLAN" },
    rotulosInversos: { FATGOR: "Pedido" },
    totais: [],
    saldo: { valor: "ADT_VALLAN", tipo: "ADT_TIPLAN", credito: ["C"], debito: ["D"] },
    tela: {
      titulo: "Lançamento",
      subtitulo: [
        { coluna: "ADT_CODCLI", rotulo: "Cliente" },
        { coluna: "ADT_CODEMP", rotulo: "Empresa" },
        { coluna: "ADT_DTALAN", rotulo: "Data", hora: "ADT_HORLAN" },
        { coluna: "ADT_NUMDOC", rotulo: "Documento" },
      ],
      status: [
        { coluna: "ADT_ESTORN", rotulo: "Estornado", valores: { S: { texto: "Sim", cor: "vermelho" }, N: { texto: "Não", cor: "cinza" } } },
      ],
      indicadores: [
        {
          coluna: "ADT_TIPLAN",
          rotulo: "Tipo de lançamento",
          valores: { C: "Crédito", D: "Débito" },
          cores: { C: "verde", D: "vermelho" },
          detalhes: [
            { coluna: "ADT_OPELAN", rotulo: "Operador" },
            { coluna: "ADT_DESCRI", rotulo: "Descrição" },
          ],
        },
      ],
      destaques: [{ coluna: "ADT_VALLAN", rotulo: "Valor do lançamento", formato: "moeda" }],
      secoes: [
        {
          titulo: "Lançamento",
          campos: [
            { coluna: "ADT_SEQCON", rotulo: "Sequência" },
            { coluna: "ADT_DTALAN", rotulo: "Data", hora: "ADT_HORLAN" },
            { coluna: "ADT_TIPLAN", rotulo: "Tipo", valores: { C: "Crédito", D: "Débito" } },
            { coluna: "ADT_VALLAN", rotulo: "Valor", formato: "moeda" },
            { coluna: "ADT_DESCRI", rotulo: "Descrição", largo: true },
            { coluna: "ADT_CODCLI", rotulo: "Cliente" },
            { coluna: "ADT_CODEMP", rotulo: "Empresa" },
            { coluna: "ADT_EMPLAN", rotulo: "Empresa do lançamento" },
            { coluna: "ADT_NUMDOC", rotulo: "Nº documento" },
            { coluna: "ADT_ESPDOC", rotulo: "Espécie" },
            { coluna: "ADT_OPELAN", rotulo: "Operador" },
            { coluna: "ADT_ESTORN", rotulo: "Estornado", valores: { S: "Sim", N: "Não" } },
            { coluna: "ADT_ORIGEM", rotulo: "Origem" },
            { coluna: "ADT_ADTORI", rotulo: "Adiantamento de origem" },
            { coluna: "ADT_DOCBAI", rotulo: "Documento de baixa" },
            { coluna: "AUTOINCREM", rotulo: "Sequência (AUTOINCREM)" },
          ],
        },
        {
          titulo: "Formas de pagamento",
          campos: [
            { coluna: "ADT_VALDIN", rotulo: "Dinheiro", formato: "moeda" },
            { coluna: "ADT_VALCAR", rotulo: "Cartão", formato: "moeda" },
            { coluna: "ADT_VALCHV", rotulo: "Cheque à vista", formato: "moeda" },
            { coluna: "ADT_VALCHP", rotulo: "Cheque pré", formato: "moeda" },
            { coluna: "ADT_VALCRE", rotulo: "Crédito", formato: "moeda" },
            { coluna: "ADT_VALFIN", rotulo: "Financeira", formato: "moeda" },
            { coluna: "ADT_VALORD", rotulo: "Ordem", formato: "moeda" },
            { coluna: "ADT_VALJUR", rotulo: "Juros", formato: "moeda" },
            { coluna: "ADT_RECPIX", rotulo: "Recebido via PIX", valores: { S: "Sim", N: "Não" } },
          ],
        },
        {
          titulo: "Boleto",
          campos: [
            { coluna: "ADT_NOSNUM", rotulo: "Nosso número" },
            { coluna: "ADT_DTABOL", rotulo: "Data do boleto" },
            { coluna: "ADT_BCOBOL", rotulo: "Banco do boleto" },
            { coluna: "ADT_BCOENV", rotulo: "Banco de envio" },
            { coluna: "ADT_DTAENV", rotulo: "Data de envio" },
            { coluna: "ADT_CARTEI", rotulo: "Carteira" },
            { coluna: "ADT_CODCED", rotulo: "Cedente" },
            { coluna: "ADT_LINDIG", rotulo: "Linha digitável", largo: true },
          ],
        },
        {
          titulo: "Contábil e comissões",
          campos: [
            { coluna: "ADT_CODCTA", rotulo: "Conta" },
            { coluna: "ADT_CODPOR", rotulo: "Portador" },
            { coluna: "ADT_PARCEL", rotulo: "Parcela" },
            { coluna: "ADT_RESCAI", rotulo: "Resumo de caixa" },
            { coluna: "ADT_DTABAN", rotulo: "Data bancária" },
            { coluna: "ADT_SEQBAN", rotulo: "Sequência bancária" },
            { coluna: "ADT_CTR_CC", rotulo: "Centro de custo" },
            { coluna: "ADT_VALCOM", rotulo: "Comissão", formato: "moeda" },
            { coluna: "ADT_COMREP", rotulo: "Comissão representante", formato: "moeda" },
            { coluna: "ADT_FATCOM", rotulo: "Fator comissão" },
            { coluna: "ADT_FATREP", rotulo: "Fator representante" },
          ],
        },
      ],
    },
  },
  {
    id: "CADITE",
    nome: "Cadastro de itens",
    assinatura: ["ITE_CODITE", "ITE_DESITE", "ITE_CODGRU"],
    colunasPadrao: [
      // MAR_DESMAR: nome da marca, quando vem copiado no JOIN da busca "Produto – MARCA"
      "ITE_CODITE", "ITE_DESITE", "ITE_CODGRU", "ITE_CODMAR", "MAR_DESMAR", "ITE_REFERE", "ITE_CODFAB",
      "ITE_CODBAR", "ITE_CODUNI", "ITE_CLAIPI", "ITE_CODFOR", "ITE_DTACAD", "ITE_ULTALT",
    ],
    colunasFixas: ["ITE_CODITE", "ITE_DESITE"],
    colunaTitulo: "ITE_CODITE",
    colunaNome: "ITE_DESITE",
    chave: "ITE_CODITE",
    graficoSugerido: { modo: "contagem", categoria: "ITE_CODGRU" },
    rotulosInversos: { FATDOR: "Pedidos com o item", DETMAT: "Usado em estruturas", FSPEDIDOITENS: "Pedidos do Força de Vendas com o item" },
    // relação (não só cadastro): com a aba da CADMAR aberta, a ficha do item mostra a marca
    relacoes: [
      { perfil: "CADMAR", colunaOrigem: "ITE_CODMAR", colunaDestino: "MAR_CODMAR", rotulo: "Marca" },
      { perfil: "DESSIT", colunaOrigem: "ITE_CODITE", colunaDestino: "ITE_CODITE", rotulo: "Dados para o site" },
      // estrutura (KIT) do item, quando ele for um kit
      {
        perfil: "GERMAT",
        colunaOrigem: "ITE_CODITE",
        colunaDestino: "GMT_CODITE",
        extras: [{ origem: "ITE_CODEMP", destino: "GMT_CODEMP" }],
        rotulo: "Estrutura (KIT)",
        vazioNormal: "Não é KIT (o item não tem estrutura)",
      },
      // ~300 colunas e uma linha por empresa: fica fora do JOIN do produto
      {
        perfil: "ITEGER",
        colunaOrigem: "ITE_CODITE",
        colunaDestino: "ITE_CODITE",
        extras: [{ origem: "ITE_CODEMP", destino: "ITE_CODEMP" }],
        rotulo: "Preços e estoque",
        foraDoJoin: true,
      },
    ],
    // altura, largura e profundidade ficam na DESSIT; o peso (ITE_PESLIQ) fica na própria CADITE
    colunasLigadas: [{ perfil: "DESSIT", colunas: ["ITE_EXPALT", "ITE_EXPLAR", "ITE_EXPPRO"] }],
    tela: TELA_CADITE,
  },
  {
    // complemento do item (mesma chave ITE_CODITE); só aparece pelo JOIN do produto, sem busca própria
    id: "DESSIT",
    nome: "Dados do item para o site",
    // sem as medidas: elas também vão (copiadas) para a aba da CADITE no JOIN do produto
    assinatura: ["ITE_CODITE", "ITE_NOMITE", "ITE_ATZPRE"],
    colunasPadrao: [
      "ITE_CODITE", "ITE_NOMITE", "ITE_EXPALT", "ITE_EXPLAR", "ITE_EXPPRO", "ITE_CODCAT",
      "ITE_DESTAQ", "ITE_ATZPRE", "ITE_CRODOC", "ITE_DESSIT", "ITE_URLIMG",
    ],
    colunasFixas: ["ITE_CODITE"],
    colunaTitulo: "ITE_CODITE",
    chave: "ITE_CODITE",
    rotulosInversos: { CADITE: "Cadastro do item" },
    tela: TELA_DESSIT,
  },
  {
    // estrutura de produto (KIT): cabeçalho; os componentes ficam na DETMAT (DMT_SEQGER = AUTOINCREM)
    id: "GERMAT",
    nome: "Estrutura de produto (KIT)",
    assinatura: ["GMT_CODITE", "GMT_CODEMP", "GMT_TIPQTD"],
    colunasPadrao: ["GMT_CODITE", "GMT_CODEMP", "GMT_REFERE", "GMT_TIPQTD", "GMT_QTDETI", "GMT_OBS001", "GMT_ULTALT", "AUTOINCREM"],
    colunasFixas: ["GMT_CODITE"],
    colunaTitulo: "GMT_CODITE",
    chave: "GMT_CODITE",
    chaveExtras: ["GMT_CODEMP"],
    rotulosInversos: { CADITE: "Cadastro do KIT", FATDOR: "Pedidos com o KIT" },
    tela: TELA_GERMAT,
    relacoes: [
      { perfil: "DETMAT", colunaOrigem: "AUTOINCREM", colunaDestino: "DMT_SEQGER", rotulo: "Componentes do KIT" },
      // o cadastro do KIT vem pelo inverso da relação CADITE → GERMAT
      {
        perfil: "ITEGER",
        colunaOrigem: "GMT_CODITE",
        colunaDestino: "ITE_CODITE",
        extras: [{ origem: "GMT_CODEMP", destino: "ITE_CODEMP" }],
        rotulo: "Preços e estoque do KIT",
        foraDoJoin: true,
        inversoForaDoJoin: true,
        inversoVazioNormal: "Não é KIT (o item não tem estrutura)",
      },
    ],
  },
  {
    // componentes (subitens) de uma estrutura: DMT_ITESUB é o código do componente na CADITE
    id: "DETMAT",
    nome: "Componentes da estrutura (KIT)",
    assinatura: ["DMT_SEQGER", "DMT_ITESUB", "DMT_QTDITE"],
    colunasPadrao: ["DMT_SEQGER", "DMT_SEQUEN", "DMT_ITESUB", "DMT_REFERE", "DMT_QTDITE", "DMT_CUSITE", "DMT_PRESUB", "DMT_CODEMP"],
    colunasFixas: ["DMT_ITESUB"],
    colunaTitulo: "DMT_ITESUB",
    chave: "DMT_SEQGER",
    totais: ["DMT_QTDITE"],
    rotulosInversos: { GERMAT: "Estrutura (KIT)", CADITE: "Usado em estruturas" },
    tela: TELA_DETMAT,
    relacoes: [
      {
        perfil: "CADITE",
        colunaOrigem: "DMT_ITESUB",
        colunaDestino: "ITE_CODITE",
        rotulo: "Cadastro do componente",
        inversoForaDoJoin: true,
        inversoVazioNormal: "Não é componente de nenhuma estrutura",
      },
      {
        perfil: "ITEGER",
        colunaOrigem: "DMT_ITESUB",
        colunaDestino: "ITE_CODITE",
        extras: [{ origem: "DMT_CODEMP", destino: "ITE_CODEMP" }],
        rotulo: "Preços e estoque do componente",
        inversoForaDoJoin: true,
        inversoVazioNormal: "Não é componente de nenhuma estrutura",
      },
    ],
  },
  {
    // preços, custos e saldo do item por empresa (uma linha por item e empresa)
    id: "ITEGER",
    nome: "Preços e estoque do item",
    assinatura: ["ITE_CODITE", "ITE_CODEMP", "ITE_SALDOS", "ITE_PRECUS"],
    colunasPadrao: [
      "ITE_CODITE", "ITE_CODEMP", "ITE_SALDOS", "ITE_PRECOM", "ITE_PRECUS", "ITE_PREULT", "ITE_PREMED",
      "ITE_DTAULT", "ITE_PREVE1", "ITE_PREVE2", "ITE_ESTMIN", "ITE_ESTMAX", "ITE_LOCFIS", "ITE_ULTALT",
    ],
    colunasFixas: ["ITE_CODITE", "ITE_CODEMP"],
    colunaTitulo: "ITE_CODITE",
    chave: "ITE_CODITE",
    chaveExtras: ["ITE_CODEMP"],
    // o cadastro do item vem pelo inverso da relação CADITE → ITEGER
    rotulosInversos: { CADITE: "Cadastro do item", GERMAT: "Estrutura (KIT)", DETMAT: "Usado em estruturas" },
    tela: TELA_ITEGER,
  },
  {
    id: "CADMAR",
    nome: "Cadastro de marcas",
    assinatura: ["MAR_CODMAR", "MAR_DESMAR"],
    colunasPadrao: ["MAR_CODMAR", "MAR_DESMAR", "MAR_CODEMP", "MAR_CODGRU", "MAR_FATCUS", "MAR_ATIVA_", "MAR_CODVEL", "MAR_ULTALT"],
    colunasFixas: ["MAR_CODMAR", "MAR_DESMAR"],
    colunaTitulo: "MAR_CODMAR",
    colunaNome: "MAR_DESMAR",
    chave: "MAR_CODMAR",
    rotulosInversos: { CADITE: "Itens da marca" },
  },
  {
    id: "CADCLI",
    nome: "Cadastro de clientes",
    assinatura: ["CLI_CODCLI", "CLI_CGCCPF"],
    // CLI_CGCCPF = tipo de pessoa (1 = CNPJ, 2 = CPF); o número do CPF/CNPJ fica em CLI_C_G_C_
    colunasPadrao: ["CLI_CODCLI", "CLI_NOMCLI", "CLI_CGCCPF", "CLI_C_G_C_"],
    colunasFixas: ["CLI_CODCLI"],
    colunaTitulo: "CLI_CODCLI",
    colunaNome: "CLI_NOMCLI",
    chave: "CLI_CODCLI",
    rotulosInversos: { FATGOR: "Pedidos do cliente" },
  },
  // Cadastros apontados pelo pedido (Ver também → Cadastros). Reconhecidos só pela coluna-chave;
  // o nome vai para a Tela do pedido ao lado do código (coluna de nome achada pelo prefixo da tabela).
  ...CADASTROS_SIMPLES.map(
    ([id, nome, chave]): Perfil => ({ id, nome, assinatura: [chave], colunaTitulo: chave, chave, colunasFixas: [chave] }),
  ),
  {
    // Força de Vendas (app de terceiros, no banco do ERP): cabeçalho do pedido digitado pelo vendedor.
    // Quando importado (IMPORTADO = S), vira a FATGOR com FGO_NUMPOK = NUMEROPEDIDO; não passa pelas HUBCIT_*
    id: "FSPEDIDOCAB",
    nome: "Força de Vendas – Pedido",
    assinatura: ["NUMEROPEDIDO", "CODIGOCLIENTE", "IMPORTADO", "TOTALLIQUIDO"],
    destaque: { coluna: "NUMEROPEDIDO", rotulo: "NUMPOK" },
    colunasPadrao: [
      "NUMEROPEDIDO", "DATAPEDIDO", "CODIGOEMPRESA", "CODIGOCLIENTE", "CPFCNPJ", "CODIGOVENDEDOR",
      "TOTALBRUTO", "TOTALLIQUIDO", "LIBERADO", "IMPORTADO", "DATAIMPORTACAO", "HORAIMPORTACAO",
      "LIBPOK", "STATUSIMP", "TENTATIVASGRAVACAO", "DATAINCLUSAO",
    ],
    colunasFixas: ["NUMEROPEDIDO"],
    colunaTitulo: "NUMEROPEDIDO",
    chave: "NUMEROPEDIDO",
    graficoSugerido: { modo: "contagem", categoria: "IMPORTADO" },
    rotulosInversos: { FATGOR: "Pedido no Autcom (FATGOR)" },
    relacoes: [
      { perfil: "FSPEDIDOITENS", colunaOrigem: "NUMEROPEDIDO", colunaDestino: "NUMEROPEDIDO", rotulo: "Itens do pedido" },
      // produtos tintométricos do pedido (cor preparada): ficam numa tabela à parte
      { perfil: "FSPEDIDOITENSTINTA", colunaOrigem: "NUMEROPEDIDO", colunaDestino: "NUMEROPEDIDO", rotulo: "Itens tintométricos" },
      // cliente cadastrado no app (código C…): fica na FSCLIENTE até ser importado para a CADCLI
      { perfil: "FSCLIENTE", colunaOrigem: "CODIGOCLIENTE", colunaDestino: "CLI_CODIGOCLIENTE", rotulo: "Cliente novo do app" },
    ],
    // os códigos vêm do Autcom (cliente, vendedor, empresa…): SELECT individual em "Ver também"
    cadastros: [
      { coluna: "CODIGOCLIENTE", tabela: "CADCLI", colunaTabela: "CLI_CODCLI", rotulo: "Cliente" },
      { coluna: "CODIGOVENDEDOR", tabela: "CADOPE", colunaTabela: "OPE_CODOPE", rotulo: "Vendedor" },
      { coluna: "CODIGOEMPRESA", tabela: "CADEMP", colunaTabela: "EMP_CODEMP", rotulo: "Empresa" },
      { coluna: "CODCONDPGTO", tabela: "CADCND", colunaTabela: "CND_CODIGO", rotulo: "Condição de pagamento" },
      { coluna: "CODFORMAPGTO", tabela: "CADFPG", colunaTabela: "FPG_CODIGO", rotulo: "Forma de pagamento" },
      { coluna: "CODTRANSPORTADORA", tabela: "CADTRA", colunaTabela: "TRA_CODTRA", rotulo: "Transportadora", grupo: "Transportadora" },
      { coluna: "CODTRANSPORTADORA2", tabela: "CADTRA", colunaTabela: "TRA_CODTRA", rotulo: "Transportadora 2", grupo: "Transportadora" },
    ],
    tela: {
      titulo: "Pedido Força de Vendas",
      etapas: [
        // tempos de cada trecho: no Diagnóstico ("Tempo do pedido")
        { rotulo: "Finalizado no app", coluna: "HORAFINAL", detalhes: [{ coluna: "DATAPEDIDO", rotulo: "Em", hora: "HORAFINAL" }] },
        { rotulo: "Recebido no banco", coluna: "DATAINCLUSAO", detalhes: [{ coluna: "DATAINCLUSAO", rotulo: "Em" }] },
        { rotulo: "Liberado", coluna: "LIBERADO", feito: ["S"] },
        {
          rotulo: "Importado",
          coluna: "IMPORTADO",
          feito: ["S"],
          detalhes: [{ coluna: "DATAIMPORTACAO", rotulo: "Em", hora: "HORAIMPORTACAO" }],
        },
      ],
      subtitulo: [
        { coluna: "NUMEROPEDIDO", rotulo: "App", formato: "appForcaVendas" },
        { coluna: "CODIGOEMPRESA", rotulo: "Empresa" },
        { coluna: "CODIGOCLIENTE", rotulo: "Cliente" },
        { coluna: "CPFCNPJ", rotulo: "CPF/CNPJ" },
        { coluna: "CODIGOVENDEDOR", rotulo: "Vendedor" },
        { coluna: "DATAPEDIDO", rotulo: "Data do pedido" },
      ],
      status: [
        { coluna: "LIBERADO", rotulo: "Liberado", valores: { S: { texto: "Sim", cor: "verde" }, N: { texto: "Não", cor: "amarelo" } } },
        { coluna: "IMPORTADO", rotulo: "Importado", valores: { S: { texto: "Sim", cor: "verde" }, N: { texto: "Não", cor: "amarelo" } } },
        { coluna: "CLIENTERETIRA", rotulo: "Cliente retira", valores: { S: { texto: "Sim", cor: "azul" }, N: { texto: "Não", cor: "cinza" } } },
      ],
      indicadores: [
        {
          coluna: "IMPORTADO",
          rotulo: "Importação para o Autcom",
          valores: { S: "Importado", N: "Não importado" },
          cores: { S: "verde", N: "amarelo" },
          detalhes: [
            { coluna: "DATAIMPORTACAO", rotulo: "Em", hora: "HORAIMPORTACAO" },
            { coluna: "STATUSIMP", rotulo: "Status" },
            { coluna: "TENTATIVASGRAVACAO", rotulo: "Tentativas de gravação" },
          ],
        },
        {
          coluna: "LIBPOK",
          rotulo: "Liberação (LIBPOK)",
          valores: SIM_NAO,
          cores: { S: "verde", N: "vermelho" },
          detalhes: [
            { coluna: "LIBPOKOPERADOR", rotulo: "Operador" },
            { coluna: "LIBPOKMOTIVO", rotulo: "Motivo" },
          ],
        },
        { coluna: "MOTIVOAUTORIZACAO", rotulo: "Motivo da autorização", cor: "amarelo", ocultarVazio: true, largo: true },
      ],
      destaques: [
        { coluna: "TOTALBRUTO", rotulo: "Total bruto", formato: "moeda" },
        { coluna: "TOTALLIQUIDO", rotulo: "Total líquido", formato: "moeda" },
        { coluna: "TOTALBONIFICACAO", rotulo: "Bonificação", formato: "moeda" },
        { coluna: "DESCONTOGERAL", rotulo: "Desconto geral", formato: "moeda" },
        { coluna: "VALORFRETE", rotulo: "Frete", formato: "moeda" },
      ],
      secoes: [
        {
          titulo: "Identificação",
          campos: [
            { coluna: "NUMEROPEDIDO", rotulo: "Nº do pedido (vira o FGO_NUMPOK)" },
            { coluna: "DATAPEDIDO", rotulo: "Data do pedido" },
            { coluna: "DATAPEDIDO", rotulo: "Finalizado no app", hora: "HORAFINAL" },
            { coluna: "DATAINCLUSAO", rotulo: "Recebido no banco (DATAINCLUSAO)" },
            { coluna: "CODIGOEMPRESA", rotulo: "Empresa" },
            { coluna: "CODIGOCLIENTE", rotulo: "Cliente" },
            { coluna: "CPFCNPJ", rotulo: "CPF/CNPJ" },
            { coluna: "CODIGOVENDEDOR", rotulo: "Vendedor" },
            { coluna: "CODORIGEM", rotulo: "Origem" },
          ],
        },
        {
          titulo: "Condições comerciais",
          campos: [
            { coluna: "CODTIPOPEDIDO", rotulo: "Tipo de pedido" },
            { coluna: "CODCONDPGTO", rotulo: "Condição de pagamento" },
            { coluna: "CODFORMAPGTO", rotulo: "Forma de pagamento" },
            { coluna: "PRAZOSFLEXIVEIS", rotulo: "Prazos flexíveis" },
            { coluna: "CODTABELAPRECO", rotulo: "Tabela de preço" },
            { coluna: "ESPECIE", rotulo: "Espécie" },
            { coluna: "ORDEMCOMPRA", rotulo: "Ordem de compra" },
            { coluna: "NUMPEDCOMPRA", rotulo: "Pedido de compra do cliente" },
            { coluna: "DATAFATURAMENTO", rotulo: "Data para faturamento" },
            { coluna: "DATAENTREGA", rotulo: "Data de entrega" },
            { coluna: "DATAPREVISAO", rotulo: "Previsão" },
          ],
        },
        {
          titulo: "Frete",
          campos: [
            { coluna: "TIPOFRETE", rotulo: "Tipo de frete" },
            { coluna: "CODTRANSPORTADORA", rotulo: "Transportadora" },
            { coluna: "CODTRANSPORTADORA2", rotulo: "Transportadora 2" },
            { coluna: "VALORFRETE", rotulo: "Valor do frete", formato: "moeda" },
            { coluna: "CLIENTERETIRA", rotulo: "Cliente retira", valores: SIM_NAO },
            { coluna: "CODIGOROTA", rotulo: "Rota" },
          ],
        },
        {
          titulo: "Valores, descontos e flex",
          campos: [
            { coluna: "TOTALBRUTO", rotulo: "Total bruto", formato: "moeda" },
            { coluna: "TOTALLIQUIDO", rotulo: "Total líquido", formato: "moeda" },
            { coluna: "TOTALBONIFICACAO", rotulo: "Bonificação", formato: "moeda" },
            { coluna: "DESCONTOGERAL", rotulo: "Desconto geral", formato: "moeda" },
            { coluna: "DESCONTOESPECIAL", rotulo: "Desconto especial", formato: "moeda" },
            { coluna: "DESPESASOPERACIONAIS", rotulo: "Despesas operacionais", formato: "moeda" },
            { coluna: "FATORFLEX", rotulo: "Fator flex" },
            { coluna: "VALORFLEX", rotulo: "Valor flex", formato: "moeda" },
          ],
        },
        {
          titulo: "Observações",
          campos: [
            { coluna: "OBSERVACAO1", rotulo: "Observação 1", largo: true },
            { coluna: "OBSERVACAO2", rotulo: "Observação 2", largo: true },
            { coluna: "EMAILCOPIAPEDIDO", rotulo: "E-mail para cópia do pedido", largo: true },
          ],
        },
        {
          titulo: "Importação",
          campos: [
            { coluna: "LIBERADO", rotulo: "Liberado", valores: SIM_NAO },
            { coluna: "IMPORTADO", rotulo: "Importado", valores: SIM_NAO },
            { coluna: "DATAIMPORTACAO", rotulo: "Importado em", hora: "HORAIMPORTACAO" },
            { coluna: "STATUSIMP", rotulo: "Status da importação" },
            { coluna: "TENTATIVASGRAVACAO", rotulo: "Tentativas de gravação" },
            { coluna: "LIBPOK", rotulo: "LIBPOK", valores: SIM_NAO },
            { coluna: "LIBPOKOPERADOR", rotulo: "Operador LIBPOK" },
            { coluna: "LIBPOKMOTIVO", rotulo: "Motivo LIBPOK", largo: true },
            { coluna: "OPEBAI", rotulo: "Operador da baixa" },
            { coluna: "MOTIVOAUTORIZACAO", rotulo: "Motivo da autorização", largo: true },
          ],
        },
        {
          titulo: "Visita",
          campos: [
            { coluna: "HORAINICIAL", rotulo: "Hora inicial", formato: "horaCompacta" },
            { coluna: "HORAFINAL", rotulo: "Hora final", formato: "horaCompacta" },
            { coluna: "CODPROFISSIONAL", rotulo: "Profissional" },
            { coluna: "CODTIPOATENDIMENTO", rotulo: "Tipo de atendimento" },
            { coluna: "VENDACOMABASTECIMENTO", rotulo: "Venda com abastecimento", valores: SIM_NAO },
          ],
        },
        {
          titulo: "Senhas de liberação",
          recolhida: true,
          campos: [
            { coluna: "SENHAAUTORIZACAO", rotulo: "Autorização" },
            { coluna: "SENHADESCONTOITENS", rotulo: "Desconto nos itens" },
            { coluna: "SENHADESCONTOTOTAL", rotulo: "Desconto total" },
            { coluna: "SENHADESCESPEXCEDIDO", rotulo: "Desconto especial excedido" },
            { coluna: "SENHAVERBAINSUFICIENTE", rotulo: "Verba insuficiente" },
            { coluna: "SENHALIMITECREDITO", rotulo: "Limite de crédito" },
            { coluna: "SENHATITULOPROTESTOCHEQUEDEV", rotulo: "Título protestado / cheque devolvido" },
            { coluna: "SENHAVALORMINBON", rotulo: "Valor mínimo de bonificação" },
            { coluna: "SENHAPERCMINBON", rotulo: "Percentual mínimo de bonificação" },
            { coluna: "SENHAVALORMINIMOPEDIDO", rotulo: "Valor mínimo do pedido" },
            { coluna: "SENHAVALORMINIMOPARC", rotulo: "Valor mínimo da parcela" },
            { coluna: "SENHAMARGEM", rotulo: "Margem" },
          ],
        },
        {
          titulo: "GPS",
          recolhida: true,
          noFim: true,
          campos: [
            { coluna: "LATITUDE", rotulo: "Latitude" },
            { coluna: "LONGITUDE", rotulo: "Longitude" },
            { coluna: "RAIO", rotulo: "Raio" },
            { coluna: "PRECISAO", rotulo: "Precisão" },
            { coluna: "ALTITUDE", rotulo: "Altitude" },
            { coluna: "VELOCIDADE", rotulo: "Velocidade" },
            { coluna: "STATUSGPS", rotulo: "Status do GPS" },
            { coluna: "PROVEDOR", rotulo: "Provedor" },
          ],
        },
      ],
    },
  },
  {
    // itens do pedido do Força de Vendas; o valor do item é QTDEVENDA × PRECOFINAL (não há coluna de total)
    id: "FSPEDIDOITENS",
    nome: "Força de Vendas – Itens do pedido",
    assinatura: ["NUMEROPEDIDO", "CODIGOPRODUTO", "QTDEVENDA", "PRECOFINAL"],
    colunasPadrao: [
      "NUMEROPEDIDO", "CODIGOPRODUTO", "QTDEVENDA", "PRECOTABELA", "DESCONTO", "PRECOVENDA",
      "DESCONTOPEDIDO", "DESCONTOESPECIAL", "PRECOFINAL", "TIPO", "PROMOCAO", "CODIGOEMPRESA", "OBSERVACAO",
    ],
    colunasFixas: ["CODIGOPRODUTO"],
    colunaTitulo: "CODIGOPRODUTO",
    // chave primária: pedido + produto + tipo + sequência do produto especial
    chave: "NUMEROPEDIDO",
    chaveExtras: ["CODIGOPRODUTO", "TIPO", "SEQPRODUTOESP"],
    totais: ["QTDEVENDA"],
    graficoSugerido: { modo: "soma", categoria: "CODIGOPRODUTO", valor: "QTDEVENDA" },
    rotulosInversos: { FSPEDIDOCAB: "Pedido (cabeçalho)" },
    relacoes: [
      // a CADITE não traz no JOIN dela todos os pedidos do Força de Vendas com o item
      { perfil: "CADITE", colunaOrigem: "CODIGOPRODUTO", colunaDestino: "ITE_CODITE", rotulo: "Cadastro do item", inversoForaDoJoin: true },
    ],
  },
  {
    // cliente cadastrado no app do Força de Vendas; ao ser importado vira cliente da CADCLI
    id: "FSCLIENTE",
    nome: "Força de Vendas – Cliente novo",
    assinatura: ["CLI_CODIGOCLIENTE", "CLI_IMPORTADO"],
    colunasPadrao: [
      "CLI_CODIGOCLIENTE", "CLI_NOMCLI", "CLI_FANSOB", "CLI_CGCCPF", "CLI_C_G_C_", "CLI_CIDADE", "CLI_CODVEN",
      "CLI_DTACAD", "CLI_LIBERADO", "CLI_IMPORTADO", "CLI_DATAIMPORTACAO", "CLI_HORAIMPORTACAO", "CLI_STATUSIMP",
    ],
    colunasFixas: ["CLI_CODIGOCLIENTE"],
    colunaTitulo: "CLI_CODIGOCLIENTE",
    colunaNome: "CLI_NOMCLI",
    chave: "CLI_CODIGOCLIENTE",
    graficoSugerido: { modo: "contagem", categoria: "CLI_IMPORTADO" },
    rotulosInversos: { FSPEDIDOCAB: "Pedidos do cliente" },
  },
  {
    // itens tintométricos do pedido do Força de Vendas (tinta com cor); sem código do produto, só a descrição
    id: "FSPEDIDOITENSTINTA",
    nome: "Força de Vendas – Itens tintométricos",
    assinatura: ["NUMEROPEDIDO", "DESCRICAOTINTA", "MD5KEY"],
    colunasPadrao: [
      "NUMEROPEDIDO", "DESCRICAOTINTA", "MD5KEY", "QTDEVENDA", "PRECOTABELA", "DESCONTO", "PRECOVENDA",
      "DESCONTOPEDIDO", "DESCONTOESPECIAL", "PRECOFINAL", "PROMOCAO", "LINHATINTA", "TIPOCOR",
      "CODEMBALAGEM", "VOLUME", "CODIGOEMPRESA", "OBSERVACAO",
    ],
    // MD5KEY identifica cada tinta do pedido (parte da chave): sempre à vista e em destaque
    colunasFixas: ["DESCRICAOTINTA", "MD5KEY"],
    colunaTitulo: "DESCRICAOTINTA",
    destaque: { coluna: "MD5KEY", rotulo: "MD5" },
    // chave primária: pedido + MD5KEY
    chave: "NUMEROPEDIDO",
    chaveExtras: ["MD5KEY"],
    totais: ["QTDEVENDA"],
    graficoSugerido: { modo: "soma", categoria: "DESCRICAOTINTA", valor: "QTDEVENDA" },
    rotulosInversos: { FSPEDIDOCAB: "Pedido (cabeçalho)" },
  },
  {
    // HUBCitel (banco do HUB, não do ERP): cabeçalho do pedido, pelo order_id sem prefixo
    id: "HUB_PEDIDOS",
    nome: "HUBCitel – Pedido",
    tabela: "pedidos",
    banco: "HUB",
    assinatura: ["id_hub", "order_id", "valor_total_liquido_receber"],
    colunasPadrao: [
      "order_id", "dominio", "status", "situacao", "data_pedido", "origem_pedido", "canal",
      "valor_itens", "valor_frete", "valor_total", "valor_total_liquido_receber", "modo_entrega",
      "transportadora_nome", "data_limite_envio",
    ],
    colunasFixas: ["order_id"],
    colunaTitulo: "order_id",
    chave: "order_id",
    graficoSugerido: { modo: "contagem", categoria: "status" },
    relacoes: [
      // pedido integrado no Autcom: FGO_NUMPOK = order_id com o prefixo do marketplace.
      // O HUB fica em outro servidor/banco: nunca entra em JOIN, só SELECT separado (Ver também)
      {
        perfil: "FATGOR",
        colunaOrigem: "order_id",
        colunaDestino: "FGO_NUMPOK",
        rotulo: "Pedido no Autcom (ERP)",
        chaveMarketplace: true,
        foraDoJoin: true,
        inversoForaDoJoin: true,
        vazioNormal: "Pedido ainda não integrado no Autcom (ou a aba da FATGOR é de outro pedido)",
      },
      // o mesmo order_id pode existir em mais de um domínio (cliente) do HUB
      {
        perfil: "HUB_ITENS_PEDIDOS",
        colunaOrigem: "order_id",
        colunaDestino: "order_id",
        extras: [{ origem: "dominio", destino: "dominio" }],
        rotulo: "Itens do pedido",
      },
    ],
    tela: TELA_HUB_PEDIDOS,
  },
  {
    // HUB: log de atualização de preço/estoque enviada aos marketplaces (nome do marketplace pelo JOIN com marketplaces)
    id: "HUB_LOG_MARKETPLACES",
    nome: "HUB – Log de atualização de anúncios",
    tabela: "atualizacao_marketplaces_log",
    banco: "HUB",
    assinatura: ["id_empresa", "marketplace_type", "produto_id_marketplace", "evento_status"],
    colunasPadrao: [
      "id", "id_empresa", "marketplace", "produto_codigo_externo", "produto_id_marketplace", "preco", "estoque",
      "estoque_real", "estoque_minimo", "evento_data", "evento_tipo", "evento_status",
      "evento_status_adicional_traduzido", "resolvido", "resolvido_data",
    ],
    colunasFixas: ["produto_id_marketplace"],
    colunaTitulo: "produto_id_marketplace",
    chave: "id",
    graficoSugerido: { modo: "contagem", categoria: "evento_status" },
    relacoes: [
      // vendas do mesmo anúncio no mesmo cliente (domínio) do HUB
      {
        perfil: "HUB_ITENS_PEDIDOS",
        colunaOrigem: "produto_id_marketplace",
        colunaDestino: "anuncio_id",
        extras: [{ origem: "id_empresa", destino: "dominio" }],
        rotulo: "Vendas do anúncio (HUBCitel)",
        foraDoJoin: true,
        semInverso: true,
        vazioNormal: "Nenhuma venda deste anúncio na aba de itens do HUB",
      },
      // item no Autcom (outro banco): só SELECT à parte em "Ver também"
      {
        perfil: "CADITE",
        colunaOrigem: "produto_codigo_externo",
        colunaDestino: "ITE_CODITE",
        rotulo: "Cadastro do item no Autcom (ERP)",
        foraDoJoin: true,
        semInverso: true,
      },
    ],
    tela: TELA_HUB_LOG_MARKETPLACES,
  },
  {
    id: "HUB_ITENS_PEDIDOS",
    nome: "HUBCitel – Itens do pedido",
    tabela: "itens_pedidos",
    banco: "HUB",
    assinatura: ["order_id", "codigo_item", "anuncio_id"],
    // status da venda logo no começo: na busca por item, cada linha é uma venda
    colunasPadrao: [
      "order_id", "data_pedido", "status_pedido", "order_status", "codigo_item", "quantidade",
      "valor_unitario", "taxa_venda", "valor_total_pedido", "nome", "anuncio_id", "tipo_anuncio", "ean",
    ],
    colunasFixas: ["order_id"],
    colunaTitulo: "order_id",
    chave: "id",
    totais: ["quantidade"],
    graficoSugerido: { modo: "soma", categoria: "codigo_item", valor: "quantidade" },
    rotulosInversos: { HUB_PEDIDOS: "Pedido (cabeçalho)" },
    tela: TELA_HUB_ITENS,
  },
];
