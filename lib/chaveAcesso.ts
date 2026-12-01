/**
 * Chave de acesso da NF-e/NFC-e (44 dígitos): cUF(2) AAMM(4) CNPJ/CPF(14) modelo(2)
 * série(3) número(9) tpEmis(1) código(8) DV(1). O DV é o módulo 11 dos 43 primeiros.
 */

const UFS: Record<string, string> = {
  "11": "RO", "12": "AC", "13": "AM", "14": "RR", "15": "PA", "16": "AP", "17": "TO",
  "21": "MA", "22": "PI", "23": "CE", "24": "RN", "25": "PB", "26": "PE", "27": "AL", "28": "SE", "29": "BA",
  "31": "MG", "32": "ES", "33": "RJ", "35": "SP", "41": "PR", "42": "SC", "43": "RS",
  "50": "MS", "51": "MT", "52": "GO", "53": "DF",
};

const MODELOS: Record<string, string> = { "55": "NF-e", "65": "NFC-e", "57": "CT-e", "58": "MDF-e", "59": "CF-e SAT" };

export type ChaveDecodificada = {
  uf: string;
  /** "12/2026" */
  mesAno: string;
  /** CNPJ (ou CPF) do emitente, formatado */
  emitente: string;
  modelo: string;
  serie: string;
  numero: string;
  tpEmis: string;
  dv: string;
  dvCalculado: string;
  dvOk: boolean;
};

/** Dígito verificador (módulo 11, pesos 2 a 9 da direita para a esquerda). */
export function dvChave(chave43: string): string {
  let soma = 0;
  let peso = 2;
  for (let i = chave43.length - 1; i >= 0; i--) {
    soma += Number(chave43[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return String(resto < 2 ? 0 : 11 - resto);
}

export function formatarCnpjCpf(v: string): string {
  const d = v.replace(/\D/g, "");
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  return v;
}

/** Partes da chave; null quando não tem 44 dígitos. */
export function decodificarChave(valor: string | null | undefined): ChaveDecodificada | null {
  const chave = (valor ?? "").replace(/\D/g, "");
  if (chave.length !== 44) return null;
  // CNPJ do emitente (14 dígitos; CPF de produtor rural vem completado com zeros)
  const emit = chave.slice(6, 20);
  const dvCalculado = dvChave(chave.slice(0, 43));
  const mod = chave.slice(20, 22);
  return {
    uf: UFS[chave.slice(0, 2)] ?? `UF ${chave.slice(0, 2)}`,
    mesAno: `${chave.slice(4, 6)}/20${chave.slice(2, 4)}`,
    emitente: formatarCnpjCpf(emit),
    modelo: MODELOS[mod] ? `${MODELOS[mod]} (${mod})` : mod,
    serie: String(Number(chave.slice(22, 25))),
    numero: String(Number(chave.slice(25, 34))),
    tpEmis: chave[34],
    dv: chave[43],
    dvCalculado,
    dvOk: chave[43] === dvCalculado,
  };
}

/** "SP · 12/2026 · CNPJ 05.914.556/0001-07 · NF-e (55) · série 1 · nº 19532 · DV ok" */
export function descreverChave(valor: string | null | undefined): string | null {
  const c = decodificarChave(valor);
  if (!c) return null;
  return [
    c.uf,
    c.mesAno,
    `emitente ${c.emitente}`,
    c.modelo,
    `série ${c.serie}`,
    `nº ${c.numero}`,
    c.dvOk ? "dígito verificador ok" : `dígito verificador inválido (esperado ${c.dvCalculado})`,
  ].join(" · ");
}
