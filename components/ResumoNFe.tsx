"use client";

import { useState } from "react";
import { formatarCnpjCpf } from "@/lib/chaveAcesso";
import { formatarNumero } from "@/lib/formatacao";
import type { EnderecoNFe, NFe, ParteNFe } from "@/lib/nfe";
import { IconeSeta } from "./Icones";

const moeda = (n: number) => `R$ ${formatarNumero(n, 2)}`;
const qtd = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 4 });

/** Meio de pagamento (tPag) da NF-e. */
const PAGAMENTOS: Record<string, string> = {
  "01": "Dinheiro",
  "02": "Cheque",
  "03": "Cartão de crédito",
  "04": "Cartão de débito",
  "05": "Crédito loja",
  "10": "Vale alimentação",
  "11": "Vale refeição",
  "12": "Vale presente",
  "13": "Vale combustível",
  "15": "Boleto",
  "16": "Depósito",
  "17": "PIX",
  "18": "Transferência",
  "19": "Fidelidade/cashback",
  "90": "Sem pagamento",
  "99": "Outros",
};

/** "2026-12-01T13:10:48-03:00" → "01/12/2026 13:10:48" */
function dataHora(v: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2})/.exec(v);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}` : v;
}

function linhaEndereco(e: EnderecoNFe | null): string {
  if (!e) return "";
  const rua = [e.xLgr, e.nro].filter(Boolean).join(", ");
  const cep = e.CEP ? `CEP ${e.CEP.replace(/^(\d{5})(\d{3})$/, "$1-$2")}` : "";
  return [rua, e.xCpl, e.xBairro, [e.xMun, e.UF].filter(Boolean).join("/"), cep].filter(Boolean).join(" · ");
}

function Parte({ titulo, p }: { titulo: string; p: ParteNFe }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">{titulo}</p>
      <p className="mt-0.5 text-sm font-semibold break-words">{p.nome || "—"}</p>
      <p className="font-mono text-xs text-zinc-600 dark:text-zinc-400">
        {p.doc ? formatarCnpjCpf(p.doc) : "sem documento"}
        {p.ie ? ` · IE ${p.ie}` : ""}
      </p>
      {p.endereco && <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">{linhaEndereco(p.endereco)}</p>}
    </div>
  );
}

/** Resumo da NF-e lido do XML, no estilo do DANFE: situação, partes, itens, totais e pagamento. */
export function ResumoNFe({ nfe }: { nfe: NFe }) {
  const [verItens, setVerItens] = useState(nfe.itens.length <= 10);
  const prot = nfe.protocolo;
  const autorizada = prot?.cStat === "100";
  const t = nfe.totais;
  const totais: [string, number][] = (
    [
      ["Produtos", t.vProd],
      ["Frete", t.vFrete],
      ["Desconto", -t.vDesc],
      ["Outras despesas", t.vOutro],
      ["IPI", t.vIPI],
      ["ICMS ST", t.vST],
    ] as [string, number][]
  ).filter(([, v]) => v !== 0);

  return (
    <section className="painel overflow-hidden" aria-label="Resumo da NF-e">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
        <h3 className="text-sm font-semibold">
          {nfe.modelo === "65" ? "NFC-e" : "NF-e"} {nfe.numero} · série {nfe.serie}
        </h3>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            autorizada
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
              : prot
                ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                : "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300"
          }`}
          title={prot ? `cStat ${prot.cStat}` : undefined}
        >
          {prot ? (autorizada ? "Autorizada" : `${prot.cStat} · ${prot.xMotivo}`) : "Sem protocolo de autorização"}
        </span>
        {nfe.ambiente === "2" && (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-300">Homologação (sem valor fiscal)</span>
        )}
        <span className="text-xs text-zinc-500">
          Emissão {dataHora(nfe.dhEmi)} · {nfe.natOp}
        </span>
        {prot && (
          <span className="ml-auto font-mono text-xs text-zinc-500">
            Protocolo {prot.nProt} · {dataHora(prot.dhRecbto)}
          </span>
        )}
      </div>

      <div className="grid gap-4 px-4 py-3 md:grid-cols-2">
        <Parte titulo="Emitente" p={nfe.emitente} />
        <Parte titulo="Destinatário" p={nfe.destinatario} />
        {nfe.entrega && (
          <div className="min-w-0 md:col-span-2">
            <p className="text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">Local de entrega</p>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">{linhaEndereco(nfe.entrega)}</p>
          </div>
        )}
      </div>

      <div className="border-t border-zinc-100 px-4 py-3 dark:border-zinc-800">
        <button
          className="flex items-center gap-1 text-xs font-semibold tracking-wide text-zinc-600 uppercase hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
          onClick={() => setVerItens(!verItens)}
          aria-expanded={verItens}
        >
          <IconeSeta className={`h-3.5 w-3.5 transition ${verItens ? "" : "-rotate-90"}`} /> Itens ({nfe.itens.length})
        </button>
        {verItens && (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[11px] text-zinc-500">
                  <th className="py-1 pr-2 font-medium">#</th>
                  <th className="py-1 pr-2 font-medium">Código</th>
                  <th className="py-1 pr-2 font-medium">Descrição</th>
                  <th className="py-1 pr-2 font-medium">CFOP</th>
                  <th className="py-1 pr-2 text-right font-medium">Qtd</th>
                  <th className="py-1 pr-2 text-right font-medium">Unitário</th>
                  <th className="py-1 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {nfe.itens.map((i) => (
                  <tr key={i.nItem} className="border-t border-zinc-100 dark:border-zinc-800">
                    <td className="py-1 pr-2 text-zinc-500 tabular-nums">{i.nItem}</td>
                    <td className="py-1 pr-2 font-mono text-xs">{i.cProd}</td>
                    <td className="py-1 pr-2">{i.xProd}</td>
                    <td className="py-1 pr-2 font-mono text-xs">{i.cfop}</td>
                    <td className="py-1 pr-2 text-right tabular-nums">
                      {qtd(i.qCom)} {i.uCom}
                    </td>
                    <td className="py-1 pr-2 text-right tabular-nums">{moeda(i.vUnCom)}</td>
                    <td className="py-1 text-right tabular-nums">{moeda(i.vProd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid gap-4 border-t border-zinc-100 px-4 py-3 md:grid-cols-[minmax(0,1fr)_16rem] dark:border-zinc-800">
        <div className="min-w-0 space-y-2 text-xs text-zinc-600 dark:text-zinc-400">
          {nfe.pagamentos.length > 0 && (
            <p>
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">Pagamento: </span>
              {nfe.pagamentos.map((p) => `${PAGAMENTOS[p.tPag] ?? `tPag ${p.tPag}`} ${moeda(p.vPag)}`).join(" · ")}
            </p>
          )}
          {nfe.transportadora && (
            <p>
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">Transportadora: </span>
              {nfe.transportadora.nome}
              {nfe.transportadora.doc ? ` (${formatarCnpjCpf(nfe.transportadora.doc)})` : ""}
            </p>
          )}
          {nfe.infCpl && (
            <p className="break-words">
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">Informações complementares: </span>
              {nfe.infCpl}
            </p>
          )}
        </div>
        <dl className="m-0 space-y-1 text-[13px]">
          {totais.map(([rotulo, v]) => (
            <div key={rotulo} className="flex justify-between gap-3">
              <dt className="text-zinc-500">{rotulo}</dt>
              <dd className="m-0 tabular-nums">{moeda(v)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3 border-t border-zinc-200 pt-1 font-semibold dark:border-zinc-700">
            <dt>Total da nota</dt>
            <dd className="m-0 tabular-nums">{moeda(t.vNF)}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
