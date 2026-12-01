import type { Aba } from "./estado";
import type { ResultadoParse } from "./tipos";
import { buscarPerfil, chaveParaDestino, chaveRelacao, ligacoesDoPerfil, linhasLigadas, outroBanco, type ChaveExtra } from "./perfis";

/** Extras de um Relacionado no formato de `linhasLigadas`. */
export function extrasLigacao(extras: Relacionado["extras"]): ChaveExtra[] {
  return extras.map((e) => ({ j: e.coluna, valor: e.chave }));
}

export type Relacionado = {
  rotulo: string;
  abaId: string;
  abaNome: string;
  /** coluna da aba destino usada no filtro */
  colunaDestino: number;
  colunaDestinoNome: string;
  /** chave normalizada (raw com trim); null quando o registro não tem chave */
  chave: string | null;
  /** demais colunas da chave composta, na aba destino, com o valor deste registro */
  extras: { coluna: number; nome: string; chave: string | null }[];
  quantidade: number;
  /** nenhum registro ligado é normal (ex.: "Não é KIT"): mostrar neutro, não como erro */
  vazioNormal?: string;
};

/**
 * Relações ativas para um registro: só aparecem quando há outra aba aberta com
 * o perfil declarado e as duas colunas da ligação existem nos resultados.
 */
export function relacionadosDoRegistro(aba: Aba, registro: number, abas: Aba[]): Relacionado[] {
  if (!aba.perfilId) return [];
  const res: Relacionado[] = [];
  for (const lig of ligacoesDoPerfil(aba.perfilId)) {
    const jOrigem = aba.dados.colunas.findIndex((c) => c.nome === lig.colunaOrigem);
    if (jOrigem < 0) continue;
    const destinos = abas.filter((a) => a.id !== aba.id && a.perfilId === lig.perfilDestino);
    for (const destino of destinos) {
      const jDestino = destino.dados.colunas.findIndex((c) => c.nome === lig.colunaDestino);
      if (jDestino < 0) continue;
      // ERP × HUB: o número do marketplace vai com ou sem prefixo, conforme o destino
      const valor = chaveParaDestino(chaveRelacao(aba.dados.linhas[registro]?.[jOrigem] ?? null), lig);
      // partes da chave composta presentes nos dois resultados (as ausentes não restringem)
      const extras = lig.extras.flatMap((e) => {
        const jo = aba.dados.colunas.findIndex((c) => c.nome === e.origem);
        const jd = destino.dados.colunas.findIndex((c) => c.nome === e.destino);
        return jo < 0 || jd < 0 ? [] : [{ coluna: jd, nome: e.destino, chave: chaveRelacao(aba.dados.linhas[registro]?.[jo] ?? null) }];
      });
      res.push({
        rotulo: destinos.length > 1 ? `${lig.rotulo} — ${destino.nome}` : lig.rotulo,
        abaId: destino.id,
        abaNome: destino.nome,
        colunaDestino: jDestino,
        colunaDestinoNome: lig.colunaDestino,
        chave: chaveRelacao(valor),
        extras,
        quantidade: linhasLigadas(valor, destino.dados.linhas, jDestino, extrasLigacao(extras)).length,
        ...(lig.vazioNormal ? { vazioNormal: lig.vazioNormal } : {}),
      });
    }
  }
  return res;
}

export type RelacaoPendente = {
  rotulo: string;
  perfilDestino: string;
  /** nome da tabela para o SQL sugerido */
  tabela: string;
  colunaDestino: string;
  /** coluna deste registro usada como chave */
  colunaOrigem: string;
  /** null quando a coluna de origem está vazia/NULL (ex.: pedido sem fatura) */
  chave: string | null;
  /** demais colunas da chave composta (nome no destino) com o valor deste registro */
  extras: { coluna: string; chave: string | null }[];
  /** a tabela fica em outro banco (ex.: "HUB"): o SQL roda lá, nunca em JOIN com esta */
  banco?: string;
};

/** Relações declaradas no perfil cuja aba ainda não foi aberta (para sugerir a consulta). */
export function relacoesPendentes(aba: Aba, registro: number, abas: Aba[]): RelacaoPendente[] {
  if (!aba.perfilId) return [];
  const res: RelacaoPendente[] = [];
  for (const lig of ligacoesDoPerfil(aba.perfilId)) {
    if (abas.some((a) => a.id !== aba.id && a.perfilId === lig.perfilDestino)) continue;
    const j = aba.dados.colunas.findIndex((c) => c.nome === lig.colunaOrigem);
    if (j < 0) continue;
    const chave = chaveParaDestino(chaveRelacao(aba.dados.linhas[registro]?.[j] ?? null), lig);
    const destino = buscarPerfil(lig.perfilDestino);
    const banco = outroBanco(aba.perfilId, lig.perfilDestino);
    res.push({
      ...(banco ? { banco } : {}),
      rotulo: lig.rotulo,
      perfilDestino: lig.perfilDestino,
      tabela: destino?.tabela ?? lig.perfilDestino,
      colunaDestino: lig.colunaDestino,
      colunaOrigem: lig.colunaOrigem,
      chave,
      extras: lig.extras.flatMap((e) => {
        const jo = aba.dados.colunas.findIndex((c) => c.nome === e.origem);
        return jo < 0 ? [] : [{ coluna: e.destino, chave: chaveRelacao(aba.dados.linhas[registro]?.[jo] ?? null) }];
      }),
    });
  }
  return res;
}

export type CadastroPendente = {
  /** rótulo da coluna, ou o `grupo` quando várias colunas apontam para o mesmo registro */
  rotulo: string;
  /** rótulos de todas as colunas que apontam para o registro (para a dica) */
  papeis: string[];
  tabela: string;
  colunaTabela: string;
  colunas: string[];
  chave: string;
};

/**
 * Cadastros apontados pelo registro (chaves estrangeiras), para o SELECT individual.
 * Colunas vazias ficam de fora; colunas que apontam para o mesmo registro viram uma linha só.
 */
export function cadastrosPendentes(aba: Aba, registro: number): CadastroPendente[] {
  const res: CadastroPendente[] = [];
  for (const c of buscarPerfil(aba.perfilId)?.cadastros ?? []) {
    const j = aba.dados.colunas.findIndex((col) => col.nome === c.coluna);
    if (j < 0) continue;
    const chave = chaveRelacao(aba.dados.linhas[registro]?.[j] ?? null);
    if (chave === null) continue;
    const igual = res.find((r) => r.tabela === c.tabela && r.colunaTabela === c.colunaTabela && r.chave === chave);
    if (igual) {
      igual.rotulo = c.grupo ?? igual.rotulo;
      igual.papeis.push(c.rotulo);
      igual.colunas.push(c.coluna);
    } else {
      res.push({ rotulo: c.rotulo, papeis: [c.rotulo], tabela: c.tabela, colunaTabela: c.colunaTabela, colunas: [c.coluna], chave });
    }
  }
  return res;
}

/**
 * Dados do registro para a Tela, com as `colunasLigadas` do perfil trazidas da
 * aba ligada (primeiro registro correspondente), ex.: medidas da DESSIT no item.
 * Retorna um resultado de uma linha (o registro) — ou os dados originais quando
 * não há nada a acrescentar.
 */
export function dadosComColunasLigadas(aba: Aba, registro: number, abas: Aba[]): { dados: ResultadoParse; registro: number } {
  const perfil = buscarPerfil(aba.perfilId);
  const original = { dados: aba.dados, registro };
  if (!perfil?.colunasLigadas?.length || !aba.dados.linhas[registro]) return original;
  const existentes = new Set(aba.dados.colunas.map((c) => c.nome));
  const colunas = [...aba.dados.colunas];
  const linha = [...aba.dados.linhas[registro]];
  const rels = relacionadosDoRegistro(aba, registro, abas);
  for (const { perfil: perfilLigado, colunas: nomes } of perfil.colunasLigadas) {
    const faltam = nomes.filter((n) => !existentes.has(n));
    if (faltam.length === 0) continue;
    for (const rel of rels) {
      const destino = abas.find((a) => a.id === rel.abaId);
      if (destino?.perfilId !== perfilLigado || rel.chave === null) continue;
      const [i] = linhasLigadas(rel.chave, destino.dados.linhas, rel.colunaDestino, extrasLigacao(rel.extras));
      if (i === undefined) continue;
      for (const n of faltam) {
        const j = destino.dados.colunas.findIndex((c) => c.nome === n);
        if (j < 0 || existentes.has(n)) continue;
        existentes.add(n);
        colunas.push(destino.dados.colunas[j]);
        linha.push(destino.dados.linhas[i][j]);
      }
      break;
    }
  }
  if (colunas.length === aba.dados.colunas.length) return original;
  return { dados: { ...aba.dados, colunas, linhas: [linha] }, registro: 0 };
}

/**
 * Nome/descrição de um registro: a `colunaNome` do perfil ou, sem ela, a primeira coluna
 * de nome da tabela pelo prefixo da chave (OPE_NOM…, EMP_RAZ…, CND_DES…).
 */
export function nomeDoRegistro(aba: Aba, i: number): string | null {
  const perfil = buscarPerfil(aba.perfilId);
  const linha = aba.dados.linhas[i];
  if (!linha) return null;
  const valor = (j: number) => (j >= 0 ? chaveRelacao(linha[j]) : null);
  const nomes = aba.dados.colunas.map((c) => c.nome.toUpperCase());
  if (perfil?.colunaNome) {
    const v = valor(nomes.indexOf(perfil.colunaNome.toUpperCase()));
    if (v) return v;
  }
  const prefixo = (perfil?.chave ?? perfil?.colunaTitulo ?? "").split("_")[0];
  if (!prefixo) return null;
  for (const re of [/^NOM/, /^RAZ/, /^DES/, /^FAN/]) {
    for (let j = 0; j < nomes.length; j++) {
      const [p, resto] = [nomes[j].slice(0, prefixo.length + 1), nomes[j].slice(prefixo.length + 1)];
      if (p !== `${prefixo}_` || !re.test(resto) || aba.dados.colunas[j].tipo !== "texto") continue;
      const v = valor(j);
      if (v) return v;
    }
  }
  return null;
}

/**
 * Nome de cada código do registro que aponta para um cadastro com a aba aberta
 * (vendedor, empresa, transportadora… e o cliente), por nome de coluna.
 * Ex.: FGO_CODVEN → "VENDAS MERCADO LIVRE".
 */
export function nomesDosCadastros(aba: Aba, registro: number, abas: Aba[]): Map<string, string> {
  const res = new Map<string, string>();
  const linha = aba.dados.linhas[registro];
  const perfil = buscarPerfil(aba.perfilId);
  if (!linha || !perfil) return res;
  const tabelaDe = (a: Aba) => {
    const p = buscarPerfil(a.perfilId);
    return p ? (p.tabela ?? p.id) : null;
  };
  for (const c of perfil.cadastros ?? []) {
    const j = aba.dados.colunas.findIndex((col) => col.nome === c.coluna);
    const chave = j >= 0 ? chaveRelacao(linha[j]) : null;
    if (chave === null || res.has(c.coluna)) continue;
    for (const destino of abas.filter((a) => a.id !== aba.id && tabelaDe(a) === c.tabela)) {
      const jd = destino.dados.colunas.findIndex((col) => col.nome === c.colunaTabela);
      const [i] = jd < 0 ? [] : linhasLigadas(chave, destino.dados.linhas, jd, []);
      const nome = i === undefined ? null : nomeDoRegistro(destino, i);
      if (nome) {
        res.set(c.coluna, nome);
        break;
      }
    }
  }
  // relações simples com tabelas que têm nome (cliente do pedido, item, marca)
  for (const r of relacionadosDoRegistro(aba, registro, abas)) {
    const destino = abas.find((a) => a.id === r.abaId);
    const lig = ligacoesDoPerfil(perfil.id).find((l) => l.perfilDestino === destino?.perfilId && l.colunaDestino === r.colunaDestinoNome);
    if (!destino || !lig || r.chave === null || res.has(lig.colunaOrigem) || !buscarPerfil(destino.perfilId)?.colunaNome) continue;
    const [i] = linhasLigadas(r.chave, destino.dados.linhas, r.colunaDestino, extrasLigacao(r.extras));
    const nome = i === undefined ? null : nomeDoRegistro(destino, i);
    if (nome) res.set(lig.colunaOrigem, nome);
  }
  return res;
}
