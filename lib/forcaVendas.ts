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

/** App do Força de Vendas pelo prefixo do nº do pedido (= NUMPOK): AC → Acacia, V → Faith. */
export function appForcaVendas(numero: string | null | undefined): string | null {
  const n = (numero ?? "").trim().toUpperCase();
  if (n.startsWith("AC")) return "Acacia";
  if (n.startsWith("V")) return "Faith";
  return null;
}
