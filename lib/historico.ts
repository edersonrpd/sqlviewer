import type { CorStatus, Perfil } from "@/config/perfis";
import { montarCampo, type CampoMontado } from "./tela";
import type { ResultadoParse } from "./tipos";

/** O que mudou numa coluna de uma operação do log para a seguinte. */
export type MudancaLog = { nome: string; rotulo: string; antes: string | null; depois: string | null };

export type OperacaoLog = {
  /** índice da linha em dados.linhas */
  linha: number;
  evento: string;
  /** data e hora do log, já formatadas */
  quando: string;
  cor: CorStatus;
  detalhes: CampoMontado[];
  /** é a linha aberta na Tela (ou uma cópia idêntica dela, que o JOIN repete) */
  atual: boolean;
  /** vazio na primeira operação (não há o que comparar) */
  mudancas: MudancaLog[];
};

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

/**
 * Linha do tempo da tabela de log: todas as linhas do mesmo grupo do registro (ex.: mesma
 * parcela da MOVCAR), em ordem de data/hora, cada uma com o que mudou em relação à anterior.
 */
export function montarHistorico(dados: ResultadoParse, registro: number, perfil?: Perfil): OperacaoLog[] {
  const cfg = perfil?.historico;
  if (!cfg) return [];
  const porNome = new Map(dados.colunas.map((c, j) => [c.nome, j]));
  const jData = porNome.get(cfg.data);
  const jEvento = porNome.get(cfg.evento);
  if (jData === undefined || jEvento === undefined) return [];
  const jHora = cfg.hora ? porNome.get(cfg.hora) : undefined;
  const grupo = cfg.grupo.map((c) => porNome.get(c)).filter((j): j is number => j !== undefined);
  const chave = (l: number) => grupo.map((j) => (dados.linhas[l][j] ?? "").trim()).join("\u0001");
  const alvo = chave(registro);
  const linhaAtual = dados.linhas[registro].join("\u0001");

  const quando = (l: number) => `${dados.linhas[l][jData] ?? ""} ${jHora !== undefined ? dados.linhas[l][jHora] ?? "" : ""}`.trim();
  // o JOIN repete a linha do log por linha das outras tabelas: uma vez cada (pela linha inteira)
  const vistas = new Set<string>();
  const linhas = dados.linhas
    .map((_, l) => l)
    .filter((l) => chave(l) === alvo)
    .filter((l) => {
      const k = dados.linhas[l].join("\u0001");
      if (vistas.has(k)) return false;
      vistas.add(k);
      return true;
    })
    .sort((a, b) => quando(a).localeCompare(quando(b)) || a - b);

  // rótulos da Tela para as colunas citadas nela
  const rotulos = new Map<string, string>();
  for (const s of perfil?.tela?.secoes ?? []) for (const c of s.campos) rotulos.set(c.coluna, c.rotulo);
  for (const c of perfil?.tela?.destaques ?? []) rotulos.set(c.coluna, c.rotulo);
  for (const c of perfil?.tela?.subtitulo ?? []) rotulos.set(c.coluna, c.rotulo);
  const formatos = new Map<string, Parameters<typeof montarCampo>[3]>();
  for (const s of perfil?.tela?.secoes ?? []) for (const c of s.campos) formatos.set(c.coluna, c);
  for (const c of perfil?.tela?.destaques ?? []) formatos.set(c.coluna, c);
  const ignorar = new Set([...(cfg.ignorar ?? []), ...cfg.grupo]);
  const texto = (l: number, j: number) => {
    const nome = dados.colunas[j].nome;
    const def = formatos.get(nome);
    return montarCampo(dados, dados.linhas[l], j, def ? { ...def, hora: undefined } : undefined).texto;
  };

  return linhas.map((l, k) => {
    const linha = dados.linhas[l];
    const evento = (linha[jEvento] ?? "").trim() || "(sem descrição)";
    const t = semAcento(evento);
    const cor = cfg.cores?.find((c) => t.includes(semAcento(c.contem)))?.cor ?? "cinza";
    const dataFmt = montarCampo(dados, linha, jData).texto ?? "";
    const horaFmt = jHora !== undefined ? (linha[jHora] ?? "") : "";
    const detalhes = (cfg.detalhes ?? [])
      .map((d) => {
        const j = porNome.get(d.coluna);
        return j === undefined ? null : montarCampo(dados, linha, j, d);
      })
      .filter((c): c is CampoMontado => c !== null && !c.vazio);
    const mudancas: MudancaLog[] = [];
    if (k > 0) {
      const ant = dados.linhas[linhas[k - 1]];
      dados.colunas.forEach((c, j) => {
        if (ignorar.has(c.nome)) return;
        const a = ant[j];
        const d = linha[j];
        if ((a ?? "\u0000").trim() === (d ?? "\u0000").trim()) return;
        mudancas.push({ nome: c.nome, rotulo: rotulos.get(c.nome) ?? c.nome, antes: texto(linhas[k - 1], j), depois: texto(l, j) });
      });
    }
    return { linha: l, atual: linha.join("\u0001") === linhaAtual, evento, quando: `${dataFmt} ${horaFmt}`.trim(), cor, detalhes, mudancas };
  });
}
