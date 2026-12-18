import type { CampoTela, CorStatus, Perfil } from "@/config/perfis";
import { decodificarChave, descreverChave } from "./chaveAcesso";
import { textoResumoLog } from "./logs";
import { colunaDestaque } from "./destaque";
import { formatarValor } from "./formatacao";
import { appForcaVendas, horaCompacta } from "./forcaVendas";
import { literalSql } from "./sql";
import type { Coluna, ResultadoParse, Valor } from "./tipos";

/** Um campo pronto para exibir na Tela. */
export type CampoMontado = {
  /** índice da coluna em dados.colunas */
  j: number;
  rotulo: string;
  /** nome técnico da coluna */
  nome: string;
  /** valor original; null = NULL */
  raw: Valor;
  /** texto exibido (null quando o valor é NULL) */
  texto: string | null;
  /** NULL, vazio ou numérico zerado */
  vazio: boolean;
  numerico: boolean;
  largo: boolean;
  /** linha de apoio abaixo do valor (ex.: chave de acesso decodificada) */
  nota?: string;
  /** a nota aponta um problema (ex.: dígito verificador inválido) */
  notaAlerta?: boolean;
};

export type StatusMontado = { rotulo: string; nome: string; texto: string; cor: CorStatus };
export type IndicadorMontado = { campo: CampoMontado; detalhes: CampoMontado[]; cor: CorStatus };
export type SecaoMontada = { titulo: string; campos: CampoMontado[]; recolhida?: boolean };
/** Etapa da linha do tempo: concluída ou não, com os detalhes preenchidos em uma linha. */
export type EtapaMontada = {
  rotulo: string;
  nome: string;
  feito: boolean;
  detalhe: string;
  /** data (e hora) da etapa no formato do banco ("2024-10-14 08:03:43"), para ordenar a linha do tempo */
  quando: string | null;
};

export type TelaMontada = {
  titulo: string;
  /** só o valor do título (ex.: "000001000004"), para o botão de copiar */
  valorTitulo: string;
  /** coluna-chave destacada (ex.: NUMPOK) */
  chave: CampoMontado | null;
  indicadores: IndicadorMontado[];
  etapas: EtapaMontada[];
  subtitulo: CampoMontado[];
  status: StatusMontado[];
  destaques: CampoMontado[];
  secoes: SecaoMontada[];
};

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const pct = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 });

function ehNumerica(c: Coluna) {
  return c.tipo === "inteiro" || c.tipo === "decimal";
}

/** Valor usado em títulos: NULL e vazio ficam explícitos. */
function textoTitulo(v: Valor | undefined): string {
  return v === null || v === undefined ? "NULL" : v.trim() === "" ? "(vazio)" : v;
}

/** Zero numérico ("0", "0.00", "-0.0000"). Códigos como "000" são texto e não entram aqui. */
function ehZero(v: string) {
  return /^-?0+(\.0+)?$/.test(v);
}

/** Valor de um campo do JSON em `texto`, pelo caminho ("a.b", "lista.*.c"). undefined = não é JSON. */
export function valorJson(texto: Valor, caminho: string): Valor | undefined {
  if (texto === null) return undefined;
  let raiz: unknown;
  try {
    raiz = JSON.parse(texto);
  } catch {
    return undefined;
  }
  let atuais: unknown[] = [raiz];
  for (const parte of caminho.split(".")) {
    atuais = atuais.flatMap((v) => {
      if (v === null || typeof v !== "object") return [];
      if (parte === "*") return Array.isArray(v) ? v : Object.values(v);
      return parte in v ? [(v as Record<string, unknown>)[parte]] : [];
    });
  }
  const textos = atuais.filter((v) => v !== null && v !== undefined).map((v) => (typeof v === "object" ? JSON.stringify(v) : String(v)));
  return textos.length === 0 ? null : textos.join("\n");
}

export function montarCampo(dados: ResultadoParse, linha: Valor[], j: number, def?: Partial<CampoTela>): CampoMontado {
  const col = dados.colunas[j];
  const raw = linha[j];
  const numerico = ehNumerica(col) || def?.formato === "moeda" || def?.formato === "percentual";
  let texto: string | null = null;
  if (raw !== null) {
    const n = Number(raw);
    if (def?.valores && raw in def.valores) texto = def.valores[raw];
    else if (def?.formato === "moeda" && raw !== "" && Number.isFinite(n)) texto = moeda.format(n);
    else if (def?.formato === "percentual" && raw !== "" && Number.isFinite(n)) texto = `${pct.format(n)}%`;
    // chave de acesso de NF-e (44 dígitos) em blocos de 4, como no DANFE
    else if (def?.formato === "chaveAcesso") texto = raw.replace(/(\d{4})(?=\d)/g, "$1 ");
    // log do robô: mensagens repetidas agrupadas (o original completo continua no "copiar")
    else if (def?.formato === "log") texto = textoResumoLog(raw) ?? formatarValor(raw, col.tipo);
    else if (def?.formato === "json") texto = jsonIndentado(raw) ?? formatarValor(raw, col.tipo);
    else if (def?.formato === "horaCompacta") texto = horaCompacta(raw) ?? "";
    else if (def?.formato === "appForcaVendas") texto = appForcaVendas(raw) ?? "Não identificado";
    else texto = formatarValor(raw, col.tipo);
  }
  if (def?.hora) {
    const jh = dados.colunas.findIndex((c) => c.nome === def.hora);
    // hora sem separadores ("121800", ex.: Força de Vendas) sai como 12:18:00
    const h = jh >= 0 ? horaCompacta(linha[jh]) : null;
    if (h) texto = texto ? `${texto} ${h}` : h;
  }
  const vazio = raw === null || raw.trim() === "" || (numerico && ehZero(raw.trim()));
  const campo: CampoMontado = { j, rotulo: def?.rotulo ?? col.nome, nome: col.nome, raw, texto, vazio, numerico, largo: !!def?.largo || (raw?.length ?? 0) > 40 };
  // chave de acesso: UF, mês/ano, emitente, modelo, série, número e o dígito verificador conferido
  const nota = def?.formato === "chaveAcesso" ? descreverChave(raw) : null;
  return nota ? { ...campo, nota, notaAlerta: !decodificarChave(raw)!.dvOk } : campo;
}

/**
 * Monta a Tela de um registro. Com `perfil.tela`, segue as seções declaradas e
 * junta as colunas não citadas em "Outros campos". Sem perfil, agrupa por tipo.
 * Colunas do perfil ausentes no resultado são ignoradas.
 */
export function montarTela(dados: ResultadoParse, registro: number, perfil?: Perfil): TelaMontada {
  const linha = dados.linhas[registro];
  const porNome = new Map(dados.colunas.map((c, j) => [c.nome, j]));
  const tela = perfil?.tela;
  const usadas = new Set<number>();

  const resolver = (defs: CampoTela[] | undefined, marcar: boolean) =>
    (defs ?? []).flatMap((d) => {
      const j = porNome.get(d.coluna);
      if (j === undefined) return [];
      // campo de dentro do JSON da coluna: não conta como "usada" (a coluna inteira pode ter seção própria)
      if (d.json) {
        const v = valorJson(linha[j], d.json);
        if (v === undefined) return [];
        const c = montarCampo(dados, linha.map((x, k) => (k === j ? v : x)), j, d);
        return [{ ...c, nome: `${d.coluna}.${d.json}` }];
      }
      if (marcar) {
        usadas.add(j);
        const jh = d.hora ? porNome.get(d.hora) : undefined;
        if (jh !== undefined) usadas.add(jh);
      }
      return [montarCampo(dados, linha, j, d)];
    });

  // título: "Pedido 000001000004" ou "COLUNA: valor"
  const jTitulo = perfil?.colunaTitulo ? porNome.get(perfil.colunaTitulo) : undefined;
  let titulo: string;
  let valorTitulo: string;
  if (jTitulo !== undefined) {
    const v = textoTitulo(linha[jTitulo]);
    valorTitulo = v;
    titulo = tela?.titulo ? `${tela.titulo} ${v}` : `${dados.colunas[jTitulo].nome}: ${v}`;
  } else {
    valorTitulo = dados.colunas.length ? (linha[0] ?? "NULL") : "Registro";
    titulo = dados.colunas.length ? `${dados.colunas[0].nome}: ${linha[0] ?? "NULL"}` : "Registro";
  }

  const status: StatusMontado[] = (tela?.status ?? []).flatMap((s) => {
    const j = porNome.get(s.coluna);
    if (j === undefined) return [];
    const v = linha[j];
    const mapa = v !== null ? s.valores?.[v] : undefined;
    return [{ rotulo: s.rotulo, nome: s.coluna, texto: mapa?.texto ?? (v === null ? "NULL" : v === "" ? "(vazio)" : v), cor: mapa?.cor ?? "cinza" }];
  });

  const subtitulo = resolver(tela?.subtitulo, false);
  const indicadores: IndicadorMontado[] = (tela?.indicadores ?? []).flatMap((ind) => {
    const j = porNome.get(ind.coluna);
    if (j === undefined) return [];
    const campo = montarCampo(dados, linha, j, ind);
    if (ind.ocultarVazio && campo.vazio) return [];
    const v = campo.raw;
    const cor: CorStatus = campo.vazio ? "cinza" : corPorTexto(ind, linha, porNome) || (v !== null && ind.cores?.[v]) || ind.cor || "azul";
    return [{ campo, detalhes: resolver(ind.detalhes, false), cor }];
  });
  const destaques = resolver(tela?.destaques, false);
  const etapas: EtapaMontada[] = (tela?.etapas ?? []).flatMap((e) => {
    const j = porNome.get(e.coluna);
    if (j === undefined) return [];
    const campo = montarCampo(dados, linha, j);
    const v = campo.raw?.trim() ?? null;
    const feito = e.feito ? v !== null && e.feito.includes(v) : !campo.vazio;
    const detalhe = resolver(e.detalhes, false)
      .filter((c) => !c.vazio && c.texto)
      .map((c) => c.texto)
      .join(" · ");
    let quando: string | null = null;
    for (const d of e.detalhes ?? []) {
      const jd = porNome.get(d.coluna);
      if (jd === undefined) continue;
      quando = valorDeData(dados, linha, jd, d.hora ? porNome.get(d.hora) : undefined);
      if (quando) break;
    }
    return [{ rotulo: e.rotulo, nome: e.coluna, feito, detalhe, quando }];
  });
  const montarSecao = (s: NonNullable<typeof tela>["secoes"][number]): SecaoMontada => ({
    titulo: s.titulo,
    campos: resolver(s.campos, true),
    ...(s.recolhida ? { recolhida: true } : {}),
  });
  // seções marcadas "noFim" (ex.: log do robô) ficam depois de tudo, inclusive de "Outros campos"
  const noFim = (tela?.secoes ?? []).filter((s) => s.noFim).map(montarSecao).filter((s) => s.campos.length > 0);
  let secoes: SecaoMontada[] = (tela?.secoes ?? [])
    .filter((s) => !s.noFim)
    .map(montarSecao)
    .filter((s) => s.campos.length > 0);

  const restantes = dados.colunas.map((_, j) => j).filter((j) => !usadas.has(j));
  if (tela) {
    if (restantes.length) secoes.push({ titulo: "Outros campos", campos: restantes.map((j) => montarCampo(dados, linha, j)) });
  } else {
    secoes = agruparPorTipo(dados, linha, restantes);
  }
  secoes.push(...noFim);
  const d = colunaDestaque(dados.colunas, perfil);
  const chave = d ? montarCampo(dados, linha, d.j, { rotulo: d.rotulo }) : null;
  return { titulo, valorTitulo, chave, indicadores, etapas, subtitulo, status, destaques, secoes };
}

function jsonIndentado(v: string): string | null {
  try {
    const o = JSON.parse(v);
    return o !== null && typeof o === "object" ? JSON.stringify(o, null, 2) : null;
  } catch {
    return null;
  }
}

function agruparPorTipo(dados: ResultadoParse, linha: Valor[], js: number[]): SecaoMontada[] {
  const grupos: Record<string, number[]> = { Identificação: [], "Datas e horas": [], Valores: [], Textos: [] };
  for (const j of js) {
    const c = dados.colunas[j];
    const v = linha[j];
    if (c.tipo === "data" || c.tipo === "hora" || c.tipo === "datahora") grupos["Datas e horas"].push(j);
    else if (ehNumerica(c)) grupos.Valores.push(j);
    else if (v !== null && v.length > 40) grupos.Textos.push(j);
    else grupos.Identificação.push(j);
  }
  return Object.entries(grupos)
    .filter(([, l]) => l.length > 0)
    .map(([titulo, l]) => ({ titulo, campos: l.map((j) => montarCampo(dados, linha, j)) }));
}

/** Texto curto para a lista de registros: título + primeiro destaque/subtítulo. */
/**
 * Data de uma coluna data/datahora no formato do banco, juntando a hora de outra coluna
 * quando houver (ex.: FGO_DTAENT + FGO_HORENT → "2024-10-14 08:03:43"). Null se vazia ou zerada.
 */
export function valorDeData(dados: ResultadoParse, linha: Valor[], j: number, jHora?: number): string | null {
  const tipo = dados.colunas[j]?.tipo;
  const v = linha[j]?.trim();
  if ((tipo !== "data" && tipo !== "datahora") || !v || v.startsWith("0000")) return null;
  if (tipo === "data" && jHora !== undefined) {
    // coluna de hora, ou hora sem separadores gravada como texto ("121800")
    const h = dados.colunas[jHora]?.tipo === "hora" ? linha[jHora]?.trim() : horaCompacta(linha[jHora]);
    if (h && /^\d{2}:\d{2}(:\d{2})?$/.test(h)) return `${v} ${h}`;
  }
  return v;
}

/** Primeira data preenchida da linha (com a coluna de hora logo ao lado, se houver). */
export function primeiraData(dados: ResultadoParse, linha: Valor[]): { quando: string; coluna: string } | null {
  for (let j = 0; j < dados.colunas.length; j++) {
    const jHora = dados.colunas[j + 1]?.tipo === "hora" ? j + 1 : undefined;
    const quando = valorDeData(dados, linha, j, jHora);
    if (quando) return { quando, coluna: dados.colunas[j].nome };
  }
  return null;
}

export function resumoRegistro(
  dados: ResultadoParse,
  registro: number,
  perfil?: Perfil,
): { titulo: string; detalhe: string; chave: string | null; valorChave: string | null } {
  const linha = dados.linhas[registro];
  const porNome = new Map(dados.colunas.map((c, j) => [c.nome, j]));
  const jT = perfil?.colunaTitulo ? porNome.get(perfil.colunaTitulo) : undefined;
  const titulo = textoTitulo(linha[jT ?? 0]);
  const partes: string[] = [];
  const tela = perfil?.tela;
  for (const d of [...(tela?.subtitulo ?? []).slice(0, 1), ...(tela?.destaques ?? []).slice(0, 1)]) {
    const j = porNome.get(d.coluna);
    if (j === undefined || d.json) continue;
    const c = montarCampo(dados, linha, j, d);
    if (c.texto) partes.push(c.texto);
  }
  if (!tela) {
    for (let j = 1; j < dados.colunas.length && partes.length < 2; j++) {
      const v = linha[j];
      if (v) partes.push(formatarValor(v, dados.colunas[j].tipo));
    }
  }
  const d = colunaDestaque(dados.colunas, perfil);
  const v = d ? linha[d.j] : null;
  return {
    titulo,
    detalhe: partes.join(" · "),
    chave: d ? `${d.rotulo}: ${v === null ? "NULL" : v.trim() || "—"}` : null,
    valorChave: v,
  };
}

/** SQL sugerido para buscar os registros relacionados que ainda não foram colados. */
export function sqlRelacionado(tabela: string, coluna: string, valor: string, extras: { coluna: string; chave: string | null }[] = []): string {
  const lit = literalSql;
  // partes da chave composta vazias neste registro não restringem a consulta
  const mais = extras.filter((e) => e.chave !== null).map((e) => ` AND ${e.coluna} = ${lit(e.chave!)}`);
  return `SELECT * FROM ${tabela} WHERE ${coluna} = ${lit(valor)}${mais.join("")};`;
}

export type Saldo = { creditos: number; debitos: number; saldo: number };

/** Créditos, débitos e saldo de um extrato (ex.: adiantamentos do cliente). */
export function calcularSaldo(dados: ResultadoParse, linhas: number[], cfg: NonNullable<Perfil["saldo"]>): Saldo | null {
  const jv = dados.colunas.findIndex((c) => c.nome === cfg.valor);
  const jt = dados.colunas.findIndex((c) => c.nome === cfg.tipo);
  if (jv < 0 || jt < 0) return null;
  let creditos = 0;
  let debitos = 0;
  for (const i of linhas) {
    const v = Number(dados.linhas[i][jv]) || 0;
    const t = (dados.linhas[i][jt] ?? "").trim();
    if (cfg.credito.includes(t)) creditos += v;
    else if (cfg.debito.includes(t)) debitos += v;
  }
  // arredonda em centavos para não exibir resíduos de ponto flutuante
  const r = (n: number) => Math.round(n * 100) / 100;
  return { creditos: r(creditos), debitos: r(debitos), saldo: r(creditos - debitos) };
}

/**
 * Põe o nome do cadastro ao lado do código ("167 · VENDAS MERCADO LIVRE") nos campos
 * cujas colunas apontam para um cadastro aberto. O valor original (copiar) não muda.
 */
export function comNomesDeCadastros(tela: TelaMontada, nomes: Map<string, string>): TelaMontada {
  if (nomes.size === 0) return tela;
  const campo = (c: CampoMontado): CampoMontado => {
    const nome = nomes.get(c.nome);
    return nome && !c.vazio && c.texto && !c.texto.includes(nome) ? { ...c, texto: `${c.texto} · ${nome}` } : c;
  };
  return {
    ...tela,
    chave: tela.chave && campo(tela.chave),
    subtitulo: tela.subtitulo.map(campo),
    destaques: tela.destaques.map(campo),
    indicadores: tela.indicadores.map((i) => ({ ...i, campo: campo(i.campo), detalhes: i.detalhes.map(campo) })),
    secoes: tela.secoes.map((sec) => ({ ...sec, campos: sec.campos.map(campo) })),
  };
}

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Cor do indicador pelo texto de outra coluna (ex.: "Rejeição: …" no retorno da SEFAZ → vermelho). */
function corPorTexto(ind: { corPorTexto?: { coluna: string; regras: { contem: string; cor: CorStatus }[] } }, linha: Valor[], porNome: Map<string, number>): CorStatus | null {
  const cfg = ind.corPorTexto;
  const j = cfg ? porNome.get(cfg.coluna) : undefined;
  const texto = j === undefined ? null : linha[j];
  if (!cfg || !texto) return null;
  const t = semAcento(texto);
  return cfg.regras.find((r) => t.includes(semAcento(r.contem)))?.cor ?? null;
}
