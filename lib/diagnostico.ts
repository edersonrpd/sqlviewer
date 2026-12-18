import type { Aba } from "./estado";
import { formatarData } from "./formatacao";
import { appForcaVendas, duracao, horaCompacta } from "./forcaVendas";
export { appForcaVendas };
import { resumirLog } from "./logs";
import { campoCSV } from "./exportar";
import { buscarPerfil, chaveRelacao, linhasLigadas } from "./perfis";
import { extrasLigacao, relacionadosDoRegistro } from "./relacionados";
import { decodificarChave } from "./chaveAcesso";
import { codigoNormalizado, digitos, lerNFe, type NFe } from "./nfe";
import { calcularSaldo, valorJson } from "./tela";
import type { ResultadoParse } from "./tipos";

/**
 * Diagnóstico automático: regras que olham o registro aberto na Tela e os
 * registros ligados nas outras abas e apontam inconsistências comuns.
 *
 * Para criar uma regra, acrescente uma função em REGRAS[<id do perfil>]. Ela
 * recebe o contexto (valores do registro e acesso às abas relacionadas) e
 * devolve achados, ou uma "pendência" quando a aba necessária não está aberta.
 */

export type NivelAchado = "erro" | "alerta" | "info" | "ok";
export type Achado = { nivel: NivelAchado; titulo: string; detalhe?: string };

export type Diagnostico = {
  achados: Achado[];
  /** verificações que dependem de abas não abertas (ex.: "Itens (FATDOR)") */
  pendentes: string[];
};

type Relacao = { dados: ResultadoParse; linhas: number[] };

export type Contexto = {
  /** valor com trim; null quando NULL ou vazio */
  texto: (coluna: string) => string | null;
  numero: (coluna: string) => number | null;
  existe: (coluna: string) => boolean;
  /** registros ligados na aba do perfil; null se a aba não está aberta */
  relacionado: (perfil: string) => Relacao | null;
  /** valor de uma coluna numa linha de outra aba */
  valorEm: (r: Relacao, i: number, coluna: string) => string | null;
  /**
   * XML da NF-e do pedido (FATGOR → LOGNFE pela fatura → XMLNFE pela chave). null quando
   * não há nota no log; `pendente` quando falta abrir a aba; `falta` quando o XML não veio.
   */
  nota: () => { nfe: NFe; chave: string } | { pendente: string } | { falta: string } | null;
  /**
   * Linhas de uma aba aberta do perfil com `coluna` = valor (sem precisar de relação direta,
   * ex.: componentes do KIT na DETMAT pelo AUTOINCREM da GERMAT); null se a aba não está aberta.
   */
  linhasEm: (perfil: string, coluna: string, valor: string | null) => Relacao | null;
  /** hora de referência (para "há quanto tempo"); a Tela usa a hora atual */
  agora: Date;
};

type Resultado = Achado | Achado[] | { pendente: string } | null;
type Regra = (c: Contexto) => Resultado;

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brl = (n: number) => moeda.format(n);
const iguais = (a: number, b: number) => Math.abs(a - b) < 0.005;
const qtd = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 4 });

/** Nota do pedido já lida, ou null quando a verificação não se aplica (sem fatura, sem nota, aba faltando). */
function notaLida(c: Contexto): { nfe: NFe; chave: string } | null {
  if (!c.texto("FGO_NUMFAT")) return null;
  const n = c.nota();
  return n && "nfe" in n ? n : null;
}

/** Soma quantidade e valor por código do item (sem zeros à esquerda). */
function somarPorCodigo(itens: { codigo: string; qtd: number; valor: number; descricao: string }[]) {
  const m = new Map<string, { qtd: number; valor: number; descricao: string }>();
  for (const i of itens) {
    const k = codigoNormalizado(i.codigo);
    const a = m.get(k) ?? { qtd: 0, valor: 0, descricao: i.descricao };
    a.qtd += i.qtd;
    a.valor += i.valor;
    m.set(k, a);
  }
  return m;
}

const REGRAS: Record<string, Regra[]> = {
  FATGOR: [
    // itens × total de produtos
    (c) => {
      const r = c.relacionado("FATDOR");
      if (!r) return { pendente: "Itens (FATDOR)" };
      if (r.linhas.length === 0) return { nivel: "erro", titulo: "Pedido sem itens na FATDOR" };
      const soma = r.linhas.reduce((s, i) => s + (Number(c.valorEm(r, i, "FDO_TOTITE")) || 0), 0);
      const totpro = c.numero("FGO_TOTPRO");
      if (totpro === null) return null;
      return iguais(soma, totpro)
        ? { nivel: "ok", titulo: `${r.linhas.length} item(ns) somam ${brl(soma)}, igual ao total de produtos` }
        : {
            nivel: "alerta",
            titulo: "Soma dos itens diferente do total de produtos",
            detalhe: `Itens (FDO_TOTITE): ${brl(soma)} · Total de produtos (FGO_TOTPRO): ${brl(totpro)} · diferença ${brl(soma - totpro)}`,
          };
    },

    // fatura × NF-e
    (c) => {
      const numfat = c.texto("FGO_NUMFAT");
      if (!c.existe("FGO_NUMFAT")) return null;
      if (!numfat) return { nivel: "info", titulo: "Pedido ainda sem fatura (FGO_NUMFAT vazio)" };
      const r = c.relacionado("LOGNFE");
      if (!r) return { pendente: "NF-e (LOGNFE)" };
      if (r.linhas.length === 0)
        return { nivel: "alerta", titulo: `Fatura ${numfat} sem registro na LOGNFE`, detalhe: "A NF-e pode não ter sido transmitida." };
      const autorizada = r.linhas.find((i) => c.valorEm(r, i, "NFE_DTAAUT") || /autorizad/i.test(c.valorEm(r, i, "NFE_OBSERV") ?? ""));
      if (autorizada !== undefined) {
        const dta = c.valorEm(r, autorizada, "NFE_DTAAUT");
        return { nivel: "ok", titulo: `NF-e ${numfat} autorizada${dta ? ` em ${formatarData(dta)} ${dta.slice(11)}` : ""}` };
      }
      const i = r.linhas[0];
      return {
        nivel: "alerta",
        titulo: `NF-e ${numfat} sem autorização registrada`,
        detalhe: `Status: ${c.valorEm(r, i, "NFE_STATUS") ?? "—"} · Retorno: ${c.valorEm(r, i, "NFE_OBSERV") ?? "—"}`,
      };
    },

    // fila do faturamento automático: só informa o que está gravado na FATAUT.
    // As regras de entrada estão na procedure de cada cliente, então não são verificadas aqui.
    (c) => {
      const r = c.relacionado("FATAUT");
      if (!r) return null;
      if (r.linhas.length === 0)
        return { nivel: "info", titulo: "Pedido não está na FATAUT", detalhe: "Se o cliente usa faturamento automático, confira as regras na procedure dele." };
      const i = r.linhas[0];
      const dta = c.valorEm(r, i, "FAT_DTAINS");
      const numfat = c.valorEm(r, i, "FAT_NUMFAT");
      // última mensagem do robô (ex.: "Data ainda não permitida para faturamento…") e quantas vezes repetiu
      const log = resumirLog(c.valorEm(r, i, "FAT_LOGMSG"));
      const ultima = log.ultima ? log.mensagens.find((m) => m.texto === log.ultima!.texto)! : null;
      const partes = [
        numfat ? `Fatura ${numfat}` : "Ainda sem fatura pela fila",
        ultima ? `Último log ${log.ultima!.quando}: ${ultima.texto}${ultima.qtd > 1 ? ` (${ultima.qtd}×)` : ""}` : null,
        r.linhas.length > 1 ? `${r.linhas.length} registros na FATAUT para este pedido` : null,
      ];
      return {
        nivel: "info",
        titulo: `Inserido na FATAUT${dta ? ` em ${formatarData(dta)} ${dta.slice(11)}`.trimEnd() : ""}`,
        detalhe: partes.filter(Boolean).join(" · "),
      };
    },

    // valor faturado × valor contábil
    (c) => {
      if (!c.texto("FGO_NUMFAT")) return null;
      const valfat = c.numero("FGO_VALFAT");
      const vlrcon = c.numero("FGO_VLRCON");
      if (valfat === null || vlrcon === null) return null;
      return iguais(valfat, vlrcon)
        ? { nivel: "ok", titulo: `Valor faturado igual ao valor contábil (${brl(vlrcon)})` }
        : {
            nivel: "alerta",
            titulo: "Valor faturado diferente do valor contábil",
            detalhe: `Faturado (FGO_VALFAT): ${brl(valfat)} · Contábil (FGO_VLRCON): ${brl(vlrcon)}`,
          };
    },

    // pedido vindo do Força de Vendas: app de origem pelo prefixo do NUMPOK
    (c) => {
      const fv = c.relacionado("FSPEDIDOCAB");
      if (!fv || fv.linhas.length === 0) return null;
      const app = appForcaVendas(c.texto("FGO_NUMPOK"));
      return app ? { nivel: "info", titulo: `Pedido do Força de Vendas, app ${app}` } : null;
    },

    // pedido de e-commerce sem NUMPOK
    (c) => {
      const mensagens = ["FGO_MEN001", "FGO_MEN002", "FGO_MENEXP"].map((m) => c.texto(m) ?? "").join(" ");
      if (!/E-?COMMERCE/i.test(mensagens)) return null;
      return c.texto("FGO_NUMPOK")
        ? { nivel: "ok", titulo: "Pedido de e-commerce com NUMPOK" }
        : { nivel: "erro", titulo: "Pedido de e-commerce sem NUMPOK", detalhe: "A mensagem indica e-commerce, mas FGO_NUMPOK está vazio." };
    },

    // adiantamento do pedido
    (c) => {
      const r = c.relacionado("ADTCLI");
      if (!r) return { pendente: "Adiantamentos (ADTCLI)" };
      const numdoc = c.texto("FGO_NUMDOC");
      // lançamentos deste pedido (ADT_NUMDOC); sem a coluna, considera o extrato do cliente
      const temNumdoc = r.dados.colunas.some((col) => col.nome === "ADT_NUMDOC");
      const linhas = temNumdoc ? r.linhas.filter((i) => c.valorEm(r, i, "ADT_NUMDOC") === numdoc) : r.linhas;
      const escopo = temNumdoc ? "do pedido" : "do cliente";
      if (linhas.length === 0) return { nivel: "info", titulo: `Sem adiantamentos ${escopo}` };
      const cfg = buscarPerfil("ADTCLI")?.saldo;
      const s = cfg ? calcularSaldo(r.dados, linhas, cfg) : null;
      if (!s) return null;
      const detalhe = `${linhas.length} lançamento(s) · créditos ${brl(s.creditos)} · débitos ${brl(s.debitos)}`;
      return s.saldo === 0
        ? { nivel: "ok", titulo: `Adiantamento ${escopo} zerado`, detalhe }
        : { nivel: "alerta", titulo: `Saldo de adiantamento ${escopo}: ${brl(s.saldo)}`, detalhe };
    },

    // XML da NF-e: autorização e chave
    (c) => {
      if (!c.texto("FGO_NUMFAT")) return null;
      const n = c.nota();
      if (!n) return null;
      if ("pendente" in n) return n;
      if ("falta" in n) return { nivel: "alerta", titulo: "XML da NF-e não encontrado", detalhe: n.falta };
      const { nfe, chave } = n;
      const prot = nfe.protocolo;
      if (nfe.chave && nfe.chave !== chave)
        return { nivel: "erro", titulo: "XML de outra nota", detalhe: `Chave no XML: ${nfe.chave} · NFE_ACESSO no log: ${chave}` };
      if (!prot) return { nivel: "alerta", titulo: "XML sem protocolo de autorização", detalhe: "O XML gravado não tem o protNFe (só a nota assinada)." };
      return prot.cStat === "100"
        ? { nivel: "ok", titulo: `XML autorizado (cStat 100), protocolo ${prot.nProt}` }
        : { nivel: "erro", titulo: `XML com situação ${prot.cStat}: ${prot.xMotivo}`, detalhe: "A nota autorizada tem cStat 100." };
    },

    // XML: valor da nota × valor faturado do pedido
    (c) => {
      const n = notaLida(c);
      if (!n) return null;
      const vNF = n.nfe.totais.vNF;
      const [col, valor] = c.numero("FGO_VALFAT") !== null ? ["FGO_VALFAT", c.numero("FGO_VALFAT")!] : ["FGO_VLRCON", c.numero("FGO_VLRCON")];
      if (valor === null) return null;
      return iguais(vNF, valor)
        ? { nivel: "ok", titulo: `Valor da nota no XML igual ao do pedido (${brl(vNF)})` }
        : {
            nivel: "alerta",
            titulo: "Valor da nota no XML diferente do pedido",
            detalhe: `XML (vNF): ${brl(vNF)} · Pedido (${col}): ${brl(valor)} · Diferença: ${brl(vNF - valor)}`,
          };
    },

    // XML: itens da nota × itens do pedido
    (c) => {
      const n = notaLida(c);
      const r = c.relacionado("FATDOR");
      if (!n || !r || r.linhas.length === 0) return null;
      const doXml = somarPorCodigo(n.nfe.itens.map((i) => ({ codigo: i.cProd, qtd: i.qCom, valor: i.vProd, descricao: i.xProd })));
      const doPedido = somarPorCodigo(
        r.linhas.map((i) => ({
          codigo: c.valorEm(r, i, "FDO_CODITE") ?? "",
          qtd: Number(c.valorEm(r, i, "FDO_QTDITE")) || 0,
          valor: Number(c.valorEm(r, i, "FDO_TOTITE")) || 0,
          descricao: c.valorEm(r, i, "FDO_DESCRI") ?? "",
        })),
      );
      const diferencas: string[] = [];
      for (const [k, p] of doPedido) {
        const x = doXml.get(k);
        if (!x) diferencas.push(`Item ${k} (${p.descricao || "sem descrição"}) não está no XML`);
        else if (!iguais(x.qtd, p.qtd)) diferencas.push(`Item ${k}: quantidade ${qtd(x.qtd)} no XML, ${qtd(p.qtd)} no pedido`);
        else if (!iguais(x.valor, p.valor)) diferencas.push(`Item ${k}: valor ${brl(x.valor)} no XML, ${brl(p.valor)} no pedido`);
      }
      for (const [k, x] of doXml) if (!doPedido.has(k)) diferencas.push(`Item ${k} (${x.descricao}) está no XML, mas não no pedido`);
      if (diferencas.length === 0) return { nivel: "ok", titulo: `${n.nfe.itens.length} item(ns) do XML iguais aos do pedido (código, quantidade e valor)` };
      return {
        nivel: "alerta",
        titulo: `Itens do XML diferentes do pedido (${diferencas.length})`,
        detalhe: diferencas.slice(0, 6).join(" · ") + (diferencas.length > 6 ? ` · e mais ${diferencas.length - 6}` : ""),
      };
    },

    // XML: destinatário × cliente e endereço de entrega do pedido
    (c) => {
      const n = notaLida(c);
      if (!n) return null;
      const dest = n.nfe.destinatario;
      const cli = c.relacionado("CADCLI");
      const doCli = (col: string) => (cli && cli.linhas.length ? c.valorEm(cli, cli.linhas[0], col) : null);
      const conferidos: string[] = [];
      const diferencas: string[] = [];
      const conferir = (rotulo: string, xml: string, outro: string | null, origem: string) => {
        const [a, b] = [digitos(xml), digitos(outro)];
        if (!a || !b) return;
        conferidos.push(rotulo);
        if (a !== b) diferencas.push(`${rotulo}: ${xml} no XML, ${outro} em ${origem}`);
      };
      // no CADCLI, CLI_CGCCPF é o tipo de pessoa (1 = CNPJ, 2 = CPF); o número fica em CLI_C_G_C_
      conferir("CPF/CNPJ", dest.doc, doCli("CLI_C_G_C_"), "CLI_C_G_C_");
      const tipo = doCli("CLI_CGCCPF");
      const docXml = digitos(dest.doc);
      if ((tipo === "1" || tipo === "2") && docXml) {
        conferidos.push("tipo de pessoa");
        const esperado = tipo === "1" ? 14 : 11;
        if (docXml.length !== esperado)
          diferencas.push(`Tipo de pessoa: ${docXml.length === 14 ? "CNPJ" : "CPF"} no XML, ${tipo === "1" ? "CNPJ" : "CPF"} no cadastro (CLI_CGCCPF = ${tipo})`);
      }
      conferir("CEP do destinatário", dest.endereco?.CEP ?? "", doCli("CLI_C_E_P_"), "CLI_C_E_P_");
      conferir("CEP de entrega", (n.nfe.entrega ?? dest.endereco)?.CEP ?? "", c.texto("FGO_CEPETR"), "FGO_CEPETR (entrega do pedido)");
      if (conferidos.length === 0) return cli ? null : { pendente: "Destinatário do XML (CADCLI)" };
      return diferencas.length === 0
        ? { nivel: "ok", titulo: `Destinatário do XML confere (${conferidos.join(", ")})` }
        : { nivel: "alerta", titulo: "Destinatário do XML diferente do cadastro/pedido", detalhe: diferencas.join(" · ") };
    },

    // frete: JSON do HUB × pedido × XML
    (c) => {
      const r = c.relacionado("HUBCIT_LOGPED");
      if (!r || r.linhas.length === 0) return null;
      const hub = Number(valorJson(c.valorEm(r, r.linhas[0], "LOG_JSON"), "totalFreightPrice"));
      const pedido = c.numero("FGO_TOTFRE");
      if (!Number.isFinite(hub) || pedido === null) return null;
      const xml = notaLida(c)?.nfe.totais.vFrete;
      const partes = [`HUB (totalFreightPrice): ${brl(hub)}`, `Pedido (FGO_TOTFRE): ${brl(pedido)}`, ...(xml === undefined ? [] : [`XML (vFrete): ${brl(xml)}`])];
      if (iguais(hub, pedido) && (xml === undefined || iguais(xml, pedido))) return hub === 0 ? null : { nivel: "ok", titulo: `Frete igual no HUB e no pedido (${brl(hub)})` };
      return {
        nivel: "info",
        titulo: "Frete do HUB diferente do pedido",
        detalhe: `${partes.join(" · ")}. No marketplace o frete pago pelo cliente pode ficar fora da nota; confira se o pedido devia levá-lo.`,
      };
    },
  ],
};


/* ---------------------------------------------------- apoio às regras */

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** "2026-12-01 13:11:01" (ou "01/12/2026 13:11:01") como Date local; null se não for data/hora. */
function dataDoBanco(v: string | null): Date | null {
  if (!v) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(v);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  m = /^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(v);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  return null;
}

/** Tempo decorrido legível ("40 min", "5 h", "3 dias"). */
function decorrido(de: Date, ate: Date): { horas: number; texto: string } {
  const min = Math.max(0, Math.round((ate.getTime() - de.getTime()) / 60000));
  const horas = min / 60;
  const texto = min < 60 ? `${min} min` : horas < 48 ? `${Math.floor(horas)} h` : `${Math.floor(horas / 24)} dias`;
  return { horas, texto };
}

/** Dígito verificador de GTIN/EAN (8, 12, 13 ou 14 dígitos). */
export function gtinValido(codigo: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(codigo)) return false;
  const d = codigo.split("").map(Number);
  const dv = d.pop()!;
  const soma = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (soma % 10)) % 10 === dv;
}

/** Orientação para os motivos de rejeição mais comuns (pelo texto do retorno da SEFAZ). */
const DICAS_REJEICAO: [RegExp, string][] = [
  [/duplicidade/, "A SEFAZ já tem uma nota com este número e série: consulte a chave na SEFAZ antes de retransmitir (pode já estar autorizada)."],
  [/certificado/, "Problema com o certificado digital da empresa (vencido ou não instalado)."],
  [/\bie\b|inscricao estadual/, "Confira a inscrição estadual do destinatário no cadastro do cliente."],
  [/\bncm\b/, "Confira o NCM do item no cadastro (CADITE, ITE_CLAIPI)."],
  [/\bcfop\b/, "Confira o CFOP da operação (natureza e UF de destino)."],
  [/\bcep\b|municipio|endereco/, "Confira o endereço/CEP/município do destinatário."],
  [/data de emissao|atrasad|posterior/, "Data/hora de emissão fora do prazo aceito pela SEFAZ."],
  [/total|valor|soma/, "Totais da nota não conferem com a soma dos itens/impostos."],
];

const ESTADO_NFE: [RegExp, "autorizada" | "cancelada" | "rejeitada" | "processando"][] = [
  [/cancel/, "cancelada"],
  [/denega|rejei|duplicidade|erro|falha/, "rejeitada"],
  [/autoriza/, "autorizada"],
  [/process|lote|aguard/, "processando"],
];

function estadoDoRetorno(retorno: string | null): (typeof ESTADO_NFE)[number][1] | null {
  const t = semAcento(retorno ?? "");
  return t ? (ESTADO_NFE.find(([re]) => re.test(t))?.[1] ?? null) : null;
}

/* --------------------------------------------- regras de outras tabelas */

const REGRAS_LOGNFE: Regra[] = [
  // situação pelo retorno da SEFAZ
  (c) => {
    const retorno = c.texto("NFE_OBSERV");
    const dta = c.texto("NFE_DTAAUT");
    const estado = estadoDoRetorno(retorno) ?? (dta ? "autorizada" : null);
    if (estado === "autorizada") return { nivel: "ok", titulo: `NF-e autorizada${dta ? ` em ${formatarData(dta)} ${dta.slice(11)}`.trimEnd() : ""}` };
    if (estado === "cancelada") return { nivel: "alerta", titulo: "NF-e cancelada", detalhe: retorno ?? undefined };
    if (estado === "rejeitada") {
      const dica = DICAS_REJEICAO.find(([re]) => re.test(semAcento(retorno!)))?.[1];
      return { nivel: "erro", titulo: `NF-e rejeitada: ${retorno}`, detalhe: dica ?? "Corrija o motivo informado pela SEFAZ e retransmita a nota." };
    }
    const inicio = dataDoBanco(c.texto("NFE_HORINI"));
    const tempo = inicio ? decorrido(inicio, c.agora) : null;
    if (estado === "processando" || c.texto("NFE_EMPROC"))
      return {
        nivel: tempo && tempo.horas >= 1 ? "erro" : "alerta",
        titulo: `NF-e em processamento${tempo ? ` há ${tempo.texto}` : ""}`,
        detalhe: "Sem retorno final da SEFAZ. Se passar de alguns minutos, consulte o recibo/chave na SEFAZ.",
      };
    return { nivel: "alerta", titulo: "NF-e sem retorno da SEFAZ", detalhe: "Sem data de autorização (NFE_DTAAUT) e sem retorno (NFE_OBSERV): a nota pode não ter sido transmitida." };
  },

  // chave de acesso: dígito verificador e número/série iguais aos do log
  (c) => {
    const chave = c.texto("NFE_ACESSO");
    if (!chave) return c.existe("NFE_ACESSO") ? { nivel: "alerta", titulo: "NF-e sem chave de acesso (NFE_ACESSO vazio)" } : null;
    const k = decodificarChave(chave);
    if (!k) return { nivel: "erro", titulo: "Chave de acesso inválida", detalhe: `NFE_ACESSO não tem 44 dígitos: ${chave}` };
    if (!k.dvOk) return { nivel: "erro", titulo: "Chave de acesso com dígito verificador inválido", detalhe: `Esperado ${k.dvCalculado}, gravado ${k.dv}.` };
    const numdoc = c.texto("NFE_NUMDOC");
    const serie = c.texto("NFE_SERIE_");
    const difs = [
      numdoc && Number(numdoc) !== Number(k.numero) ? `número ${k.numero} na chave, ${numdoc} no log` : null,
      serie && /^\d+$/.test(serie) && Number(serie) !== Number(k.serie) ? `série ${k.serie} na chave, ${serie} no log` : null,
    ].filter(Boolean);
    return difs.length
      ? { nivel: "alerta", titulo: "Chave de acesso de outra nota", detalhe: difs.join(" · ") }
      : { nivel: "ok", titulo: `Chave de acesso válida (${k.modelo}, série ${k.serie}, nº ${k.numero}, ${k.uf})` };
  },

  // XML gravado (XMLNFE) × situação do log
  (c) => {
    const r = c.relacionado("XMLNFE");
    if (!r) return c.texto("NFE_ACESSO") ? { pendente: "XML da NF-e (XMLNFE)" } : null;
    const autorizadaNoLog = (estadoDoRetorno(c.texto("NFE_OBSERV")) ?? (c.texto("NFE_DTAAUT") ? "autorizada" : null)) === "autorizada";
    if (r.linhas.length === 0)
      return autorizadaNoLog ? { nivel: "alerta", titulo: "NF-e autorizada sem XML na XMLNFE", detalhe: "O XML autorizado não foi gravado (ou é de outra chave)." } : null;
    const nfe = lerNFe(c.valorEm(r, r.linhas[0], "NFE_ARQXML"));
    if (!nfe) return { nivel: "erro", titulo: "XML da XMLNFE não é um XML de NF-e válido" };
    const cStat = nfe.protocolo?.cStat;
    if (autorizadaNoLog && cStat !== "100")
      return { nivel: "erro", titulo: "Log diz autorizada, mas o XML não tem a autorização", detalhe: cStat ? `cStat ${cStat}: ${nfe.protocolo!.xMotivo}` : "XML sem protocolo (protNFe)." };
    if (!autorizadaNoLog && cStat === "100")
      return { nivel: "alerta", titulo: "XML autorizado, mas o log não está como autorizado", detalhe: `Protocolo ${nfe.protocolo!.nProt}. O retorno pode não ter sido gravado no log.` };
    return { nivel: "ok", titulo: `XML gravado${cStat ? ` (cStat ${cStat})` : ""}, de acordo com o log` };
  },

  // pedido da nota
  (c) => {
    if (!c.texto("NFE_NUMDOC")) return null;
    const r = c.relacionado("FATGOR");
    if (!r) return { pendente: "Pedido (FATGOR)" };
    if (r.linhas.length === 0)
      return { nivel: "alerta", titulo: "Nenhum pedido com esta fatura", detalhe: "Nenhum registro da FATGOR com FGO_NUMFAT, cliente e empresa desta nota (pode ser nota avulsa ou de outro módulo)." };
    const docs = r.linhas.map((i) => c.valorEm(r, i, "FGO_NUMDOC")).filter(Boolean);
    return { nivel: "ok", titulo: `Pedido ${docs.join(", ")}` };
  },
];

const REGRAS_CADITE: Regra[] = [
  // cadastro: descrição, unidade, NCM e código de barras
  (c) => {
    const problemas: string[] = [];
    let nivel: NivelAchado = "alerta";
    if (c.existe("ITE_DESITE") && !c.texto("ITE_DESITE")) {
      problemas.push("sem descrição (ITE_DESITE)");
      nivel = "erro";
    }
    if (c.existe("ITE_CODUNI") && !c.texto("ITE_CODUNI")) problemas.push("sem unidade (ITE_CODUNI)");
    if (c.existe("ITE_CLAIPI")) {
      const ncm = digitos(c.texto("ITE_CLAIPI"));
      if (!ncm || /^0+$/.test(ncm)) problemas.push("NCM vazio ou zerado (ITE_CLAIPI)");
      else if (ncm.length !== 8) problemas.push(`NCM com ${ncm.length} dígitos (o NCM tem 8): ${c.texto("ITE_CLAIPI")}`);
    }
    // código de barras GS1 Brasil (789/790): confere o dígito verificador; códigos internos ficam de fora
    const barras = digitos(c.texto("ITE_CODBAR"));
    if (/^(789|790)/.test(barras) && !gtinValido(barras)) problemas.push(`código de barras ${barras} com dígito verificador inválido`);
    if (problemas.length === 0) return c.existe("ITE_CLAIPI") || c.existe("ITE_CODBAR") ? { nivel: "ok", titulo: "Cadastro fiscal do item preenchido (NCM, unidade, código de barras)" } : null;
    return { nivel, titulo: `Cadastro do item incompleto (${problemas.length})`, detalhe: problemas.join(" · ") };
  },

  // preços e estoque (ITEGER, uma linha por empresa)
  (c) => {
    const r = c.relacionado("ITEGER");
    if (!r) return { pendente: "Preços e estoque (ITEGER)" };
    if (r.linhas.length === 0) return { nivel: "alerta", titulo: "Item sem registro de preços e estoque (ITEGER) nesta empresa" };
    const num = (i: number, col: string) => {
      const v = c.valorEm(r, i, col);
      return v === null || !Number.isFinite(Number(v)) ? null : Number(v);
    };
    const problemas: string[] = [];
    for (const i of r.linhas) {
      const emp = c.valorEm(r, i, "ITE_CODEMP");
      const onde = r.linhas.length > 1 && emp ? ` (empresa ${emp})` : "";
      const saldo = num(i, "ITE_SALDOS");
      const custo = num(i, "ITE_PRECUS");
      const venda = num(i, "ITE_PREVE1");
      if (saldo !== null && saldo < 0) problemas.push(`estoque negativo: ${qtd(saldo)}${onde}`);
      if (custo !== null && custo === 0) problemas.push(`custo zerado (ITE_PRECUS)${onde}`);
      if (venda !== null && venda === 0) problemas.push(`preço de venda zerado (ITE_PREVE1)${onde}`);
      if (custo && venda && venda < custo) problemas.push(`preço de venda ${brl(venda)} abaixo do custo ${brl(custo)}${onde}`);
    }
    return problemas.length
      ? { nivel: "alerta", titulo: `Preços e estoque com problema (${problemas.length})`, detalhe: problemas.join(" · ") }
      : { nivel: "ok", titulo: `Preços e estoque sem problema (${r.linhas.length} empresa(s))` };
  },

  // KIT: estrutura com componentes
  (c) => {
    const kit = c.relacionado("GERMAT");
    if (!kit || kit.linhas.length === 0) return null;
    const seq = c.valorEm(kit, kit.linhas[0], "AUTOINCREM");
    const comp = c.linhasEm("DETMAT", "DMT_SEQGER", seq);
    if (!comp) return { pendente: "Componentes do KIT (DETMAT)" };
    if (comp.linhas.length === 0) return { nivel: "erro", titulo: "KIT sem componentes", detalhe: "Há estrutura na GERMAT, mas nenhum componente na DETMAT: o KIT não baixa estoque nem compõe custo." };
    const zerados = comp.linhas.filter((i) => !(Number(c.valorEm(comp, i, "DMT_QTDITE")) > 0)).map((i) => c.valorEm(comp, i, "DMT_ITESUB"));
    return zerados.length
      ? { nivel: "alerta", titulo: "Componente do KIT com quantidade zerada", detalhe: `Componente(s): ${zerados.join(", ")}` }
      : { nivel: "ok", titulo: `KIT com ${comp.linhas.length} componente(s)` };
  },
];

const REGRAS_FATAUT: Regra[] = [
  // situação na fila: faturado ou aguardando, com a última mensagem do robô
  (c) => {
    const numfat = c.texto("FAT_NUMFAT");
    const retorno = c.texto("FAT_RETNFE");
    if (numfat) {
      if (retorno && estadoDoRetorno(retorno) === "rejeitada") return { nivel: "erro", titulo: `Faturado na fatura ${numfat}, mas a NF-e foi rejeitada`, detalhe: retorno };
      return { nivel: "ok", titulo: `Faturado pela fila na fatura ${numfat}${c.texto("FAT_SERFAT") ? `, série ${c.texto("FAT_SERFAT")}` : ""}` };
    }
    const log = resumirLog(c.texto("FAT_LOGMSG"));
    const inserido = dataDoBanco(c.texto("FAT_DTAINS"));
    const tempo = inserido ? decorrido(inserido, c.agora) : null;
    const ultima = log.ultima ? log.mensagens.find((m) => m.texto === log.ultima!.texto)! : null;
    const detalhe = [
      ultima ? `Último log ${log.ultima!.quando}: ${ultima.texto}${ultima.qtd > 1 ? ` (${ultima.qtd}×)` : ""}` : "O robô ainda não gravou log para este pedido.",
      inserido ? `Inserido em ${formatarData(c.texto("FAT_DTAINS")!)} ${c.texto("FAT_DTAINS")!.slice(11)}`.trimEnd() : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const texto = semAcento(ultima?.texto ?? "");
    // espera prevista (data de coleta/agendamento) não é erro
    if (/ainda nao permitida|aguardando|agendad/.test(texto)) return { nivel: "info", titulo: `Aguardando na fila${tempo ? ` há ${tempo.texto}` : ""} (espera prevista)`, detalhe };
    if (/erro|falha|exception|nao foi possivel|invalid|rejei/.test(texto)) return { nivel: "erro", titulo: "Fila parada por erro do robô", detalhe };
    return { nivel: tempo && tempo.horas >= 24 ? "alerta" : "info", titulo: `Na fila sem fatura${tempo ? ` há ${tempo.texto}` : ""}`, detalhe };
  },

  // robô repetindo a mesma mensagem
  (c) => {
    if (c.texto("FAT_NUMFAT")) return null;
    const log = resumirLog(c.texto("FAT_LOGMSG"));
    const repetida = [...log.mensagens].sort((a, b) => b.qtd - a.qtd)[0];
    if (!repetida || repetida.qtd < 10) return null;
    return {
      nivel: "alerta",
      titulo: `O robô repetiu a mesma mensagem ${repetida.qtd} vezes`,
      detalhe: `De ${repetida.primeira} a ${repetida.ultima}: ${repetida.texto}`,
    };
  },

  // pedido da fila × FATGOR
  (c) => {
    const r = c.relacionado("FATGOR");
    if (!r) return { pendente: "Pedido (FATGOR)" };
    if (r.linhas.length === 0) return { nivel: "erro", titulo: "Pedido da fila não encontrado na FATGOR", detalhe: "Nº documento, espécie e empresa da FATAUT sem pedido correspondente." };
    const i = r.linhas[0];
    const numfatPedido = c.valorEm(r, i, "FGO_NUMFAT");
    const numfatFila = c.texto("FAT_NUMFAT");
    if (numfatPedido && numfatFila && Number(numfatPedido) !== Number(numfatFila))
      return { nivel: "alerta", titulo: "Fatura da fila diferente da do pedido", detalhe: `FAT_NUMFAT: ${numfatFila} · FGO_NUMFAT: ${numfatPedido}` };
    if (numfatPedido && !numfatFila) return { nivel: "info", titulo: `Pedido já faturado (fatura ${numfatPedido}) sem a fatura registrada na fila`, detalhe: "Pode ter sido faturado manualmente, fora da fila automática." };
    return { nivel: "ok", titulo: `Pedido ${c.valorEm(r, i, "FGO_NUMDOC") ?? ""} encontrado na FATGOR`.replace("  ", " ") };
  },
];

/* ------------------------------------------- Força de Vendas (FSPEDIDOCAB) */

/** Itens do pedido do Força de Vendas com o valor (QTDEVENDA × PRECOFINAL). */
function itensFv(c: Contexto, r: Relacao) {
  return r.linhas.map((i) => {
    const q = Number(c.valorEm(r, i, "QTDEVENDA")) || 0;
    const preco = Number(c.valorEm(r, i, "PRECOFINAL") ?? c.valorEm(r, i, "PRECOVENDA")) || 0;
    return { codigo: c.valorEm(r, i, "CODIGOPRODUTO") ?? "", qtd: q, valor: q * preco, descricao: "" };
  });
}

/** A partir de quanto tempo cada trecho do pedido do Força de Vendas vira alerta. */
export const LIMITES_TEMPO_FV = { ateInclusaoMin: 30, ateImportacaoMin: 15 };

/**
 * Tempo do pedido do Força de Vendas: fim no app → recebido no banco (DATAINCLUSAO) → importado.
 * Datas no formato do banco; null quando a etapa não aconteceu.
 */
function tempoDoPedido(fimTxt: string | null, inclusaoTxt: string | null, importacaoTxt: string | null): Resultado {
  const fim = dataDoBanco(fimTxt);
  const inclusao = dataDoBanco(inclusaoTxt);
  const importacao = dataDoBanco(importacaoTxt);
  const seg = (a: Date | null, b: Date | null) => (a && b ? (b.getTime() - a.getTime()) / 1000 : null);
  const ateInclusao = seg(fim, inclusao);
  const ateImportacao = seg(inclusao, importacao);
  const total = seg(fim, importacao);
  if (ateInclusao === null && ateImportacao === null) return null;
  const hora = (d: Date) => d.toTimeString().slice(0, 8);
  const partes = [
    fim ? `Finalizado no app ${hora(fim)}` : null,
    inclusao ? `recebido no banco ${hora(inclusao)}${ateInclusao !== null ? ` (+${duracao(ateInclusao)})` : ""}` : null,
    importacao ? `importado ${hora(importacao)}${ateImportacao !== null ? ` (+${duracao(ateImportacao)})` : ""}` : "ainda não importado",
  ].filter(Boolean);
  const detalhe = partes.join(" → ");
  const achados: Achado[] = [];
  if (ateInclusao !== null && ateInclusao >= LIMITES_TEMPO_FV.ateInclusaoMin * 60)
    achados.push({
      nivel: "alerta",
      titulo: `Pedido levou ${duracao(ateInclusao)} do app até o banco`,
      detalhe: `${detalhe}. Demora antes da DATAINCLUSAO costuma ser o aparelho sem internet ou sem sincronizar.`,
    });
  if (ateImportacao !== null && ateImportacao >= LIMITES_TEMPO_FV.ateImportacaoMin * 60)
    achados.push({ nivel: "alerta", titulo: `Importação levou ${duracao(ateImportacao)} depois de o pedido chegar ao banco`, detalhe });
  if (achados.length > 0) return achados;
  if (total !== null) return { nivel: "info", titulo: `Pedido levou ${duracao(total)} do app até a importação`, detalhe };
  // ainda não importado: só o trecho até o banco (a espera pela importação é outra regra)
  return { nivel: "info", titulo: `Pedido levou ${duracao(ateInclusao ?? 0)} do app até o banco`, detalhe };
}

const REGRAS_FSPEDIDOCAB: Regra[] = [
  // app de origem, pelo prefixo do nº do pedido
  (c) => {
    const app = appForcaVendas(c.texto("NUMEROPEDIDO"));
    return app ? { nivel: "info", titulo: `Pedido do app ${app}` } : null;
  },

  // tempo de cada trecho: app → banco → importação
  (c) => {
    const hf = horaCompacta(c.texto("HORAFINAL"));
    const dp = c.texto("DATAPEDIDO");
    const di = c.texto("DATAIMPORTACAO");
    const hi = c.texto("HORAIMPORTACAO");
    return tempoDoPedido(dp && hf ? `${dp.slice(0, 10)} ${hf}` : null, c.texto("DATAINCLUSAO"), di && hi ? `${di.slice(0, 10)} ${hi}` : null);
  },

  // importação: o pedido importado vira a FATGOR com FGO_NUMPOK = NUMEROPEDIDO
  (c) => {
    const numero = c.texto("NUMEROPEDIDO");
    const importado = c.texto("IMPORTADO") === "S";
    const r = c.relacionado("FATGOR");
    const quando = c.texto("DATAIMPORTACAO");
    const em = quando ? ` em ${formatarData(quando)}${c.texto("HORAIMPORTACAO") ? ` ${c.texto("HORAIMPORTACAO")}` : ""}` : "";
    if (r && r.linhas.length > 0) {
      const i = r.linhas[0];
      const pedido = `Pedido ${c.valorEm(r, i, "FGO_NUMDOC") ?? ""} na FATGOR (AUTOINCREM ${c.valorEm(r, i, "AUTOINCREM") ?? "—"})`;
      if (r.linhas.length > 1)
        return { nivel: "alerta", titulo: `${r.linhas.length} pedidos na FATGOR com o NUMPOK ${numero}`, detalhe: "O pedido do Força de Vendas pode ter sido importado em duplicidade." };
      return importado
        ? { nivel: "ok", titulo: `Importado${em}`, detalhe: pedido }
        : { nivel: "alerta", titulo: "Pedido está na FATGOR, mas IMPORTADO não é S", detalhe: pedido };
    }
    if (importado) {
      if (!r) return { pendente: "Pedido no Autcom (FATGOR)" };
      return {
        nivel: "erro",
        titulo: `Marcado como importado${em}, mas não há FATGOR com FGO_NUMPOK = ${numero}`,
        detalhe: "O pedido pode ter sido excluído no Autcom ou a gravação falhou depois de marcar a importação.",
      };
    }
    // ainda não importado: por quê?
    const tentativas = c.numero("TENTATIVASGRAVACAO") ?? 0;
    const detalhe = [
      c.texto("STATUSIMP") ? `STATUSIMP: ${c.texto("STATUSIMP")}` : null,
      tentativas > 0 ? `TENTATIVASGRAVACAO: ${tentativas}` : null,
      c.texto("LIBPOKMOTIVO") ? `Motivo LIBPOK: ${c.texto("LIBPOKMOTIVO")}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    if (c.texto("LIBERADO") !== "S")
      return { nivel: "info", titulo: "Pedido não liberado no Força de Vendas (LIBERADO ≠ S): ainda não é importado", ...(detalhe ? { detalhe } : {}) };
    if (c.texto("LIBPOK") === "N")
      return {
        nivel: "alerta",
        titulo: `Pedido bloqueado para importação (LIBPOK = N)${c.texto("LIBPOKOPERADOR") ? ` pelo operador ${c.texto("LIBPOKOPERADOR")}` : ""}`,
        ...(detalhe ? { detalhe } : {}),
      };
    // 1 tentativa é o normal (o pedido importado de primeira também fica com 1)
    if (tentativas > 1) return { nivel: "erro", titulo: `Importação tentou gravar ${tentativas} vezes e não concluiu`, ...(detalhe ? { detalhe } : {}) };
    const incluido = dataDoBanco(c.texto("DATAINCLUSAO"));
    const tempo = incluido ? decorrido(incluido, c.agora) : null;
    return {
      nivel: tempo && tempo.horas >= 1 ? "alerta" : "info",
      titulo: `Aguardando importação${tempo ? ` há ${tempo.texto}` : ""}`,
      ...(detalhe ? { detalhe } : {}),
    };
  },

  // itens × total do pedido
  (c) => {
    const r = c.relacionado("FSPEDIDOITENS");
    if (!r) return { pendente: "Itens (FSPEDIDOITENS)" };
    if (r.linhas.length === 0) return { nivel: "erro", titulo: "Pedido sem itens na FSPEDIDOITENS" };
    // os itens tintométricos ficam na FSPEDIDOITENSTINTA e também entram no total
    const tinta = c.relacionado("FSPEDIDOITENSTINTA");
    const nTinta = tinta?.linhas.length ?? 0;
    const soma = itensFv(c, r).reduce((s, i) => s + i.valor, 0) + (tinta ? itensFv(c, tinta).reduce((s, i) => s + i.valor, 0) : 0);
    const liquido = c.numero("TOTALLIQUIDO");
    if (liquido === null) return null;
    const bonif = c.numero("TOTALBONIFICACAO") ?? 0;
    const qtd = `${r.linhas.length} item(ns)${nTinta ? ` + ${nTinta} tintométrico(s)` : ""}`;
    if (iguais(soma, liquido)) return { nivel: "ok", titulo: `${qtd} somam ${brl(soma)}, igual ao total líquido` };
    if (bonif && iguais(soma, liquido + bonif))
      return { nivel: "ok", titulo: `${qtd} somam ${brl(soma)}, igual ao total líquido mais a bonificação (${brl(bonif)})` };
    return {
      nivel: "alerta",
      titulo: "Soma dos itens diferente do total líquido",
      detalhe: `Itens (QTDEVENDA × PRECOFINAL): ${brl(soma)} · Total líquido (TOTALLIQUIDO): ${brl(liquido)} · diferença ${brl(soma - liquido)}`,
    };
  },

  // itens do Força de Vendas × itens do pedido importado (FATDOR)
  (c) => {
    const fv = c.relacionado("FSPEDIDOITENS");
    const ped = c.relacionado("FATGOR");
    if (!fv || fv.linhas.length === 0 || !ped || ped.linhas.length !== 1) return null;
    const r = c.linhasEm("FATDOR", "FDO_SEQGER", c.valorEm(ped, ped.linhas[0], "AUTOINCREM"));
    if (!r) return { pendente: "Itens do pedido importado (FATDOR)" };
    if (r.linhas.length === 0) return { nivel: "erro", titulo: "Pedido importado sem itens na FATDOR" };
    const doFv = somarPorCodigo(itensFv(c, fv));
    const doPedido = somarPorCodigo(
      r.linhas.map((i) => ({
        codigo: c.valorEm(r, i, "FDO_CODITE") ?? "",
        qtd: Number(c.valorEm(r, i, "FDO_QTDITE")) || 0,
        valor: Number(c.valorEm(r, i, "FDO_TOTITE")) || 0,
        descricao: c.valorEm(r, i, "FDO_DESCRI") ?? "",
      })),
    );
    const diferencas: string[] = [];
    for (const [k, f] of doFv) {
      const p = doPedido.get(k);
      if (!p) diferencas.push(`Item ${k} do Força de Vendas não está na FATDOR`);
      else if (!iguais(p.qtd, f.qtd)) diferencas.push(`Item ${k}: quantidade ${qtd(f.qtd)} no Força de Vendas, ${qtd(p.qtd)} na FATDOR`);
      else if (!iguais(p.valor, f.valor)) diferencas.push(`Item ${k}: valor ${brl(f.valor)} no Força de Vendas, ${brl(p.valor)} na FATDOR`);
    }
    for (const [k, p] of doPedido) if (!doFv.has(k)) diferencas.push(`Item ${k} (${p.descricao || "sem descrição"}) está na FATDOR, mas não no Força de Vendas`);
    if (diferencas.length === 0) return { nivel: "ok", titulo: `${doFv.size} item(ns) iguais aos da FATDOR (código, quantidade e valor)` };
    return {
      nivel: "alerta",
      titulo: `Itens do Força de Vendas diferentes do pedido importado (${diferencas.length})`,
      detalhe: diferencas.slice(0, 6).join(" · ") + (diferencas.length > 6 ? ` · e mais ${diferencas.length - 6}` : ""),
    };
  },

  // cliente do Força de Vendas × pedido importado e cadastro
  (c) => {
    const ped = c.relacionado("FATGOR");
    const cliente = c.texto("CODIGOCLIENTE");
    const diferencas: string[] = [];
    // cliente novo do app: o código C… não existe no Autcom; confere a importação dele na FSCLIENTE
    const novo = c.relacionado("FSCLIENTE");
    if (novo && novo.linhas.length > 0) {
      const l = novo.linhas[0];
      const importado = c.valorEm(novo, l, "CLI_IMPORTADO") === "S";
      if (!importado)
        return {
          nivel: "alerta",
          titulo: "Cliente novo do app ainda não importado (FSCLIENTE)",
          detalhe: `Cliente ${cliente} (${c.valorEm(novo, l, "CLI_NOMCLI") ?? "sem nome"}) com CLI_IMPORTADO ≠ S: o pedido depende do cadastro dele no Autcom.`,
        };
      return { nivel: "ok", titulo: `Cliente novo do app importado${c.valorEm(novo, l, "CLI_DATAIMPORTACAO") ? ` em ${c.valorEm(novo, l, "CLI_DATAIMPORTACAO")}` : ""}` };
    }
    if (ped && ped.linhas.length === 1) {
      const doPedido = c.valorEm(ped, ped.linhas[0], "FGO_CODCLI");
      if (cliente && doPedido && cliente !== doPedido) diferencas.push(`Cliente ${cliente} no Força de Vendas, ${doPedido} na FATGOR (FGO_CODCLI)`);
    }
    const cad = c.linhasEm("CADCLI", "CLI_CODCLI", cliente);
    const doc = cad && cad.linhas.length ? c.valorEm(cad, cad.linhas[0], "CLI_C_G_C_") : null;
    const [a, b] = [digitos(c.texto("CPFCNPJ")), digitos(doc)];
    if (a && b && a !== b) diferencas.push(`CPF/CNPJ ${c.texto("CPFCNPJ")} no Força de Vendas, ${doc} no cadastro (CLI_C_G_C_)`);
    if (diferencas.length > 0) return { nivel: "alerta", titulo: "Cliente do Força de Vendas diferente do Autcom", detalhe: diferencas.join(" · ") };
    return null;
  },
];

REGRAS.FSPEDIDOCAB = REGRAS_FSPEDIDOCAB;
/** Log de atualização de anúncios do HUB: status do envio e causa provável dos erros conhecidos. */
const REGRAS_HUB_LOG_MARKETPLACES: Regra[] = [
  (c) => {
    const status = c.texto("evento_status");
    const tipo = c.texto("evento_tipo") ?? "Atualização";
    if (!status) return null;
    if (/^sucesso$/i.test(status)) return { nivel: "ok", titulo: `${tipo} enviada com sucesso` };
    if (c.texto("resolvido") === "1") return { nivel: "ok", titulo: `Erro em ${tipo} marcado como resolvido`, detalhe: c.texto("resolvido_data") ?? undefined };
    const msg = c.texto("evento_status_adicional_traduzido") ?? c.texto("evento_status_adicional") ?? "";
    const achados: Achado[] = [{ nivel: "erro", titulo: `${tipo} com erro no marketplace`, detalhe: msg.slice(0, 300) || undefined }];
    if (/\b429\b|rate limit|limite de requisi/i.test(msg))
      achados.push({ nivel: "info", titulo: "Limite de requisições do marketplace (429)", detalhe: "Temporário: o HUB reenvia sozinho no próximo ciclo. Só investigar se repetir por horas para o mesmo anúncio." });
    if (/dep[oó]sito\(s\)[^]*inv[aá]lido|NetworkNodeID/i.test(msg))
      achados.push({ nivel: "alerta", titulo: "Depósito do marketplace inválido ou não mapeado", detalhe: "Conferir em Configurações > Parametrizações (“Anúncio estoque por depósito - Depósito(s) marketplace padrão(ões)”) e/ou Configurações > Mapeamentos." });
    if (/novo varia[cç][oõ]es|fam[ií]lia modificada|sincronizad/i.test(msg))
      achados.push({ nivel: "alerta", titulo: "Anúncio precisa ser sincronizado", detalhe: "A família/variações do anúncio mudou no marketplace: sincronizar o anúncio no HUB antes de novas atualizações." });
    return achados;
  },
  (c) => {
    if (!/preco/i.test(c.texto("evento_tipo") ?? "")) return null;
    const p = c.numero("preco");
    return p !== null && p <= 0 ? { nivel: "alerta", titulo: "Atualização de preço com preço zerado" } : null;
  },
  (c) => {
    if (!/estoque/i.test(c.texto("evento_tipo") ?? "")) return null;
    const enviado = c.numero("estoque");
    const real = c.numero("estoque_real");
    const minimo = c.numero("estoque_minimo") ?? 0;
    if (enviado === null || real === null) return null;
    if (enviado === real) return { nivel: "ok", titulo: `Estoque enviado igual ao real (${qtd(real)})` };
    return {
      nivel: "info",
      titulo: `Estoque enviado (${qtd(enviado)}) diferente do real (${qtd(real)})`,
      detalhe: minimo > 0 ? `Estoque mínimo: ${qtd(minimo)} (real − mínimo = ${qtd(real - minimo)})` : undefined,
    };
  },
  (c) => {
    const r = c.relacionado("HUB_ITENS_PEDIDOS");
    if (!r) return null;
    return { nivel: "info", titulo: r.linhas.length > 0 ? `${r.linhas.length} venda(s) deste anúncio na aba de itens do HUB` : "Nenhuma venda deste anúncio na aba de itens do HUB" };
  },
];

REGRAS.LOGNFE = REGRAS_LOGNFE;
REGRAS.HUB_LOG_MARKETPLACES = REGRAS_HUB_LOG_MARKETPLACES;
REGRAS.CADITE = REGRAS_CADITE;
REGRAS.FATAUT = REGRAS_FATAUT;

export function temDiagnostico(perfilId: string | null): boolean {
  return !!perfilId && (REGRAS[perfilId]?.length ?? 0) > 0;
}

export function diagnosticar(aba: Aba, registro: number, abas: Aba[], agora: Date = new Date()): Diagnostico {
  const regras = aba.perfilId ? REGRAS[aba.perfilId] : undefined;
  if (!regras) return { achados: [], pendentes: [] };
  const { dados } = aba;
  const linha = dados.linhas[registro];
  const indice = new Map(dados.colunas.map((c, j) => [c.nome, j]));
  const relacionados = relacionadosDoRegistro(aba, registro, abas);

  const ctx: Contexto = {
    texto: (col) => {
      const j = indice.get(col);
      return j === undefined ? null : chaveRelacao(linha[j]);
    },
    numero: (col) => {
      const v = ctx.texto(col);
      const n = v === null ? NaN : Number(v);
      return Number.isFinite(n) ? n : null;
    },
    existe: (col) => indice.has(col),
    relacionado: (perfil) => {
      const rel = relacionados.find((r) => abas.find((a) => a.id === r.abaId)?.perfilId === perfil);
      if (!rel) return null;
      const destino = abas.find((a) => a.id === rel.abaId)!;
      return { dados: destino.dados, linhas: linhasLigadas(rel.chave, destino.dados.linhas, rel.colunaDestino, extrasLigacao(rel.extras)) };
    },
    valorEm: (r, i, col) => {
      const j = r.dados.colunas.findIndex((c) => c.nome === col);
      return j < 0 ? null : chaveRelacao(r.dados.linhas[i][j]);
    },
    nota: () => (notaCache === undefined ? (notaCache = buscarNota()) : notaCache),
    linhasEm: (perfil, col, valor) => {
      const a = abas.find((x) => x.id !== aba.id && x.perfilId === perfil);
      if (!a) return null;
      const j = a.dados.colunas.findIndex((c) => c.nome === col);
      return { dados: a.dados, linhas: j < 0 ? [] : linhasLigadas(valor, a.dados.linhas, j, []) };
    },
    agora,
  };

  // XML da NF-e: o log (LOGNFE) dá a chave e a XMLNFE, o XML (duas abas, lida uma vez só)
  let notaCache: ReturnType<Contexto["nota"]> | undefined;
  const buscarNota = (): ReturnType<Contexto["nota"]> => {
    const log = ctx.relacionado("LOGNFE");
    // sem o log, a regra da NF-e já pede a LOGNFE
    if (!log) return null;
    const chave = log.linhas.map((i) => ctx.valorEm(log, i, "NFE_ACESSO")).find((v) => v && v.length >= 44) ?? null;
    if (!chave) return null;
    const abasXml = abas.filter((a) => a.perfilId === "XMLNFE");
    if (abasXml.length === 0) return { pendente: "XML da NF-e (XMLNFE)" };
    for (const a of abasXml) {
      const jc = a.dados.colunas.findIndex((col) => col.nome === "NFE_ACESSO");
      const jx = a.dados.colunas.findIndex((col) => col.nome === "NFE_ARQXML");
      const [i] = jc < 0 || jx < 0 ? [] : linhasLigadas(chave, a.dados.linhas, jc, []);
      if (i === undefined) continue;
      const nfe = lerNFe(a.dados.linhas[i][jx]);
      return nfe ? { nfe, chave } : { falta: `O XML da chave ${chave} na XMLNFE não é um XML de NF-e válido.` };
    }
    return { falta: `Nenhuma linha da XMLNFE com a chave ${chave}.` };
  };

  const achados: Achado[] = [];
  const pendentes: string[] = [];
  for (const regra of regras) {
    const res = regra(ctx);
    if (!res) continue;
    if ("pendente" in res) pendentes.push(res.pendente);
    else achados.push(...(Array.isArray(res) ? res : [res]));
  }
  const ordem: Record<NivelAchado, number> = { erro: 0, alerta: 1, info: 2, ok: 3 };
  achados.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
  return { achados, pendentes };
}

/** Nível mais grave do diagnóstico (para a bolinha na lista de registros). */
export function nivelGeral(d: Diagnostico): NivelAchado | null {
  return d.achados[0]?.nivel ?? null;
}

/* ------------------------------------------------------------ em lote */

export type LinhaLote = {
  registro: number;
  /** valor da coluna de título (ex.: nº do pedido) */
  titulo: string;
  nivel: NivelAchado | null;
  /** erros e alertas (o que precisa de atenção) */
  problemas: Achado[];
  pendentes: string[];
};

/** Diagnóstico de vários registros (ex.: todos os pedidos colados), na ordem de `indices`. */
export function diagnosticarLote(aba: Aba, abas: Aba[], indices: number[], agora: Date = new Date()): LinhaLote[] {
  const perfil = buscarPerfil(aba.perfilId);
  const jTitulo = perfil?.colunaTitulo ? aba.dados.colunas.findIndex((c) => c.nome === perfil.colunaTitulo) : -1;
  return indices.map((i) => {
    const d = diagnosticar(aba, i, abas, agora);
    return {
      registro: i,
      titulo: (jTitulo >= 0 ? aba.dados.linhas[i][jTitulo] : null) ?? `Registro ${i + 1}`,
      nivel: nivelGeral(d),
      problemas: d.achados.filter((a) => a.nivel === "erro" || a.nivel === "alerta"),
      pendentes: d.pendentes,
    };
  });
}

const NOMES_NIVEL: Record<NivelAchado, string> = { erro: "ERRO", alerta: "ALERTA", info: "info", ok: "ok" };

/** Texto para o chamado: só os registros com problema, um bloco por registro. */
export function textoDoLote(linhas: LinhaLote[], rotulo = "Pedido"): string {
  const com = linhas.filter((l) => l.problemas.length > 0);
  const cabeca = `Diagnóstico de ${linhas.length} registro(s): ${com.length} com problema, ${linhas.length - com.length} sem problema.`;
  const blocos = com.map((l) =>
    [`${rotulo} ${l.titulo}`, ...l.problemas.map((p) => `  [${NOMES_NIVEL[p.nivel]}] ${p.titulo}${p.detalhe ? ` (${p.detalhe})` : ""}`)].join("\n"),
  );
  const pendentes = [...new Set(linhas.flatMap((l) => l.pendentes))];
  return [cabeca, ...blocos, ...(pendentes.length ? [`Não verificado: ${pendentes.join(", ")}.`] : [])].join("\n\n");
}

/** CSV (";" e BOM, como as outras saídas): uma linha por problema; registros sem problema saem com "ok". */
export function csvDoLote(linhas: LinhaLote[], rotulo = "Pedido"): string {
  const out = [[rotulo, "Nível", "Problema", "Detalhe"].map(campoCSV).join(";")];
  for (const l of linhas) {
    const itens = l.problemas.length ? l.problemas : [{ nivel: "ok" as const, titulo: "Sem problemas", detalhe: "" }];
    for (const p of itens) out.push([l.titulo, NOMES_NIVEL[p.nivel], p.titulo, p.detalhe ?? ""].map(campoCSV).join(";"));
  }
  return "\ufeff" + out.join("\r\n") + "\r\n";
}
