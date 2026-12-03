import type { Perfil, Relacao } from "@/config/perfis";
import { inferirTipo } from "./parser";
import { literalSql } from "./sql";
import { buscarPerfil, chaveRelacao, ligacoesDoPerfil, outroBanco, type LigacaoPerfil } from "./perfis";
import type { Coluna, ResultadoParse, Valor } from "./tipos";

/**
 * JOIN "com marcadores": antes das colunas de cada tabela vai uma coluna vazia
 * chamada `>>TABELA`. Ao colar o resultado, `separarPorMarcadores` usa esses
 * marcadores para devolver cada tabela na sua própria aba, sem as linhas
 * repetidas que o JOIN produz (ex.: itens × adiantamentos).
 */

export const PREFIXO_MARCADOR = ">>";

const tabelaDe = (p: Perfil | undefined, id: string) => p?.tabela ?? id;

/** Coluna que identifica um único registro do perfil (para o WHERE do JOIN). */
function colunaChave(p: Perfil): string | undefined {
  return p.chave ?? p.colunaTitulo;
}

const literal = literalSql;

/** `= 'x'` para um valor, `IN ('x', 'y')` para vários. */
export function condicaoValores(valores: string[]): string {
  return valores.length === 1 ? `= ${literal(valores[0])}` : `IN (${valores.map(literal).join(", ")})`;
}

/**
 * Colunas de uma tabela ligada que também entram junto da tabela principal no JOIN
 * (ex.: data do pedido na aba de itens, para filtrar e ordenar ali mesmo).
 */
export type ColunasCopiadas = {
  perfil: string;
  colunas: { coluna: string; alias?: string }[];
  /** aba que recebe as colunas (padrão: a da tabela principal), ex.: nome da marca na aba dos itens */
  para?: string;
};

/** Filtro a mais no WHERE da tabela principal (ex.: domínio do cliente no HUB). */
export type FiltroExtra = { coluna: string; valores: string[] };

/** ` AND col = 'x'` para cada filtro com valores (filtros vazios são ignorados). */
export function condicoesExtras(filtros: FiltroExtra[], alias = ""): string {
  return filtros
    .filter((f) => f.valores.length > 0)
    .map((f) => ` AND ${alias}${f.coluna} ${condicaoValores(f.valores)}`)
    .join("");
}

/**
 * JOIN de um registro com todas as tabelas relacionadas no perfil e, um nível
 * abaixo, com as relações declaradas nessas tabelas (ex.: cadastro dos itens).
 * Retorna null quando não há relações ou o registro não tem chave.
 */
export function sqlJoin(dados: ResultadoParse, registro: number, perfilId: string | null): string | null {
  const perfil = buscarPerfil(perfilId);
  if (!perfil) return null;
  const nomeChave = colunaChave(perfil);
  const jChave = nomeChave ? dados.colunas.findIndex((c) => c.nome === nomeChave) : -1;
  const valorChave = jChave >= 0 ? chaveRelacao(dados.linhas[registro]?.[jChave] ?? null) : null;
  if (!nomeChave || valorChave === null) return null;
  // chave composta (ex.: nº da NF-e + empresa + cliente + série): as demais colunas preenchidas entram no WHERE
  const filtros = (perfil.chaveExtras ?? []).flatMap((col) => {
    const j = dados.colunas.findIndex((c) => c.nome === col);
    const v = j >= 0 ? chaveRelacao(dados.linhas[registro]?.[j] ?? null) : null;
    return v === null ? [] : [{ coluna: col, valores: [v] }];
  });
  return sqlJoinPor(perfil.id, nomeChave, [valorChave], (nome) => dados.colunas.some((c) => c.nome === nome), filtros);
}

/**
 * JOIN "com marcadores" filtrando a tabela principal por `coluna` (um ou vários
 * valores). `existe` diz quais colunas da tabela principal podem ser usadas nas
 * ligações (sem resultado colado, todas as declaradas no perfil).
 */
export function sqlJoinPor(
  perfilId: string,
  coluna: string,
  valores: string[],
  existe: (coluna: string) => boolean = () => true,
  filtros: FiltroExtra[] = [],
  copiar: ColunasCopiadas[] = [],
  /** ligações fixas no lugar das relações do perfil (sem descer um nível) */
  fixas?: Relacao[],
): string | null {
  const perfil = buscarPerfil(perfilId);
  if (!perfil || valores.length === 0) return null;
  const todas: LigacaoPerfil[] = fixas
    ? fixas.map((r) => ({ perfilDestino: r.perfil, colunaOrigem: r.colunaOrigem, colunaDestino: r.colunaDestino, extras: r.extras ?? [], rotulo: r.rotulo }))
    : ligacoesDoPerfil(perfil.id);
  // tabela de outro banco (ex.: HUB × ERP) não tem como entrar num JOIN
  const ligacoes = todas
    .filter((l) => !l.foraDoJoin && !outroBanco(perfil.id, l.perfilDestino) && existe(l.colunaOrigem))
    .map((l) => ({ ...l, extras: l.extras.filter((e) => existe(e.origem)) }));
  if (ligacoes.length === 0) return null;

  const selects = [`'' AS \`${PREFIXO_MARCADOR}${perfil.id}\`, t0.*`];
  const joins: string[] = [];
  const aliases = new Map<string, string>([[perfil.id, "t0"]]);
  // posição de cada tabela em `selects` (as colunas copiadas entram logo depois das dela)
  const posicoes = new Map<string, number>([[perfil.id, 0]]);
  const incluidos = new Set([perfil.id, ...ligacoes.map((l) => l.perfilDestino)]);
  const juntar = (
    destinoId: string,
    colunaDestino: string,
    origem: string,
    colunaOrigem: string,
    extras: { origem: string; destino: string }[] = [],
  ) => {
    const a = `t${joins.length + 1}`;
    aliases.set(destinoId, a);
    posicoes.set(destinoId, selects.length);
    selects.push(`'' AS \`${PREFIXO_MARCADOR}${destinoId}\`, ${a}.*`);
    // a condição "<> ''" evita ligar registros pela chave vazia (ex.: pedido sem NUMPOK);
    // numa chave composta, as demais colunas também precisam ser iguais
    const mais = extras.map((e) => `\n      AND ${a}.${e.destino} = ${origem}.${e.origem}`).join("");
    joins.push(
      `LEFT JOIN ${tabelaDe(buscarPerfil(destinoId), destinoId)} ${a}\n       ON ${a}.${colunaDestino} = ${origem}.${colunaOrigem} AND ${origem}.${colunaOrigem} <> ''${mais}`,
    );
    return a;
  };
  ligacoes.forEach((l) => {
    const a = juntar(l.perfilDestino, l.colunaDestino, "t0", l.colunaOrigem, l.extras);
    // desce um nível pelas relações declaradas na tabela ligada (ex.: FATGOR → FATDOR → CADITE);
    // só quando a ligação também desce, para não subir de volta e puxar tudo do pai
    // (a não ser que a relação inversa peça, ex.: Força de Vendas → FATGOR → itens, NF-e…)
    const inversa = buscarPerfil(l.perfilDestino)?.relacoes?.find((r) => r.perfil === perfil.id && r.inversoDesceNoJoin);
    const desce = perfil.relacoes?.some((r) => r.perfil === l.perfilDestino) || !!inversa;
    if (fixas || !desce) return;
    const exceto = new Set(inversa?.inversoDesceExceto ?? []);
    for (const r of buscarPerfil(l.perfilDestino)?.relacoes ?? []) {
      if (r.foraDoJoin || exceto.has(r.perfil) || incluidos.has(r.perfil) || outroBanco(l.perfilDestino, r.perfil)) continue;
      incluidos.add(r.perfil);
      juntar(r.perfil, r.colunaDestino, a, r.colunaOrigem, r.extras);
    }
  });

  // colunas da tabela ligada repetidas junto da principal (ficam na mesma aba ao separar)
  for (const c of copiar) {
    const a = aliases.get(c.perfil);
    const k = posicoes.get(c.para ?? perfil.id);
    if (!a || k === undefined || c.colunas.length === 0) continue;
    selects[k] += `,\n       ${c.colunas.map((x) => `${a}.${x.coluna}${x.alias ? ` AS ${x.alias}` : ""}`).join(", ")}`;
  }

  return [
    `SELECT ${selects.join(",\n       ")}`,
    `  FROM ${tabelaDe(perfil, perfil.id)} t0`,
    ...joins.map((j) => `  ${j}`),
    ` WHERE t0.${coluna} ${condicaoValores(valores)}${condicoesExtras(filtros, "t0.")};`,
  ].join("\n");
}

export type ParteSeparada = { tabela: string; dados: ResultadoParse };

/**
 * Separa um resultado com marcadores `>>TABELA` em um resultado por tabela.
 * Linhas totalmente NULL/vazias (LEFT JOIN sem correspondência; o CitelSQL copia NULL
 * como texto vazio) e repetidas são removidas.
 * Retorna null quando o resultado não tem marcadores.
 */
/**
 * Só as partes com registros (ex.: item que não é KIT não abre uma aba GERMAT vazia).
 * As tabelas sem registros são citadas no aviso de separação das que abriram.
 * Se nenhuma tiver registros, mantém a primeira para mostrar o resultado.
 */
export function partesComRegistros(partes: ParteSeparada[]): ParteSeparada[] {
  const vazias = partes.filter((p) => p.dados.linhas.length === 0).map((p) => p.tabela);
  if (vazias.length === 0) return partes;
  const cheias = partes.filter((p) => p.dados.linhas.length > 0);
  if (cheias.length === 0) return partes.slice(0, 1);
  const nota = ` Sem registros (aba não aberta): ${vazias.join(", ")}.`;
  return cheias.map((p) => ({
    ...p,
    dados: {
      ...p.dados,
      avisos: p.dados.avisos.map((a) => (a.tipo === "separacao" ? { ...a, mensagem: a.mensagem + nota } : a)),
    },
  }));
}

/** "t10.NFE_ACESSO" → "NFE_ACESSO": apelido das tabelas do JOIN gerado (t0, t1…). */
const semApelido = (nome: string) => nome.replace(/^t\d+\./, "");

export function separarPorMarcadores(dados: ResultadoParse): ParteSeparada[] | null {
  const marcadores = dados.colunas
    .map((c, j) => ({ j, nome: c.original }))
    .filter((m) => m.nome.startsWith(PREFIXO_MARCADOR));
  if (marcadores.length === 0) return null;

  return marcadores.map((m, k) => {
    const fim = k + 1 < marcadores.length ? marcadores[k + 1].j : dados.colunas.length;
    const js = Array.from({ length: fim - m.j - 1 }, (_, x) => m.j + 1 + x);
    const vistas = new Set<string>();
    const linhas: Valor[][] = [];
    let repetidas = 0;
    for (const l of dados.linhas) {
      const parte = js.map((j) => l[j]);
      if (parte.every((v) => v === null || v === "")) continue;
      const assinatura = JSON.stringify(parte);
      if (vistas.has(assinatura)) {
        repetidas++;
        continue;
      }
      vistas.add(assinatura);
      linhas.push(parte);
    }
    // nomes originais da tabela (o "(2)" só existia por causa do JOIN; o CitelSQL também
    // põe o apelido da tabela no nome repetido, ex.: "t10.NFE_ACESSO" na XMLNFE)
    const usados = new Map<string, number>();
    const colunas: Coluna[] = js.map((j, x) => {
      const original = semApelido(dados.colunas[j].original);
      const n = (usados.get(original) ?? 0) + 1;
      usados.set(original, n);
      const { tipo, casas } = inferirTipo(linhas.map((l) => l[x]));
      return { nome: n === 1 ? original : `${original} (${n})`, original, tipo, casas };
    });
    const tabela = m.nome.slice(PREFIXO_MARCADOR.length).trim() || `Parte ${k + 1}`;
    return {
      tabela,
      dados: {
        colunas,
        linhas,
        avisos: [
          ...dados.avisos.filter((a) => a.tipo !== "colunas-duplicadas"),
          {
            tipo: "separacao" as const,
            mensagem:
              `Separada de um resultado combinado (JOIN com marcadores): tabela ${tabela}, ` +
              `${linhas.length} registro(s)${repetidas ? `, ${repetidas} linha(s) repetida(s) removida(s)` : ""}.`,
          },
        ],
      },
    };
  });
}

/**
 * Um SELECT só com todos os cadastros apontados pelo registro (vendedor, empresa,
 * transportadora…), com marcadores para abrir uma aba por tabela ao colar.
 * Só entram tabelas com perfil (reconhecidas ao colar). null quando não há nenhuma.
 */
export function sqlCadastros(cadastros: { tabela: string; colunaTabela: string; chave: string }[]): string | null {
  const porTabela = new Map<string, { coluna: string; chaves: string[] }>();
  for (const c of cadastros) {
    if (!buscarPerfil(c.tabela)) continue;
    const t = porTabela.get(c.tabela) ?? { coluna: c.colunaTabela, chaves: [] };
    if (t.coluna !== c.colunaTabela) continue;
    if (!t.chaves.includes(c.chave)) t.chaves.push(c.chave);
    porTabela.set(c.tabela, t);
  }
  if (porTabela.size === 0) return null;
  const tabelas = [...porTabela.entries()];
  // apelidos tN (o CitelSQL repete o apelido nos nomes iguais; a separação já os tira)
  const selects = tabelas.map(([t], k) => `'' AS \`${PREFIXO_MARCADOR}${t}\`, t${k + 1}.*`);
  const joins = tabelas.map(([t, { coluna, chaves }], k) => `  LEFT JOIN ${t} t${k + 1}\n       ON t${k + 1}.${coluna} ${condicaoValores(chaves)}`);
  return [`SELECT ${selects.join(",\n       ")}`, "  FROM (SELECT 1) t0", ...joins].join("\n") + ";";
}
