import type { Perfil } from "@/config/perfis";
import { colunaDestaque } from "./destaque";
import type { Aba } from "./estado";
import { buscarPerfil } from "./perfis";
import { formatarValor } from "./formatacao";
import { identSql, literalSql } from "./sql";
import type { Coluna, ResultadoParse, Valor } from "./tipos";

/**
 * Saídas da aba atual. Sempre recebem os índices das linhas (já filtradas e
 * ordenadas) e das colunas visíveis. Valores saem como o raw original; NULL sai como "NULL".
 */

const texto = (v: Valor) => (v === null ? "NULL" : v);

/**
 * Texto que o Excel executaria como fórmula ao abrir o CSV (começa com = + - @, TAB ou CR)
 * ganha um apóstrofo na frente e passa a ser lido como texto. Números (ex.: -12.50) ficam como estão.
 */
export function neutralizarFormula(v: string): string {
  return /^[=+\-@\t\r]/.test(v) && !/^[+-]?\d+([.,]\d+)?$/.test(v) ? `'${v}` : v;
}

export function campoCSV(bruto: string): string {
  const v = neutralizarFormula(bruto);
  return /[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** CSV com separador ";" e BOM UTF-8, para o Excel pt-BR abrir corretamente. */
export function gerarCSV(dados: ResultadoParse, linhas: number[], colunas: number[]): string {
  const out: string[] = [colunas.map((j) => campoCSV(dados.colunas[j].nome)).join(";")];
  for (const i of linhas) {
    const l = dados.linhas[i];
    out.push(colunas.map((j) => campoCSV(texto(l[j]))).join(";"));
  }
  return "﻿" + out.join("\r\n") + "\r\n";
}

/** "COLUNA: valor", um campo por linha, registros separados por linha em branco. */
export function gerarLista(dados: ResultadoParse, linhas: number[], colunas: number[]): string {
  return linhas
    .map((i) => colunas.map((j) => `${dados.colunas[j].nome}: ${texto(dados.linhas[i][j])}`).join("\n"))
    .join("\n\n");
}

function campoTabulado(v: string): string {
  return /[\t"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Cabeçalho + linhas separadas por TAB, para colar no Excel. Sem cabeçalho: só as células (Ctrl+C na tabela). */
export function gerarTabulado(dados: ResultadoParse, linhas: number[], colunas: number[], cabecalho = true): string {
  const out = cabecalho ? [colunas.map((j) => campoTabulado(dados.colunas[j].nome)).join("\t")] : [];
  for (const i of linhas) out.push(colunas.map((j) => campoTabulado(texto(dados.linhas[i][j]))).join("\t"));
  return out.join("\n");
}

export type CelulaPlanilha = { t: "s"; v: string } | { t: "n"; v: number; z?: string };

/**
 * Células para o .xlsx: inteiros e decimais como número; todo o resto (códigos
 * com zero à esquerda, chaves longas, datas, NULL) como texto, sem conversão.
 */
export function celulasPlanilha(dados: ResultadoParse, linhas: number[], colunas: number[]): CelulaPlanilha[][] {
  const cab: CelulaPlanilha[] = colunas.map((j) => ({ t: "s", v: dados.colunas[j].nome }));
  const corpo = linhas.map((i) =>
    colunas.map((j): CelulaPlanilha => {
      const v = dados.linhas[i][j];
      const c = dados.colunas[j];
      if (v !== null && v !== "" && (c.tipo === "inteiro" || c.tipo === "decimal")) {
        const n = Number(v);
        if (Number.isFinite(n)) {
          return c.tipo === "decimal" ? { t: "n", v: n, z: c.casas > 0 ? "#,##0." + "0".repeat(c.casas) : "0" } : { t: "n", v: n };
        }
      }
      return { t: "s", v: texto(v) };
    }),
  );
  return [cab, ...corpo];
}

export function nomeArquivo(base: string, extensao: string): string {
  const limpo = base.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "consulta";
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${limpo}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.${extensao}`;
}

/** Valor numérico que pode sair sem aspas (JSON/INSERT): só números "limpos", sem zero à esquerda. */
export function numeroLiteral(v: string, c: Coluna): boolean {
  return (c.tipo === "inteiro" || c.tipo === "decimal") && /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v) && v.length < 16;
}

/** Lista de objetos { COLUNA: valor }; números limpos como número, NULL como null, o resto como texto. */
export function gerarJSON(dados: ResultadoParse, linhas: number[], colunas: number[]): string {
  const objs = linhas.map((i) => {
    const o: Record<string, string | number | null> = {};
    for (const j of colunas) {
      const v = dados.linhas[i][j];
      const c = dados.colunas[j];
      o[c.nome] = v === null ? null : numeroLiteral(v, c) ? Number(v) : v;
    }
    return o;
  });
  return JSON.stringify(objs, null, 2);
}

const celulaMd = (v: string) => v.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>");

/** Tabela Markdown (cola formatada em chamados, wikis e no GitHub). Valores exibidos como na tela. */
export function gerarMarkdown(dados: ResultadoParse, linhas: number[], colunas: number[]): string {
  const cols = colunas.map((j) => dados.colunas[j]);
  const alinh = cols.map((c) => (c.tipo === "inteiro" || c.tipo === "decimal" ? "---:" : "---"));
  const out = [`| ${cols.map((c) => celulaMd(c.nome)).join(" | ")} |`, `| ${alinh.join(" | ")} |`];
  for (const i of linhas) {
    out.push(`| ${colunas.map((j) => { const v = dados.linhas[i][j]; return v === null ? "NULL" : celulaMd(formatarValor(v, dados.colunas[j].tipo)); }).join(" | ")} |`);
  }
  return out.join("\n");
}

/**
 * Colunas para o SQL gerado: o nome como veio no cabeçalho (não o "X (2)" dado às
 * repetidas), entre crases quando precisa. Colunas com o mesmo nome entram uma vez só.
 */
function colunasSql(dados: ResultadoParse, colunas: number[]): { j: number; nome: string }[] {
  const vistos = new Set<string>();
  const res: { j: number; nome: string }[] = [];
  for (const j of colunas) {
    const original = dados.colunas[j].original ?? dados.colunas[j].nome;
    if (vistos.has(original)) continue;
    vistos.add(original);
    res.push({ j, nome: identSql(original) });
  }
  return res;
}

/** Um INSERT por linha, com os valores originais (para reproduzir o registro em outra base). */
export function gerarInsert(dados: ResultadoParse, linhas: number[], colunas: number[], tabela: string): string {
  const cols = colunasSql(dados, colunas);
  const nomes = cols.map((c) => c.nome).join(", ");
  return linhas
    .map((i) => {
      const vals = cols.map(({ j }) => {
        const v = dados.linhas[i][j];
        return v === null ? "NULL" : numeroLiteral(v, dados.colunas[j]) ? v : literalSql(v);
      });
      return `INSERT INTO ${identSql(tabela)} (${nomes}) VALUES (${vals.join(", ")});`;
    })
    .join("\n");
}

/** Condição de igualdade com o valor original (NULL vira IS NULL). */
export function condicaoSql(nome: string, v: Valor, c: Coluna): string {
  return v === null ? `${nome} IS NULL` : `${nome} = ${numeroLiteral(v, c) ? v : literalSql(v)}`;
}

/**
 * Colunas candidatas a identificar o registro no SELECT gerado, em ordem de preferência:
 * a coluna em destaque (ex.: NUMPOK, como no Montar consulta), a chave do perfil, a coluna de
 * título e as fixadas na tabela.
 */
export function chavesDoSelect(dados: ResultadoParse, perfil: Perfil | undefined, fixas: readonly number[] = []): string[] {
  const nomes = [colunaDestaque(dados.colunas, perfil)?.nome, perfil?.chave, perfil?.colunaTitulo, ...fixas.map((j) => dados.colunas[j]?.nome)];
  return [...new Set(nomes.filter((n): n is string => !!n))];
}

/** Filtro do SELECT copiado pelo destaque do registro pai (ver `Perfil.selectPeloPai`). */
export type SelectPai = { coluna: string; tabelaPai: string; colunaPai: string; destaque: string; destaques: Map<string, string> };

/**
 * Monta o `SelectPai` do perfil a partir das abas abertas: para cada valor de
 * `coluna` (ex.: FDO_SEQGER), o destaque (ex.: FGO_NUMPOK) da linha do pai.
 */
export function selectPaiDoPerfil(perfil: Perfil | undefined, abas: readonly Aba[]): SelectPai | undefined {
  const cfg = perfil?.selectPeloPai;
  const pai = cfg && buscarPerfil(cfg.perfil);
  if (!cfg || !pai?.destaque) return undefined;
  const destaques = new Map<string, string>();
  for (const a of abas) {
    if (a.perfilId !== pai.id) continue;
    const jc = a.dados.colunas.findIndex((c) => c.nome === cfg.colunaPai);
    const jd = a.dados.colunas.findIndex((c) => c.nome === pai.destaque!.coluna);
    if (jc < 0 || jd < 0) continue;
    for (const l of a.dados.linhas) {
      const k = (l[jc] ?? "").trim();
      const v = (l[jd] ?? "").trim();
      if (k && v && !destaques.has(k)) destaques.set(k, v);
    }
  }
  return destaques.size === 0 ? undefined : { coluna: cfg.coluna, tabelaPai: pai.tabela ?? pai.id, colunaPai: cfg.colunaPai, destaque: pai.destaque.coluna, destaques };
}

/**
 * SELECT que busca de volta os registros copiados, para a programação analisar.
 * O WHERE usa a primeira coluna candidata (`chave`) que existe no resultado e está
 * preenchida em todos os registros: `WHERE CHAVE IN (…)`. Sem nenhuma, cada registro é
 * identificado pelos valores das colunas copiadas (textos longos ficam de fora).
 */
export function gerarSelect(dados: ResultadoParse, linhas: number[], colunas: number[], tabela: string, chave?: string | readonly string[], pai?: SelectPai): string {
  const cols = colunasSql(dados, colunas);
  const cabeca = `SELECT ${colunas.length === dados.colunas.length ? "*" : cols.map((c) => c.nome).join(", ")}\nFROM ${identSql(tabela)}`;
  if (pai) {
    // ex.: itens da FATDOR pelo NUMPOK do pedido (FATGOR)
    const jp = dados.colunas.findIndex((c) => c.nome === pai.coluna);
    const ds = jp < 0 ? [] : linhas.map((i) => pai.destaques.get((dados.linhas[i][jp] ?? "").trim()));
    if (ds.length > 0 && ds.every((d) => d !== undefined)) {
      const vs = [...new Set(ds as string[])].map(literalSql);
      const cond = vs.length === 1 ? `= ${vs[0]}` : `IN (${vs.join(", ")})`;
      return `${cabeca}\nWHERE ${identSql(pai.coluna)} IN (SELECT ${identSql(pai.colunaPai)} FROM ${identSql(pai.tabelaPai)} WHERE ${identSql(pai.destaque)} ${cond});`;
    }
  }
  const candidatas = chave === undefined ? [] : typeof chave === "string" ? [chave] : chave;
  let jChave = -1;
  for (const nome of candidatas) {
    const j = dados.colunas.findIndex((c) => c.nome.toUpperCase() === nome.toUpperCase());
    if (j >= 0 && linhas.every((i) => (dados.linhas[i][j] ?? "").trim() !== "")) {
      jChave = j;
      break;
    }
  }
  if (jChave >= 0) {
    const c = dados.colunas[jChave];
    const nomeChave = identSql(c.original ?? c.nome);
    const valores = [...new Set(linhas.map((i) => dados.linhas[i][jChave]))];
    const naoNulos = valores.filter((v): v is string => v !== null).map((v) => (numeroLiteral(v, c) ? v : literalSql(v)));
    const conds: string[] = [];
    if (naoNulos.length === 1) conds.push(`${nomeChave} = ${naoNulos[0]}`);
    else if (naoNulos.length > 1) conds.push(`${nomeChave} IN (${naoNulos.join(", ")})`);
    if (valores.includes(null)) conds.push(`${nomeChave} IS NULL`);
    return `${cabeca}\nWHERE ${conds.join(" OR ")};`;
  }
  const filtros = [
    ...new Set(
      linhas.map((i) =>
        cols
          .filter(({ j }) => (dados.linhas[i][j] ?? "").length <= 100)
          .map(({ j, nome }) => condicaoSql(nome, dados.linhas[i][j], dados.colunas[j]))
          .join(" AND "),
      ),
    ),
  ].filter((f) => f !== "");
  if (filtros.length === 0) return `${cabeca};`;
  if (filtros.length === 1) return `${cabeca}\nWHERE ${filtros[0]};`;
  return `${cabeca}\nWHERE (${filtros[0]})\n${filtros.slice(1).map((f) => `   OR (${f})`).join("\n")};`;
}

/** Tabela em texto com colunas alinhadas (como o resultado do cliente mysql no terminal). */
export function gerarTextoTabela(dados: ResultadoParse, linhas: number[], colunas: number[]): string {
  const cols = colunas.map((j) => dados.colunas[j]);
  const corpo = linhas.map((i) =>
    colunas.map((j) => {
      const v = dados.linhas[i][j];
      return v === null ? "NULL" : formatarValor(v, dados.colunas[j].tipo).replace(/\r?\n/g, " ");
    }),
  );
  const larg = cols.map((c, k) => Math.max(c.nome.length, ...corpo.map((l) => l[k].length)));
  const direita = cols.map((c) => c.tipo === "inteiro" || c.tipo === "decimal");
  const borda = "+" + larg.map((w) => "-".repeat(w + 2)).join("+") + "+";
  const linha = (vals: string[], cab: boolean) =>
    "| " + vals.map((v, k) => (direita[k] && !cab ? v.padStart(larg[k]) : v.padEnd(larg[k]))).join(" | ") + " |";
  return [borda, linha(cols.map((c) => c.nome), true), borda, ...corpo.map((l) => linha(l, false)), borda].join("\n");
}

export type FormatoCopia = "tabulado" | "csv" | "json" | "markdown" | "insert" | "select" | "texto" | "lista";

export const FORMATOS_COPIA: { id: FormatoCopia; rotulo: string; descricao: string }[] = [
  { id: "tabulado", rotulo: "Tabulado (Excel)", descricao: "Cabeçalho + linhas separadas por TAB" },
  { id: "csv", rotulo: "CSV", descricao: "Separado por ;" },
  { id: "json", rotulo: "JSON", descricao: "Lista de objetos { COLUNA: valor }" },
  { id: "markdown", rotulo: "Markdown", descricao: "Tabela para chamados, wikis e GitHub" },
  { id: "insert", rotulo: "SQL INSERT", descricao: "Um INSERT por linha, valores originais" },
  { id: "select", rotulo: "SQL SELECT", descricao: "Consulta que busca estes registros no banco" },
  { id: "texto", rotulo: "Texto alinhado", descricao: "Como o cliente mysql no terminal" },
  { id: "lista", rotulo: "Lista", descricao: "COLUNA: valor, um campo por linha" },
];

/** Texto da seleção/resultado no formato escolhido. */
export function gerarFormato(formato: FormatoCopia, dados: ResultadoParse, linhas: number[], colunas: number[], tabela: string, chave?: string | readonly string[], pai?: SelectPai): string {
  switch (formato) {
    case "tabulado":
      return gerarTabulado(dados, linhas, colunas);
    case "csv":
      return gerarCSV(dados, linhas, colunas).replace(/^\uFEFF/, "");
    case "json":
      return gerarJSON(dados, linhas, colunas);
    case "markdown":
      return gerarMarkdown(dados, linhas, colunas);
    case "insert":
      return gerarInsert(dados, linhas, colunas, tabela);
    case "select":
      return gerarSelect(dados, linhas, colunas, tabela, chave, pai);
    case "texto":
      return gerarTextoTabela(dados, linhas, colunas);
    case "lista":
      return gerarLista(dados, linhas, colunas);
  }
}
