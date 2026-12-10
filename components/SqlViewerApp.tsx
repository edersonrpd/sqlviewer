"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { aplicarEdicoes } from "@/lib/edicoesXml";
import { estadoInicial, idsDaSessao, reducer, type Acao } from "@/lib/estado";
import { partesComRegistros, separarPorMarcadores } from "@/lib/join";
import { parsearConsulta } from "@/lib/parser";
import { lerSessao, nomeArquivoEscolhido, nomeArquivoSessao, serializarSessao } from "@/lib/sessao";
import { analisarProcedure, pareceProcedure } from "@/lib/procedure";
import { AbaConsulta } from "./AbaConsulta";
import { AbaProcedure } from "./AbaProcedure";
import { EntradaConsulta } from "./EntradaConsulta";
import { MapaRelacoes } from "./MapaRelacoes";
import { BotaoInstalar, useServiceWorker } from "./Pwa";
import { IconeBanco, IconeLua, IconeRelacoes, IconeMais, IconePasta, IconeSalvar, IconeSeta, IconeSol, IconeX } from "./Icones";
import { baixarArquivo, useAviso } from "./util";

export function SqlViewerApp() {
  const [estado, dispatch] = useReducer(reducer, estadoInicial);
  useServiceWorker();
  const temAbas = estado.abas.length > 0;

  // Uso descartável: pede confirmação ao fechar/recarregar com consultas abertas.
  useEffect(() => {
    if (!temAbas) return;
    const aviso = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [temAbas]);

  // colar como complemento das abas abertas (padrão) ou sempre em abas novas (ex.: para comparar duas versões)
  const [complementar, setComplementar] = useState(true);
  const visualizar = useCallback((texto: string, comoComplemento: boolean): string | null => {
    // procedure (CREATE PROCEDURE …): abre a leitura das regras em vez de uma tabela
    if (pareceProcedure(texto)) {
      dispatch({ tipo: "criarProcedure", texto, nome: analisarProcedure(texto).nome });
      return null;
    }
    const dados = parsearConsulta(texto);
    if (dados.colunas.length === 0) return "Nada para visualizar: cole o resultado da consulta com a linha de cabeçalho.";
    // resultado do JOIN sugerido (com marcadores >>TABELA): uma aba por tabela
    const partes = separarPorMarcadores(dados);
    // tabelas sem nenhum registro (ex.: item sem KIT, pedido sem FATAUT) não abrem aba vazia
    const lista = partes ? partesComRegistros(partes).map((p) => p.dados) : [dados];
    if (comoComplemento) dispatch({ tipo: "complementar", dados: lista });
    else if (partes) dispatch({ tipo: "criarVarias", dados: lista });
    else dispatch({ tipo: "criar", dados });
    return null;
  }, []);

  // estáveis, para o aviso de "Desfazer" não reiniciar a contagem a cada renderização
  const reabrir = useCallback(() => dispatch({ tipo: "reabrir" }), []);
  const descartarFechada = useCallback(() => dispatch({ tipo: "descartarFechada" }), []);

  const ativa = estado.abas.find((a) => a.id === estado.ativa) ?? null;
  const [mapaAberto, setMapaAberto] = useState(false);
  const fecharMapa = useCallback(() => setMapaAberto(false), []);

  return (
    <div className="flex h-dvh flex-col">
      <header className="vidro relative z-30 flex h-12 items-center gap-3 border-b border-zinc-900/[0.08] px-3 sm:px-5 dark:border-white/[0.08]">
        <h1 className="flex items-center gap-2 text-[15px] font-bold tracking-tight whitespace-nowrap">
          <span
            className="grid h-[26px] w-[26px] place-items-center rounded-[7px] bg-gradient-to-br from-indigo-500 to-cyan-400 text-white dark:shadow-[0_0_20px_rgb(99_102_241/0.55)]"
            aria-hidden
          >
            <IconeBanco className="h-[15px] w-[15px]" />
          </span>
          SQL Viewer
        </h1>
        <span className="h-5 w-px shrink-0 bg-zinc-900/10 dark:bg-white/10" aria-hidden />
        <BarraAbas estado={estado} dispatch={dispatch} />
        <button
          className="btn-icone h-9 w-9 shrink-0 rounded-lg border border-zinc-900/10 dark:border-white/10"
          title="Relações entre tabelas"
          aria-label="Relações entre tabelas"
          onClick={() => setMapaAberto(true)}
        >
          <IconeRelacoes className="h-4 w-4" />
        </button>
        <BotaoInstalar />
        <BotoesSessao estado={estado} dispatch={dispatch} />
        <BotaoTema />
      </header>

      <main className="min-h-0 flex-1">
        {ativa?.procedure !== undefined ? (
          <AbaProcedure key={ativa.id} aba={ativa} abas={estado.abas} dispatch={dispatch} />
        ) : ativa ? (
          <AbaConsulta key={ativa.id} aba={ativa} abas={estado.abas} dispatch={dispatch} />
        ) : (
          <EntradaConsulta
            onVisualizar={(texto) => visualizar(texto, temAbas && complementar)}
            complementar={temAbas ? { ativo: complementar, alterar: setComplementar } : undefined}
            onCancelar={temAbas ? () => dispatch({ tipo: "ativar", id: estado.abas[estado.abas.length - 1].id }) : undefined}
          />
        )}
      </main>

      {mapaAberto && <MapaRelacoes abertos={new Set(estado.abas.map((a) => a.perfilId ?? ""))} onFechar={fecharMapa} />}

      {estado.fechada && (
        <AvisoDesfazer
          key={estado.fechada.abas.map((f) => f.aba.id).join(",")}
          texto={
            estado.fechada.abas.length === 1 ? (
              <>
                Aba <strong>{estado.fechada.abas[0].aba.nome}</strong> fechada
              </>
            ) : (
              <>
                <strong>{estado.fechada.abas.length} abas</strong> fechadas
              </>
            )
          }
          onDesfazer={reabrir}
          onExpirar={descartarFechada}
        />
      )}
    </div>
  );
}

const SEGUNDOS_DESFAZER = 10;

/** "Aba X fechada · Desfazer": fechar é imediato e o engano tem volta (Ctrl+Shift+Z também desfaz). */
function AvisoDesfazer({ texto, onDesfazer, onExpirar }: { texto: React.ReactNode; onDesfazer: () => void; onExpirar: () => void }) {
  useEffect(() => {
    const t = setTimeout(onExpirar, SEGUNDOS_DESFAZER * 1000);
    const teclas = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        onDesfazer();
      }
    };
    window.addEventListener("keydown", teclas);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", teclas);
    };
  }, [onDesfazer, onExpirar]);

  return (
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-zinc-900 py-2 pr-2 pl-4 text-sm text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900"
    >
      <span>{texto}</span>
      <button
        className="rounded-md px-2 py-1 font-semibold text-blue-300 hover:bg-white/10 dark:text-blue-700 dark:hover:bg-black/10"
        onClick={onDesfazer}
        title="Ctrl+Shift+Z"
      >
        Desfazer
      </button>
      <button className="rounded p-1 opacity-60 hover:opacity-100" onClick={onExpirar} aria-label="Dispensar">
        <IconeX className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function BarraAbas({ estado, dispatch }: { estado: typeof estadoInicial; dispatch: React.Dispatch<Acao> }) {
  const [editando, setEditando] = useState<string | null>(null);
  // lista de todas as abas (as que não cabem ficam escondidas à direita, sem barra de rolagem)
  const [lista, setLista] = useState(false);
  const refLista = useRef<HTMLDivElement>(null);
  const refNav = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!lista) return;
    const fora = (e: MouseEvent) => {
      if (!refLista.current?.contains(e.target as Node)) setLista(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [lista]);
  // a aba ativa sempre visível na faixa
  useEffect(() => {
    const el = refNav.current?.querySelector<HTMLElement>("[data-ativa]");
    const nav = refNav.current;
    if (!el || !nav) return;
    const esq = el.offsetLeft - nav.offsetLeft;
    if (esq < nav.scrollLeft) nav.scrollTo({ left: esq - 8, behavior: "smooth" });
    else if (esq + el.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollTo({ left: esq + el.offsetWidth - nav.clientWidth + 8, behavior: "smooth" });
  }, [estado.ativa]);

  return (
    <div className="flex min-w-0 flex-1 items-center self-stretch">
      <nav
        ref={refNav}
        // roda do mouse rola as abas na horizontal
        onWheel={(e) => {
          if (e.deltaY && refNav.current) refNav.current.scrollLeft += e.deltaY;
        }}
        className="flex min-w-0 flex-1 items-center gap-0.5 self-stretch overflow-x-auto font-[family-name:var(--fonte-geist)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Consultas abertas"
      >
        {estado.abas.map((a) => {
          const ativa = a.id === estado.ativa;
          return (
            <div
              key={a.id}
              data-ativa={ativa || undefined}
              // clique com o botão do meio fecha, como nas abas do navegador
              onAuxClick={(e) => {
                if (e.button === 1) dispatch({ tipo: "fechar", id: a.id });
              }}
              className={`group relative flex h-7 max-w-[170px] shrink-0 animate-surgir items-center gap-1.5 rounded-[7px] border pr-1.5 pl-2.5 text-[12.5px] tracking-[0.01em] transition ${
                ativa
                  ? "border-zinc-900/[0.12] bg-white font-semibold text-zinc-800 shadow-[0_1px_2px_rgb(20_24_40/0.06)] dark:border-white/15 dark:bg-white/10 dark:text-zinc-100"
                  : "border-transparent font-medium text-zinc-500 hover:bg-zinc-900/[0.05] hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-zinc-200"
              }`}
            >
              <span className={`h-[5px] w-[5px] shrink-0 rounded-full ${ativa ? "bg-emerald-500" : "bg-zinc-400 dark:bg-zinc-600"}`} aria-hidden />
              {ativa && <span className="absolute inset-x-2.5 -bottom-[11px] h-0.5 rounded-full bg-blue-500" aria-hidden />}
              {editando === a.id ? (
                <input
                  autoFocus
                  defaultValue={a.nome}
                  className="campo h-6 w-32 py-0 text-xs"
                  aria-label="Nome da aba"
                  onBlur={(e) => {
                    dispatch({ tipo: "renomear", id: a.id, nome: e.target.value });
                    setEditando(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") setEditando(null);
                  }}
                />
              ) : (
                <button
                  className="truncate"
                  title={`${a.nome} — clique duas vezes para renomear`}
                  onClick={() => dispatch({ tipo: "ativar", id: a.id })}
                  onDoubleClick={() => setEditando(a.id)}
                >
                  {a.nome}
                </button>
              )}
              <button
                className={`btn-icone h-[18px] w-[18px] shrink-0 rounded-[5px] ${ativa ? "" : "text-zinc-400"}`}
                title="Fechar aba"
                aria-label={`Fechar ${a.nome}`}
                onClick={() => dispatch({ tipo: "fechar", id: a.id })}
              >
                <IconeX className="h-3 w-3" />
              </button>
            </div>
          );
        })}
      </nav>

      {/* fora da faixa que rola: sempre visível, mesmo com muitas abas */}
      <div className="relative shrink-0 pl-1">
        <span
          aria-hidden
          className="pointer-events-none absolute top-0 right-full bottom-0 w-10 bg-gradient-to-r from-transparent to-[#f4f5f7] dark:to-[#0b0c14]"
        />
      <button
        className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-[7px] border px-2.5 text-[12.5px] font-medium whitespace-nowrap transition ${
          estado.ativa === null
            ? "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-400/50 dark:bg-blue-500/15 dark:text-blue-200"
            : "border-transparent text-blue-600 hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-blue-500/10"
        }`}
        title="Nova consulta"
        onClick={() => dispatch({ tipo: "ativar", id: null })}
      >
        <IconeMais className="h-3.5 w-3.5" /> Nova consulta
      </button>
      </div>

      {/* fora da faixa que rola: lista de abas e "Fechar todas" (dá para desfazer) */}
      {estado.abas.length > 1 && (
        <div ref={refLista} className="relative flex shrink-0 items-center gap-1 pl-1.5">
          <button
            className="inline-flex h-[26px] items-center gap-1 rounded-[7px] border border-zinc-900/[0.12] bg-white px-2 font-mono text-[11.5px] font-semibold text-zinc-600 transition hover:border-zinc-400 dark:border-white/10 dark:bg-white/5 dark:text-zinc-300"
            title="Todas as abas abertas"
            aria-haspopup="menu"
            aria-expanded={lista}
            onClick={() => setLista(!lista)}
          >
            {estado.abas.length}
            <IconeSeta className="h-3 w-3" />
          </button>
          {lista && (
            <div role="menu" className="painel absolute top-full right-0 z-50 mt-2 max-h-[60vh] w-64 animate-surgir overflow-auto p-1 shadow-lg">
              <button
                role="menuitem"
                className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[13px] font-medium text-blue-600 hover:bg-zinc-100 dark:text-blue-300 dark:hover:bg-zinc-800"
                onClick={() => {
                  dispatch({ tipo: "ativar", id: null });
                  setLista(false);
                }}
              >
                <IconeMais className="h-3.5 w-3.5" /> Nova consulta
              </button>
              <div className="my-1 border-t border-zinc-200 dark:border-zinc-700" />
              {estado.abas.map((a) => (
                <button
                  key={a.id}
                  role="menuitem"
                  className={`flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-[13px] hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
                    a.id === estado.ativa ? "font-semibold" : "text-zinc-600 dark:text-zinc-300"
                  }`}
                  onClick={() => {
                    dispatch({ tipo: "ativar", id: a.id });
                    setLista(false);
                  }}
                >
                  <span className={`h-[5px] w-[5px] shrink-0 rounded-full ${a.id === estado.ativa ? "bg-emerald-500" : "bg-zinc-400"}`} aria-hidden />
                  <span className="truncate">{a.nome}</span>
                </button>
              ))}
            </div>
          )}
          <button
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[7px] border border-transparent px-2.5 text-[12.5px] font-medium whitespace-nowrap text-zinc-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:text-zinc-400 dark:hover:border-red-400/30 dark:hover:bg-red-500/10 dark:hover:text-red-300"
            title="Fechar todas as abas (dá para desfazer em seguida)"
            onClick={() => dispatch({ tipo: "fecharTodas" })}
          >
            <IconeX className="h-3 w-3" /> Fechar todas
          </button>
        </div>
      )}
    </div>
  );
}

/** Salvar/abrir a sessão em arquivo .json (as abas com dados e layout). Nada fica no navegador. */
function BotoesSessao({ estado, dispatch }: { estado: typeof estadoInicial; dispatch: React.Dispatch<Acao> }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [aviso, setAviso] = useAviso(4000);
  // nome do arquivo sendo escolhido (null = caixa fechada)
  const [nome, setNome] = useState<string | null>(null);
  const campoNome = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (nome !== null) campoNome.current?.select();
    // só ao abrir a caixa
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nome !== null]);

  const salvar = () => {
    const final = nomeArquivoEscolhido(nome ?? "");
    baixarArquivo(serializarSessao(estado), final, "application/json");
    setNome(null);
    setAviso(`Sessão salva: ${final}`);
  };

  const abrir = async (f: File) => {
    try {
      const s = lerSessao(await f.text());
      // as edições do XML vão para os ids que as abas vão receber
      aplicarEdicoes(s.edicoesXml, idsDaSessao(estado, s.abas.length));
      dispatch({ tipo: "abrirSessao", abas: s.abas, ativa: s.ativa });
      setAviso(`${s.abas.length} aba(s) aberta(s) de ${f.name}${s.edicoesXml.length ? `, com ${s.edicoesXml.length} XML(s) editado(s)` : ""}`);
    } catch (e) {
      setAviso(e instanceof Error ? e.message : "Não foi possível abrir a sessão.");
    }
  };

  return (
    <div className="relative flex shrink-0 items-center gap-1">
      {aviso && (
        <span role="status" className="absolute top-full right-0 mt-2 w-max max-w-80 animate-surgir rounded-lg bg-zinc-900 px-3 py-1.5 text-xs text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900">
          {aviso}
        </span>
      )}
      <button
        className="btn-icone h-9 w-9 rounded-lg border border-zinc-900/10 dark:border-white/10"
        title="Salvar sessão em arquivo (.json) — contém os dados das abas; guarde com o mesmo cuidado do resultado da consulta"
        aria-label="Salvar sessão"
        style={{ opacity: estado.abas.length === 0 ? 0.4 : undefined }}
        disabled={estado.abas.length === 0}
        aria-expanded={nome !== null}
        onClick={() => setNome((n) => (n === null ? nomeArquivoSessao().replace(/\.json$/, "") : null))}
      >
        <IconeSalvar className="h-4 w-4" />
      </button>
      {nome !== null && (
        <form
          className="absolute top-full right-0 z-30 mt-2 flex w-80 animate-surgir flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-3 shadow-xl dark:border-white/10 dark:bg-zinc-900"
          onSubmit={(e) => {
            e.preventDefault();
            salvar();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setNome(null);
          }}
        >
          <label htmlFor="nome-sessao" className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
            Nome do arquivo da sessão
          </label>
          <div className="flex items-center rounded-lg border border-zinc-300 focus-within:border-blue-400 dark:border-white/15">
            <input
              id="nome-sessao"
              ref={campoNome}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-sm outline-none"
              spellCheck={false}
              autoComplete="off"
            />
            <span className="pr-2 text-sm text-zinc-400">.json</span>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="rounded-lg px-3 py-1 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-white/10" onClick={() => setNome(null)}>
              Cancelar
            </button>
            <button type="submit" className="rounded-lg bg-blue-600 px-3 py-1 text-sm font-medium text-white hover:bg-blue-700">
              Salvar
            </button>
          </div>
        </form>
      )}
      <button
        className="btn-icone h-9 w-9 rounded-lg border border-zinc-900/10 dark:border-white/10"
        title="Abrir sessão salva (.json)"
        aria-label="Abrir sessão"
        onClick={() => arquivo.current?.click()}
      >
        <IconePasta className="h-4 w-4" />
      </button>
      <input
        ref={arquivo}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void abrir(f);
        }}
      />
    </div>
  );
}

const CHAVE_TEMA = "sqlviewer-tema";

function BotaoTema() {
  const [escuro, setEscuro] = useState(false);
  useEffect(() => setEscuro(document.documentElement.classList.contains("dark")), []);
  return (
    <button
      className="btn-icone h-9 w-9 rounded-lg border border-zinc-900/10 dark:border-white/10"
      title={escuro ? "Usar tema claro" : "Usar tema escuro"}
      aria-label={escuro ? "Usar tema claro" : "Usar tema escuro"}
      onClick={() => {
        document.documentElement.classList.toggle("dark", !escuro);
        setEscuro(!escuro);
        // só a preferência de tema fica no navegador (lida em app/layout.tsx); nenhum dado
        try {
          localStorage.setItem(CHAVE_TEMA, escuro ? "claro" : "escuro");
        } catch {
          // navegação privada ou armazenamento bloqueado: o tema vale só nesta visita
        }
      }}
    >
      {escuro ? <IconeSol /> : <IconeLua />}
    </button>
  );
}
