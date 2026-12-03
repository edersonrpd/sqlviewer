import { sqlEstrutura } from "./estrutura";
import { dataIso, sqlTemposFv } from "./forcaVendas";
import { BUSCAS_RAPIDAS, type BuscaRapida } from "@/config/perfis";
import { condicaoValores, condicoesExtras, sqlJoinPor } from "./join";
import { normalizarNumpok, removerPrefixoMarketplace } from "./marketplace";
import { buscarPerfil } from "./perfis";

/**
 * Separa os valores digitados/colados (vírgula, ponto e vírgula, espaço ou quebra de linha), sem aspas e sem repetição.
 * `soVirgula`: espaço faz parte do valor (ex.: nome de marca com espaço).
 */
export function separarValores(texto: string, soVirgula = false, juntarBlocos = false): string[] {
  const vistos = new Set<string>();
  // "3526 1205 9145 …" (chave de acesso como no DANFE) vira um número só; quebra de linha continua separando
  if (juntarBlocos) texto = texto.replace(/(\d)[ \t]+(?=\d)/g, "$1");
  for (const bruto of texto.split(soVirgula ? /\s*[,;\n\r]+\s*/ : /[\s,;]+/)) {
    const v = bruto.replace(/^['"]+|['"]+$/g, "").trim();
    if (v) vistos.add(v);
  }
  return [...vistos];
}

export function buscaRapida(id: string): BuscaRapida | undefined {
  return BUSCAS_RAPIDAS.find((b) => b.id === id);
}

/** A busca tem JOIN disponível (o perfil tem relações)? */
export function temJoin(b: BuscaRapida): boolean {
  if (b.consulta === "tempos") return false;
  return sqlJoinPor(b.perfil, b.coluna, ["x"], undefined, [], [], b.joins) !== null;
}

/**
 * SQL da busca rápida: só a tabela, ou o JOIN com as relacionadas.
 * `extras`: valores do filtro adicional da busca (ex.: domínio no HUB); vazio = sem filtro.
 */
export function montarConsulta(b: BuscaRapida, valores: string[], comJoin: boolean, extras: string[] = []): string | null {
  if (valores.length === 0) return null;
  valores = valoresDaBusca(b, valores);
  const filtros = b.filtroExtra ? [{ coluna: b.filtroExtra.coluna, valores: extras }] : [];
  // tempo dos pedidos do Força de Vendas: consulta própria, sem JOIN
  if (b.consulta === "tempos") return sqlTemposFv(valores, extras);
  if (comJoin && b.consulta === "estrutura") {
    // empresa: uma só (a primeira digitada), como na tela de Estruturas do AUTCOM
    const sql = sqlEstrutura(valores, extras.map((e) => e.trim()).find(Boolean) ?? null);
    if (sql) return sql;
  }
  if (comJoin) {
    const sql = sqlJoinPor(b.perfil, b.coluna, valores, undefined, filtros, b.copiarColunas, b.joins);
    if (sql) return sql;
  }
  const tabela = buscarPerfil(b.perfil)?.tabela ?? b.perfil;
  return `SELECT * FROM ${tabela} WHERE ${b.coluna} ${condicaoValores(valores)}${condicoesExtras(filtros)};`;
}

/** Valores como vão para o SQL (ex.: NUMPOK com o prefixo do marketplace, order_id do HUB sem ele). */
export function valoresDaBusca(b: BuscaRapida, valores: string[]): string[] {
  const converter = conversaoDaBusca(b);
  return converter ? [...new Set(valores.map(converter))] : valores;
}

/** Número só com dígitos completado com zeros à esquerda até `tamanho`; o resto fica como está. */
export function completarZeros(valor: string, tamanho: number): string {
  const v = valor.trim();
  return /^\d+$/.test(v) && v.length < tamanho ? v.padStart(tamanho, "0") : v;
}

/** Conversão aplicada a cada valor digitado, quando a busca tem uma. */
export function conversaoDaBusca(b: BuscaRapida): ((v: string) => string) | null {
  if (b.prefixarMarketplace) return normalizarNumpok;
  if (b.removerPrefixoMarketplace) return removerPrefixoMarketplace;
  if (b.consulta === "tempos") return dataIso;
  const tamanho = b.completarZeros;
  if (tamanho) return (v) => completarZeros(v, tamanho);
  return null;
}
