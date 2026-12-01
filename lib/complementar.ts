import { inferirTipo } from "./parser";
import type { Coluna, ResultadoParse, Valor } from "./tipos";

/**
 * Junta um resultado novo da mesma tabela numa aba já aberta (ex.: colar o JOIN
 * complementar sem abrir outra aba da LOGNFE). As colunas que faltavam entram no
 * fim; as linhas que já existiam (iguais em todas as colunas) não se repetem.
 * As colunas existentes mantêm o índice, então filtros e seleção continuam valendo.
 */
export type Mescla = { dados: ResultadoParse; novasLinhas: number; novasColunas: number };

export function mesclarDados(atual: ResultadoParse, novo: ResultadoParse): Mescla {
  const colunas: Coluna[] = [...atual.colunas];
  const indice = new Map(colunas.map((c, j) => [c.nome, j]));
  for (const c of novo.colunas) {
    if (indice.has(c.nome)) continue;
    indice.set(c.nome, colunas.length);
    colunas.push(c);
  }
  const n = colunas.length;
  const completar = (l: Valor[]) => (l.length === n ? l : [...l, ...Array<Valor>(n - l.length).fill(null)]);
  const linhas = atual.linhas.map(completar);
  const vistas = new Set(linhas.map((l) => JSON.stringify(l)));
  // posição de cada coluna do resultado novo na aba
  const destino = novo.colunas.map((c) => indice.get(c.nome)!);
  let novasLinhas = 0;
  for (const l of novo.linhas) {
    const linha = Array<Valor>(n).fill(null);
    destino.forEach((j, k) => (linha[j] = l[k] ?? null));
    const chave = JSON.stringify(linha);
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    linhas.push(linha);
    novasLinhas++;
  }
  // tipos conferidos de novo com todas as linhas (ex.: inteiro que ganhou um valor com letras)
  const comTipos = colunas.map((c, j) => ({ ...c, ...inferirTipo(linhas.map((l) => l[j])) }));
  const novasColunas = n - atual.colunas.length;
  const mensagem =
    novasLinhas === 0 && novasColunas === 0
      ? "Complementada com um resultado colado: nenhuma linha nova (já estavam na aba)."
      : `Complementada com um resultado colado: ${novasLinhas} linha(s) nova(s)${novasColunas ? `, ${novasColunas} coluna(s) nova(s)` : ""}.`;
  return {
    dados: { colunas: comTipos, linhas, avisos: [...atual.avisos.filter((a) => a.tipo !== "complemento"), { tipo: "complemento", mensagem }] },
    novasLinhas,
    novasColunas,
  };
}
