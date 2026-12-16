"use client";

import { useState } from "react";
import type { CorStatus } from "@/config/perfis";
import type { OperacaoLog } from "@/lib/historico";
import { CORES_STATUS } from "./coresStatus";

const PONTO: Record<CorStatus, string> = {
  verde: "bg-emerald-500",
  amarelo: "bg-amber-500",
  vermelho: "bg-red-500",
  azul: "bg-blue-500",
  cinza: "bg-zinc-400",
};

/** Linha do tempo de uma tabela de log (ex.: LOGMCA): cada operação e o que mudou nela. */
export function HistoricoLog({ operacoes, onAbrir }: { operacoes: OperacaoLog[]; onAbrir: (linha: number) => void }) {
  const [tudo, setTudo] = useState(false);
  if (operacoes.length === 0) return null;
  return (
    <section id="tela-historico" data-secao className="painel scroll-mt-4 p-4 sm:p-5" aria-label="Linha do tempo do log">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">Linha do tempo</h3>
        <span className="text-xs text-zinc-500">
          {operacoes.length} operação(ões) desta parcela no resultado, com o que mudou em cada uma
        </span>
        <label className="ml-auto flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          <input type="checkbox" checked={tudo} onChange={(e) => setTudo(e.target.checked)} /> todas as mudanças
        </label>
      </div>
      <ol className="relative space-y-3">
        <span aria-hidden className="absolute top-2 bottom-2 left-[0.3rem] w-0.5 bg-zinc-200 dark:bg-zinc-800" />
        {operacoes.map((o) => {
          const lista = tudo ? o.mudancas : o.mudancas.slice(0, 8);
          return (
            <li key={o.linha} className="relative flex gap-3">
              <span className={`relative mt-1.5 h-3 w-3 shrink-0 rounded-full ring-4 ring-white dark:ring-zinc-900 ${PONTO[o.cor]}`} />
              <div
                className={`min-w-0 flex-1 rounded-lg border px-3 py-2 ${
                  o.atual ? "border-blue-400 bg-blue-50/50 dark:border-blue-700 dark:bg-blue-950/20" : "border-zinc-200 dark:border-zinc-800"
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[13px] font-semibold tabular-nums">{o.quando || "sem data"}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${CORES_STATUS[o.cor]}`}>{o.evento}</span>
                  {o.detalhes.map((d) => (
                    <span key={d.nome} className="text-xs text-zinc-500" title={d.nome}>
                      {d.rotulo}: <span className="text-zinc-800 dark:text-zinc-200">{d.texto}</span>
                    </span>
                  ))}
                  {o.atual ? (
                    <span className="ml-auto text-xs text-blue-700 dark:text-blue-400">aberta</span>
                  ) : (
                    <button className="btn ml-auto px-2 py-0.5 text-xs" onClick={() => onAbrir(o.linha)}>
                      Abrir
                    </button>
                  )}
                </div>
                {o.mudancas.length > 0 && (
                  <ul className="mt-1.5 grid gap-x-4 gap-y-0.5 text-xs sm:grid-cols-2">
                    {lista.map((m) => (
                      <li key={m.nome} className="min-w-0 truncate" title={`${m.nome}: ${m.antes ?? "NULL"} → ${m.depois ?? "NULL"}`}>
                        <span className="text-zinc-500">{m.rotulo}</span>{" "}
                        <span className="text-red-700 line-through decoration-red-300 dark:text-red-400">{m.antes ?? "NULL"}</span>
                        {" → "}
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">{m.depois ?? "NULL"}</span>
                      </li>
                    ))}
                    {!tudo && o.mudancas.length > lista.length && (
                      <li className="text-zinc-500">+{o.mudancas.length - lista.length} mudança(s)</li>
                    )}
                  </ul>
                )}
                {o.mudancas.length === 0 && o !== operacoes[0] && <p className="mt-1 text-xs text-zinc-500">nenhum campo mudou</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
