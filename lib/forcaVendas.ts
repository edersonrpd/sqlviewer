import { condicaoValores } from "./join";

/**
 * Força de Vendas (FSPEDIDOCAB): o app grava a hora como texto sem separadores
 * (HORAINICIAL/HORAFINAL = "121800"); a importação grava "12:33:30".
 */

/** "121800" → "12:18:00", "1218" → "12:18"; o resto fica como está. */
export function horaCompacta(v: string | null | undefined): string | null {
  const h = v?.trim();
  if (!h) return null;
  let m = /^(\d{1,2})(\d{2})(\d{2})$/.exec(h);
  if (m) return `${m[1].padStart(2, "0")}:${m[2]}:${m[3]}`;
  m = /^(\d{1,2})(\d{2})$/.exec(h);
  if (m) return `${m[1].padStart(2, "0")}:${m[2]}`;
  return h;
}

/** Duração legível: "45 s", "9 min 30 s", "1 h 05 min". */
export function duracao(segundos: number): string {
  const neg = segundos < 0 ? "-" : "";
  const t = Math.round(Math.abs(segundos));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  if (h > 0) return `${neg}${h} h ${String(m).padStart(2, "0")} min`;
  if (m > 0) return `${neg}${m} min${s ? ` ${String(s).padStart(2, "0")} s` : ""}`;
  return `${neg}${s} s`;
}

/** "03/12/2026" → "2026-12-03"; outras datas ficam como estão. */
export function dataIso(v: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v.trim());
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : v.trim();
}

/**
 * Tempo de cada pedido do Força de Vendas nas datas: do fim do pedido no app (DATAPEDIDO +
 * HORAFINAL) até chegar no banco (DATAINCLUSAO) e até ser importado (DATAIMPORTACAO +
 * HORAIMPORTACAO). Os mais demorados primeiro; os ainda não importados por último.
 */
export function sqlTemposFv(datas: string[], vendedores: string[] = []): string | null {
  if (datas.length === 0) return null;
  const vend = vendedores.filter((v) => v.trim());
  const filtro = `DATAPEDIDO ${condicaoValores(datas.map(dataIso))}${vend.length ? `\n       AND CODIGOVENDEDOR ${condicaoValores(vend)}` : ""}`;
  return [
    "SELECT NUMEROPEDIDO, CODIGOVENDEDOR, IMPORTADO, FIM_PEDIDO, DATAINCLUSAO, IMPORTACAO,",
    "       SEC_TO_TIME(TIMESTAMPDIFF(SECOND, FIM_PEDIDO, DATAINCLUSAO)) AS ATE_INCLUSAO,",
    "       SEC_TO_TIME(TIMESTAMPDIFF(SECOND, DATAINCLUSAO, IMPORTACAO)) AS ATE_IMPORTACAO,",
    "       SEC_TO_TIME(TIMESTAMPDIFF(SECOND, FIM_PEDIDO, IMPORTACAO)) AS DEMORA_TOTAL,",
    "       ROUND(TIMESTAMPDIFF(SECOND, FIM_PEDIDO, IMPORTACAO) / 60, 1) AS DEMORA_MIN",
    "  FROM (SELECT NUMEROPEDIDO, CODIGOVENDEDOR, IMPORTADO,",
    "               STR_TO_DATE(CONCAT(DATAPEDIDO, ' ', LPAD(HORAFINAL, 6, '0')), '%Y-%m-%d %H%i%s') AS FIM_PEDIDO,",
    "               DATAINCLUSAO,",
    "               TIMESTAMP(DATAIMPORTACAO, HORAIMPORTACAO) AS IMPORTACAO",
    "          FROM FSPEDIDOCAB",
    `         WHERE ${filtro}) T`,
    " ORDER BY IMPORTACAO IS NULL, TIMESTAMPDIFF(SECOND, FIM_PEDIDO, IMPORTACAO) DESC;",
  ].join("\n");
}
