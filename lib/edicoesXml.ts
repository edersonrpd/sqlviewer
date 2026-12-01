import type { Aba } from "./estado";
import { lerXml } from "./xml";

/**
 * XMLs editados na visão JSON/XML, por célula (`abaId:linha:coluna`, o id da fonte).
 * Os dados colados não mudam: a edição vale na visão, nas saídas (Copiar XML editado,
 * Copiar UPDATE) e vai junto no arquivo da sessão.
 */

export type EdicaoXml = { original: string; texto: string; alterados: Set<string> };

/** Como a edição vai no arquivo da sessão (o original já está nos dados da aba). */
export type EdicaoXmlSalva = { aba: string; linha: number; coluna: number; texto: string; alterados: string[] };

const EDICOES = new Map<string, EdicaoXml>();

export const idCelula = (abaId: string, linha: number, coluna: number) => `${abaId}:${linha}:${coluna}`;

/** Edição da célula, só se o valor original ainda for o mesmo. */
export function edicaoXml(id: string, original: string): EdicaoXml | null {
  const e = EDICOES.get(id);
  return e && e.original === original ? e : null;
}

export function guardarEdicaoXml(id: string, edicao: EdicaoXml): void {
  EDICOES.set(id, edicao);
}

export function descartarEdicaoXml(id: string): void {
  EDICOES.delete(id);
}

/** Edições das abas abertas, para salvar na sessão. */
export function edicoesParaSalvar(abas: Aba[]): EdicaoXmlSalva[] {
  const res: EdicaoXmlSalva[] = [];
  for (const [id, e] of EDICOES) {
    const m = /^(.*):(\d+):(\d+)$/.exec(id);
    if (!m) continue;
    const [aba, linha, coluna] = [m[1], Number(m[2]), Number(m[3])];
    const a = abas.find((x) => x.id === aba);
    if (a?.dados.linhas[linha]?.[coluna] !== e.original) continue;
    res.push({ aba, linha, coluna, texto: e.texto, alterados: [...e.alterados] });
  }
  return res;
}

/** Edição lida do arquivo, pela posição da aba na sessão (as abas ganham ids novos ao abrir). */
export type EdicaoXmlLida = { indiceAba: number; linha: number; coluna: number; original: string; texto: string; alterados: string[] };

/**
 * Edições do arquivo da sessão, conferidas contra as abas lidas: a célula precisa existir
 * e ter XML, e o texto editado precisa ser XML. As demais são ignoradas.
 */
export function lerEdicoesSalvas(bruto: unknown, abas: Aba[]): EdicaoXmlLida[] {
  if (!Array.isArray(bruto)) return [];
  const res: EdicaoXmlLida[] = [];
  for (const item of bruto) {
    const o = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const indiceAba = abas.findIndex((x) => x.id === o.aba);
    if (indiceAba < 0 || !Number.isInteger(o.linha) || !Number.isInteger(o.coluna) || typeof o.texto !== "string") continue;
    const original = abas[indiceAba].dados.linhas[o.linha as number]?.[o.coluna as number];
    if (typeof original !== "string" || lerXml(original) === undefined || lerXml(o.texto) === undefined) continue;
    const alterados = Array.isArray(o.alterados) ? o.alterados.filter((x): x is string => typeof x === "string") : [];
    res.push({ indiceAba, linha: o.linha as number, coluna: o.coluna as number, original, texto: o.texto, alterados });
  }
  return res;
}

/** Guarda as edições lidas da sessão, com os ids que as abas receberam ao abrir. */
export function aplicarEdicoes(lidas: EdicaoXmlLida[], idsDasAbas: string[]): void {
  for (const e of lidas) {
    const id = idsDasAbas[e.indiceAba];
    if (id) EDICOES.set(idCelula(id, e.linha, e.coluna), { original: e.original, texto: e.texto, alterados: new Set(e.alterados) });
  }
}
