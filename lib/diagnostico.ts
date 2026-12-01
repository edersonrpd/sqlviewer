import type { Aba } from "./estado";
import { formatarData } from "./formatacao";
import { resumirLog } from "./logs";
import { campoCSV } from "./exportar";
import { buscarPerfil, chaveRelacao, linhasLigadas } from "./perfis";
import { extrasLigacao, relacionadosDoRegistro } from "./relacionados";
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
      conferir("CPF/CNPJ", dest.doc, doCli("CLI_CGCCPF") ?? c.texto("FGO_CGCCPF"), doCli("CLI_CGCCPF") ? "CLI_CGCCPF" : "FGO_CGCCPF");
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

export function temDiagnostico(perfilId: string | null): boolean {
  return !!perfilId && (REGRAS[perfilId]?.length ?? 0) > 0;
}

export function diagnosticar(aba: Aba, registro: number, abas: Aba[]): Diagnostico {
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
export function diagnosticarLote(aba: Aba, abas: Aba[], indices: number[]): LinhaLote[] {
  const perfil = buscarPerfil(aba.perfilId);
  const jTitulo = perfil?.colunaTitulo ? aba.dados.colunas.findIndex((c) => c.nome === perfil.colunaTitulo) : -1;
  return indices.map((i) => {
    const d = diagnosticar(aba, i, abas);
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
