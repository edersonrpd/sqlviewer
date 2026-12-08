import { sqlEstrutura } from "./estrutura";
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
  return sqlJoinPor(b.perfil, b.coluna, ["x"], undefined, [], [], b.joins) !== null;
}

/**
 * SQL da busca rápida: só a tabela, ou o JOIN com as relacionadas.
 * `extras`: valores do filtro adicional da busca (ex.: domínio no HUB); vazio = sem filtro.
 */
export function montarConsulta(b: BuscaRapida, valores: string[], comJoin: boolean, extras: string[] = []): string | null {
  if (valores.length === 0) return null;
  if (b.filtroExtra?.obrigatorio && extras.length === 0) return null;
  valores = valoresDaBusca(b, valores);
  if (b.consulta === "logMarketplaces") return sqlLogMarketplaces(valores, extras);
  const filtros = b.filtroExtra ? [{ coluna: b.filtroExtra.coluna, valores: extras }] : [];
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
  const tamanho = b.completarZeros;
  if (tamanho) return (v) => completarZeros(v, tamanho);
  return null;
}

/**
 * Log de atualização de anúncios do HUB, com o nome do marketplace. O valor pode ser o
 * anúncio (produto_id_marketplace) ou o código externo; id_empresa sempre no WHERE
 * (a tabela é grande: sem ele a consulta trava o banco).
 */
export function sqlLogMarketplaces(valores: string[], empresas: string[]): string | null {
  if (valores.length === 0 || empresas.length === 0) return null;
  const v = condicaoValores(valores);
  return [
    "SELECT l.id, l.id_empresa, l.marketplace_type, m.name AS marketplace, l.produto_codigo_externo,",
    "       l.produto_id_marketplace, l.preco, l.estoque, l.estoque_real, l.estoque_minimo, l.evento_data,",
    "       l.evento_tipo, l.evento_status, l.evento_status_adicional_traduzido, l.evento_status_adicional,",
    "       l.resolvido, l.resolvido_usuario_id, l.resolvido_data, l.promocoes_id, l.dados_cadatrais",
    "  FROM atualizacao_marketplaces_log l",
    "  LEFT JOIN marketplaces m ON m.code = l.marketplace_type",
    ` WHERE l.id_empresa ${condicaoValores(empresas)}`,
    `   AND (l.produto_id_marketplace ${v} OR l.produto_codigo_externo ${v})`,
    " ORDER BY l.evento_data DESC;",
  ].join("\n");
}
