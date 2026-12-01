import { lerXml } from "./xml";

/**
 * Campos principais de uma NF-e (nfeProc ou NFe) lidos do XML: usados no Diagnóstico
 * do pedido (XML × pedido) e no resumo da nota na Tela da XMLNFE.
 */

export type EnderecoNFe = { xLgr: string; nro: string; xCpl: string; xBairro: string; xMun: string; UF: string; CEP: string };
export type ParteNFe = { doc: string; nome: string; ie: string; endereco: EnderecoNFe | null };
export type ItemNFe = { nItem: string; cProd: string; xProd: string; cfop: string; uCom: string; qCom: number; vUnCom: number; vProd: number; vDesc: number };

export type NFe = {
  chave: string;
  modelo: string;
  serie: string;
  numero: string;
  dhEmi: string;
  natOp: string;
  /** 1 = produção, 2 = homologação */
  ambiente: string;
  emitente: ParteNFe;
  destinatario: ParteNFe;
  /** local de entrega, quando diferente do endereço do destinatário */
  entrega: EnderecoNFe | null;
  itens: ItemNFe[];
  totais: { vProd: number; vFrete: number; vDesc: number; vOutro: number; vNF: number; vICMS: number; vST: number; vIPI: number; vTotTrib: number };
  transportadora: { doc: string; nome: string } | null;
  pagamentos: { tPag: string; vPag: number }[];
  infCpl: string;
  /** protocolo de autorização (protNFe), quando o XML é o nfeProc */
  protocolo: { cStat: string; xMotivo: string; nProt: string; dhRecbto: string; chNFe: string } | null;
};

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const lista = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : v === undefined ? [] : [obj(v)]);
const txt = (o: Obj, k: string): string => {
  const v = o[k];
  return typeof v === "string" ? v : v && typeof v === "object" && typeof (v as Obj)["#text"] === "string" ? ((v as Obj)["#text"] as string) : "";
};
const num = (o: Obj, k: string): number => {
  const n = Number(txt(o, k));
  return Number.isFinite(n) ? n : 0;
};

function endereco(o: Obj): EnderecoNFe | null {
  if (Object.keys(o).length === 0) return null;
  return { xLgr: txt(o, "xLgr"), nro: txt(o, "nro"), xCpl: txt(o, "xCpl"), xBairro: txt(o, "xBairro"), xMun: txt(o, "xMun"), UF: txt(o, "UF"), CEP: txt(o, "CEP") };
}

function parte(o: Obj, chaveEndereco: string): ParteNFe {
  return { doc: txt(o, "CNPJ") || txt(o, "CPF") || txt(o, "idEstrangeiro"), nome: txt(o, "xNome"), ie: txt(o, "IE"), endereco: endereco(obj(o[chaveEndereco])) };
}

/** NF-e lida do texto do XML; null quando não é XML de NF-e. */
export function lerNFe(xml: string | null | undefined): NFe | null {
  const raiz = obj(lerXml(xml));
  const proc = obj(raiz.nfeProc);
  const nfe = obj(proc.NFe ?? raiz.NFe);
  const inf = obj(nfe.infNFe);
  if (Object.keys(inf).length === 0) return null;
  const ide = obj(inf.ide);
  const tot = obj(obj(inf.total).ICMSTot);
  const prot = obj(obj(proc.protNFe).infProt);
  const transporta = obj(obj(inf.transp).transporta);
  const entrega = obj(inf.entrega);
  return {
    chave: txt(inf, "@Id").replace(/^NFe/, ""),
    modelo: txt(ide, "mod"),
    serie: txt(ide, "serie"),
    numero: txt(ide, "nNF"),
    dhEmi: txt(ide, "dhEmi"),
    natOp: txt(ide, "natOp"),
    ambiente: txt(ide, "tpAmb"),
    emitente: parte(obj(inf.emit), "enderEmit"),
    destinatario: parte(obj(inf.dest), "enderDest"),
    entrega: endereco(entrega),
    itens: lista(inf.det).map((d) => {
      const p = obj(d.prod);
      return {
        nItem: txt(d, "@nItem"),
        cProd: txt(p, "cProd"),
        xProd: txt(p, "xProd"),
        cfop: txt(p, "CFOP"),
        uCom: txt(p, "uCom"),
        qCom: num(p, "qCom"),
        vUnCom: num(p, "vUnCom"),
        vProd: num(p, "vProd"),
        vDesc: num(p, "vDesc"),
      };
    }),
    totais: {
      vProd: num(tot, "vProd"),
      vFrete: num(tot, "vFrete"),
      vDesc: num(tot, "vDesc"),
      vOutro: num(tot, "vOutro"),
      vNF: num(tot, "vNF"),
      vICMS: num(tot, "vICMS"),
      vST: num(tot, "vST"),
      vIPI: num(tot, "vIPI"),
      vTotTrib: num(tot, "vTotTrib"),
    },
    transportadora: Object.keys(transporta).length ? { doc: txt(transporta, "CNPJ") || txt(transporta, "CPF"), nome: txt(transporta, "xNome") } : null,
    pagamentos: lista(obj(inf.pag).detPag).map((p) => ({ tPag: txt(p, "tPag"), vPag: num(p, "vPag") })),
    infCpl: txt(obj(inf.infAdic), "infCpl"),
    protocolo: Object.keys(prot).length
      ? { cStat: txt(prot, "cStat"), xMotivo: txt(prot, "xMotivo"), nProt: txt(prot, "nProt"), dhRecbto: txt(prot, "dhRecbto"), chNFe: txt(prot, "chNFe") }
      : null,
  };
}

/** Só os dígitos (CPF/CNPJ, CEP). */
export const digitos = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");

/** Código sem zeros à esquerda ("00022160" e "22160" são o mesmo item). */
export const codigoNormalizado = (v: string | null | undefined) => (v ?? "").trim().replace(/^0+(?=.)/, "").toUpperCase();
