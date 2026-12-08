import { PERFIS, type Perfil } from "@/config/perfis";
import { normalizarNumpok, removerPrefixoMarketplace } from "./marketplace";
import type { Valor } from "./tipos";

export type Deteccao =
  | { tipo: "perfil"; perfil: Perfil }
  | { tipo: "combinada"; perfis: Perfil[] }
  | { tipo: "generica" };

/**
 * Um perfil casa quando todas as colunas da assinatura existem no cabeçalho.
 * Se vários casarem, vence o de assinatura mais longa — a não ser que algum dos
 * outros tenha colunas de assinatura fora da vencedora: aí são tabelas
 * diferentes no mesmo resultado (JOIN) e a consulta é "combinada".
 */
export function detectarPerfil(colunas: string[], perfis: Perfil[] = PERFIS): Deteccao {
  const nomes = new Set(colunas);
  const casados = perfis
    .filter((p) => p.assinatura.length > 0 && p.assinatura.every((c) => nomes.has(c)))
    .sort((a, b) => b.assinatura.length - a.assinatura.length);
  if (casados.length === 0) return { tipo: "generica" };
  const [vencedor, ...outros] = casados;
  const daVencedora = new Set(vencedor.assinatura);
  const diferentes = outros.filter((p) => p.assinatura.some((c) => !daVencedora.has(c)));
  if (diferentes.length > 0) return { tipo: "combinada", perfis: [vencedor, ...diferentes] };
  return { tipo: "perfil", perfil: vencedor };
}

export function buscarPerfil(id: string | null | undefined, perfis: Perfil[] = PERFIS): Perfil | undefined {
  return id ? perfis.find((p) => p.id === id) : undefined;
}

/** Chave normalizada para ligar registros: raw com trim, comparado como string. Nunca vira número. */
export function chaveRelacao(v: Valor): string | null {
  if (v === null) return null;
  const k = v.trim();
  return k === "" ? null : k;
}

export function chavesIguais(a: Valor, b: Valor): boolean {
  const ka = chaveRelacao(a);
  return ka !== null && ka === chaveRelacao(b);
}

/** Uma ligação entre o perfil atual e outro perfil, em qualquer sentido. */
export type LigacaoPerfil = {
  perfilDestino: string;
  colunaOrigem: string;
  colunaDestino: string;
  /** demais colunas da chave composta (já no sentido desta ligação) */
  extras: { origem: string; destino: string }[];
  rotulo: string;
  /** só no "Ver também", fora do JOIN (vale no sentido em que a relação foi declarada) */
  foraDoJoin?: boolean;
  /** nenhum registro ligado é normal: texto neutro no lugar do aviso */
  vazioNormal?: string;
  /** chave com/sem o prefixo do marketplace conforme o lado (ERP × HUB) */
  chaveMarketplace?: boolean;
};

/**
 * Relações que partem de `perfilId`: as declaradas nele e as declaradas em
 * outros perfis apontando para ele (a relação vale nos dois sentidos).
 */
export function ligacoesDoPerfil(perfilId: string, perfis: Perfil[] = PERFIS): LigacaoPerfil[] {
  const atual = buscarPerfil(perfilId, perfis);
  const ligacoes: LigacaoPerfil[] = [];
  for (const r of atual?.relacoes ?? []) {
    ligacoes.push({
      perfilDestino: r.perfil,
      colunaOrigem: r.colunaOrigem,
      colunaDestino: r.colunaDestino,
      extras: r.extras ?? [],
      rotulo: r.rotulo,
      ...(r.foraDoJoin ? { foraDoJoin: true } : {}),
      ...(r.vazioNormal ? { vazioNormal: r.vazioNormal } : {}),
      ...(r.chaveMarketplace ? { chaveMarketplace: true } : {}),
    });
  }
  for (const p of perfis) {
    if (p.id === perfilId) continue;
    for (const r of p.relacoes ?? []) {
      if (r.perfil !== perfilId || r.semInverso) continue;
      ligacoes.push({
        perfilDestino: p.id,
        colunaOrigem: r.colunaDestino,
        colunaDestino: r.colunaOrigem,
        extras: (r.extras ?? []).map((e) => ({ origem: e.destino, destino: e.origem })),
        rotulo: atual?.rotulosInversos?.[p.id] ?? p.nome,
        ...(r.inversoForaDoJoin ? { foraDoJoin: true } : {}),
        ...(r.inversoVazioNormal ? { vazioNormal: r.inversoVazioNormal } : {}),
        ...(r.chaveMarketplace ? { chaveMarketplace: true } : {}),
      });
    }
  }
  return ligacoes;
}

/** Parte adicional de uma chave composta: coluna no destino e valor esperado. */
export type ChaveExtra = { j: number; valor: Valor };

/**
 * Índices das linhas de `destino` cuja coluna `jDestino` tem a mesma chave que `valor`
 * (e, numa chave composta, as mesmas chaves nas colunas `extras`).
 */
export function linhasLigadas(valor: Valor, destino: Valor[][], jDestino: number, extras: readonly ChaveExtra[] = []): number[] {
  const k = chaveRelacao(valor);
  if (k === null) return [];
  const ks = extras.map((e) => ({ j: e.j, k: chaveRelacao(e.valor) }));
  const res: number[] = [];
  for (let i = 0; i < destino.length; i++) {
    const l = destino[i];
    if (chaveRelacao(l[jDestino]) === k && ks.every((e) => chaveRelacao(l[e.j]) === e.k)) res.push(i);
  }
  return res;
}

/**
 * Chave no formato da tabela de destino. Numa ligação por número de marketplace, o ERP
 * grava com prefixo (MLB_SHML…) e o HUB sem (SHML…); as demais chaves ficam como estão.
 */
export function chaveParaDestino(chave: string | null, lig: Pick<LigacaoPerfil, "chaveMarketplace" | "perfilDestino">, perfis: Perfil[] = PERFIS): string | null {
  if (chave === null || !lig.chaveMarketplace) return chave;
  return buscarPerfil(lig.perfilDestino, perfis)?.banco === "HUB" ? removerPrefixoMarketplace(chave) : normalizarNumpok(chave);
}

/** Banco da tabela de destino quando é diferente do da origem (ex.: "HUB" a partir do ERP); senão null. */
export function outroBanco(origem: string | null | undefined, destino: string, perfis: Perfil[] = PERFIS): string | null {
  const a = buscarPerfil(origem, perfis)?.banco ?? "ERP";
  const b = buscarPerfil(destino, perfis)?.banco ?? "ERP";
  return a === b ? null : b;
}

/** Tabelas ligadas a este perfil que ficam em outro banco (uma por tabela), com o rótulo da ligação. */
export function ligacoesEmOutroBanco(perfilId: string, perfis: Perfil[] = PERFIS): { perfil: string; rotulo: string; banco: string }[] {
  const vistos = new Set<string>();
  return ligacoesDoPerfil(perfilId, perfis).flatMap((l) => {
    const banco = outroBanco(perfilId, l.perfilDestino, perfis);
    if (!banco || vistos.has(l.perfilDestino)) return [];
    vistos.add(l.perfilDestino);
    return [{ perfil: l.perfilDestino, rotulo: l.rotulo, banco }];
  });
}
