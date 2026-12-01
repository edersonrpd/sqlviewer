import type { Aba } from "./estado";
import { linhasDoRelacionado } from "./fluxo";
import { relacionadosDoRegistro } from "./relacionados";
import type { Valor } from "./tipos";
import { idCelula } from "./edicoesXml";
import { juntarCaminho, lerXml, pareceXml } from "./xml";

export { juntarCaminho };

/**
 * Visão JSON/XML: JSONs e XMLs do registro (e das linhas ligadas, ex.: LOG_JSON do log
 * do HUB no pedido, NFE_ARQXML da XMLNFE no log da NF-e) e o índice de valores das
 * colunas, para marcar na árvore os valores que também aparecem em alguma coluna.
 */

export type FonteJson = {
  id: string;
  /** "HUBCIT_LOGPED.LOG_JSON" */
  rotulo: string;
  aba: string;
  abaId: string;
  /** linha e coluna da célula na aba (para gerar o UPDATE do valor editado) */
  linha: number;
  indiceColuna: number;
  coluna: string;
  /** veio de uma aba ligada (não do próprio registro) */
  ligada: boolean;
  /** XML vira objeto (atributos em "@nome") para usar a mesma árvore */
  formato: "json" | "xml";
  dado: unknown;
  /** texto original da coluna */
  texto: string;
};

/** JSON de objeto/lista num texto; undefined quando não é JSON. */
export function lerJson(v: Valor): unknown {
  const t = v?.trim();
  if (!t || !((t.startsWith("{") && t.endsWith("}")) || (t.startsWith("[") && t.endsWith("]")))) return undefined;
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
}

/** Máximo de linhas ligadas por aba lidas como fonte de JSON. */
const MAX_LINHAS = 3;

export function fontesJson(aba: Aba, registro: number, abas: Aba[]): FonteJson[] {
  const res: FonteJson[] = [];
  const daLinha = (a: Aba, i: number, ligada: boolean, sufixo: string) =>
    a.dados.colunas.forEach((c, j) => {
      if (c.tipo !== "texto") return;
      const v = a.dados.linhas[i][j];
      const json = lerJson(v);
      const xml = json === undefined ? lerXml(v) : undefined;
      if (json === undefined && xml === undefined) return;
      res.push({
        id: idCelula(a.id, i, j),
        rotulo: `${a.nome}.${c.nome}${sufixo}`,
        aba: a.nome,
        abaId: a.id,
        linha: i,
        indiceColuna: j,
        coluna: c.nome,
        ligada,
        formato: json === undefined ? "xml" : "json",
        dado: json ?? xml,
        texto: v!,
      });
    });
  daLinha(aba, registro, false, "");
  for (const r of relacionadosDoRegistro(aba, registro, abas)) {
    const destino = abas.find((a) => a.id === r.abaId);
    const linhas = linhasDoRelacionado(r, abas);
    if (!destino) continue;
    linhas.slice(0, MAX_LINHAS).forEach((i, k) => daLinha(destino, i, true, linhas.length > 1 ? ` (${k + 1})` : ""));
  }
  return res;
}

export type Correspondencia = { coluna: string; valor: string; aproximado: boolean };

type Chave = { k: string; aproximado: boolean };

const DATA_HORA = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})/;

/**
 * Chaves de comparação de um valor do JSON/XML: número em centavos ou texto em
 * maiúsculas (zeros e textos curtos ficam de fora). No XML tudo é texto, então
 * texto numérico também vale como número. Aproximadas: número sem os zeros à
 * esquerda (nNF 19532 ≈ NFE_NUMDOC 000000019532), chave com prefixo
 * (Id "NFe3526…" ≈ NFE_ACESSO) e data/hora com fuso ("2026-12-01T13:10:48-03:00").
 */
function chavesDoJson(v: unknown): Chave[] {
  if (typeof v === "number") return Number.isFinite(v) && Math.round(v * 100) !== 0 ? [{ k: `n:${Math.round(v * 100)}`, aproximado: false }] : [];
  if (typeof v !== "string") return [];
  const t = v.trim();
  const res: Chave[] = [];
  if (t.length >= 3) res.push({ k: `s:${t.toUpperCase()}`, aproximado: false });
  // como no índice: inteiros pequenos (flags, quantidades) casariam com qualquer coluna
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(t) && Math.round(Number(t) * 100) !== 0 && (t.includes(".") || Math.abs(Number(t)) >= 1000))
    res.push({ k: `n:${Math.round(Number(t) * 100)}`, aproximado: false });
  if (/^\d+$/.test(t) && t.replace(/^0+/, "").length >= 4) res.push({ k: `z:${t.replace(/^0+/, "")}`, aproximado: true });
  const prefixada = /^#?[A-Za-z]{2,4}(\d{20,})$/.exec(t);
  if (prefixada) res.push({ k: `s:${prefixada[1]}`, aproximado: true });
  const dh = DATA_HORA.exec(t);
  if (dh) {
    res.push({ k: `t:${dh[1]} ${dh[2]}`, aproximado: true });
    res.push({ k: `d:${dh[1]}`, aproximado: true });
  }
  return res;
}

/**
 * Índice "valor → colunas" com as colunas do registro e das linhas ligadas.
 * Texto com prefixo (ex.: "MLB_SHML4856...") também casa sem o prefixo, como aproximado.
 */
export function indiceDeValores(aba: Aba, registro: number, abas: Aba[]): Map<string, Correspondencia[]> {
  const indice = new Map<string, Correspondencia[]>();
  const registrar = (k: string, c: Correspondencia) => {
    const l = indice.get(k) ?? [];
    if (!l.some((x) => x.coluna === c.coluna)) l.push(c);
    indice.set(k, l);
  };
  const daLinha = (a: Aba, i: number, prefixo: string) =>
    a.dados.colunas.forEach((c, j) => {
      const v = a.dados.linhas[i][j]?.trim();
      if (!v || lerJson(v) !== undefined || pareceXml(v)) return;
      const coluna = `${prefixo}${c.nome}`;
      // inteiros pequenos (flags, códigos curtos) casariam com qualquer quantidade ou id do JSON
      const numero = c.tipo === "decimal" || (c.tipo === "inteiro" && !/^-?0\d/.test(v) && Math.abs(Number(v)) >= 1000);
      if (numero && Number.isFinite(Number(v))) {
        const n = Math.round(Number(v) * 100);
        if (n !== 0) registrar(`n:${n}`, { coluna, valor: v, aproximado: false });
      }
      if (v.length >= 3) registrar(`s:${v.toUpperCase()}`, { coluna, valor: v, aproximado: false });
      const k = v.indexOf("_");
      if (k > 0 && v.length - k - 1 >= 6) registrar(`s:${v.slice(k + 1).toUpperCase()}`, { coluna, valor: v, aproximado: true });
      // números com zeros à esquerda (NFE_NUMDOC 000000019532), data/hora e data
      if (/^\d+$/.test(v) && v.replace(/^0+/, "").length >= 4) registrar(`z:${v.replace(/^0+/, "")}`, { coluna, valor: v, aproximado: true });
      const dh = DATA_HORA.exec(v);
      if (dh) registrar(`t:${dh[1]} ${dh[2]}`, { coluna, valor: v, aproximado: true });
      else if (/^\d{4}-\d{2}-\d{2}$/.test(v)) registrar(`d:${v}`, { coluna, valor: v, aproximado: true });
    });
  daLinha(aba, registro, "");
  for (const r of relacionadosDoRegistro(aba, registro, abas)) {
    const destino = abas.find((a) => a.id === r.abaId);
    const linhas = linhasDoRelacionado(r, abas);
    if (destino && linhas.length === 1) daLinha(destino, linhas[0], `${destino.nome}.`);
  }
  return indice;
}

/** Colunas com o mesmo valor; uma vez por coluna, as exatas primeiro. */
export function correspondencias(indice: Map<string, Correspondencia[]>, v: unknown): Correspondencia[] {
  const todas = chavesDoJson(v).flatMap(({ k, aproximado }) => (indice.get(k) ?? []).map((c) => ({ ...c, aproximado: c.aproximado || aproximado })));
  todas.sort((a, b) => Number(a.aproximado) - Number(b.aproximado));
  const vistas = new Set<string>();
  return todas.filter((c) => !vistas.has(c.coluna) && vistas.add(c.coluna));
}

/** Caminhos (com os ancestrais) cujo nome ou valor contém o termo. */
export function buscarNoJson(dado: unknown, termo: string): { achados: Set<string>; abrir: Set<string> } {
  const t = termo.trim().toLowerCase();
  const achados = new Set<string>();
  const abrir = new Set<string>();
  if (!t) return { achados, abrir };
  const visitar = (v: unknown, caminho: string, ancestrais: string[], nome: string) => {
    const folha = v === null || typeof v !== "object";
    if (nome.toLowerCase().includes(t) || (folha && String(v).toLowerCase().includes(t))) {
      achados.add(caminho);
      ancestrais.forEach((a) => abrir.add(a));
    }
    if (folha) return;
    const filhos: [string | number, unknown][] = Array.isArray(v) ? v.map((x, k) => [k, x]) : Object.entries(v as object);
    for (const [k, x] of filhos) visitar(x, juntarCaminho(caminho, k), [...ancestrais, caminho], String(k));
  };
  visitar(dado, "$", [], "");
  return { achados, abrir };
}
