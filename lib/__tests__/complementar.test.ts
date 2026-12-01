import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mesclarDados } from "../complementar";
import { estadoInicial, reducer } from "../estado";
import { partesComRegistros, separarPorMarcadores } from "../join";
import { parsearConsulta } from "../parser";

const fixture = (nome: string) => readFileSync(join(__dirname, "../../fixtures", nome), "utf-8");
const csv = (linhas: string[][]) => linhas.map((l) => l.map((v) => `"${v}"`).join("\t")).join("\n");

describe("mesclarDados", () => {
  it("acrescenta só as linhas novas e as colunas que faltavam, mantendo os índices", () => {
    const a = parsearConsulta(csv([["A", "B"], ["1", "x"], ["2", "y"]]));
    const b = parsearConsulta(csv([["B", "A", "C"], ["y", "2", "z"], ["w", "3", "k"]]));
    const m = mesclarDados(a, b);
    expect(m.dados.colunas.map((c) => c.nome)).toEqual(["A", "B", "C"]);
    // ["2","y"] já existia, mas sem C: com C preenchido vira uma linha diferente
    expect(m.dados.linhas).toEqual([
      ["1", "x", null],
      ["2", "y", null],
      ["2", "y", "z"],
      ["3", "w", "k"],
    ]);
    expect(m).toMatchObject({ novasLinhas: 2, novasColunas: 1 });
    expect(m.dados.avisos.at(-1)!.mensagem).toBe("Complementada com um resultado colado: 2 linha(s) nova(s), 1 coluna(s) nova(s).");
  });

  it("o mesmo resultado colado de novo não duplica linhas", () => {
    const a = parsearConsulta(csv([["A", "B"], ["1", "x"]]));
    expect(mesclarDados(a, a)).toMatchObject({ novasLinhas: 0, novasColunas: 0 });
    expect(mesclarDados(a, a).dados.linhas).toHaveLength(1);
  });

  it("refaz o tipo da coluna com as linhas novas", () => {
    const a = parsearConsulta(csv([["A"], ["1"]]));
    expect(a.colunas[0].tipo).toBe("inteiro");
    expect(mesclarDados(a, parsearConsulta(csv([["A"], ["x1"]]))).dados.colunas[0].tipo).toBe("texto");
  });
});

describe("colar como complemento", () => {
  it("o JOIN da LOGNFE complementa a aba aberta e só abre as tabelas novas", () => {
    const log = parsearConsulta(fixture("exemplo-lognfe-19532.txt"));
    let s = reducer(estadoInicial, { tipo: "criar", dados: log });
    const idLog = s.abas[0].id;
    // resultado do JOIN: LOGNFE + XMLNFE (mesma nota) colado depois
    const xml = parsearConsulta(fixture("exemplo-xmlnfe.txt"));
    const linhaJoin = ["", ...log.linhas[0].map((v) => v ?? "\\N"), "", ...xml.linhas[0].map((v) => v!)];
    const cab = [">>LOGNFE", ...log.colunas.map((c) => c.nome), ">>XMLNFE", "t1.NFE_ACESSO", "NFE_ARQXML"];
    const texto = [cab, linhaJoin].map((l) => l.map((v) => (v === "\\N" ? v : `"${v.replace(/"/g, '""')}"`)).join("\t")).join("\n");
    const partes = partesComRegistros(separarPorMarcadores(parsearConsulta(texto))!).map((p) => p.dados);
    s = reducer(s, { tipo: "complementar", dados: partes });
    expect(s.abas.map((a) => a.perfilId)).toEqual(["LOGNFE", "XMLNFE"]);
    expect(s.abas[0].id).toBe(idLog);
    expect(s.abas[0].dados.linhas).toHaveLength(1);
    expect(s.abas[0].dados.avisos.at(-1)!.mensagem).toContain("nenhuma linha nova");
    expect(s.ativa).toBe(idLog);
  });

  it("linhas novas da mesma tabela entram na aba existente, com as colunas novas no fim", () => {
    let s = reducer(estadoInicial, { tipo: "criar", dados: parsearConsulta(csv([["CLI_CODCLI", "CLI_CGCCPF"], ["001", "2"]])) });
    const antes = s.abas[0];
    s = reducer(s, { tipo: "complementar", dados: [parsearConsulta(csv([["CLI_CODCLI", "CLI_CGCCPF", "CLI_NOMCLI"], ["002", "1", "ACME"]]))] });
    expect(s.abas).toHaveLength(1);
    const a = s.abas[0];
    expect(a.dados.linhas).toEqual([
      ["001", "2", null],
      ["002", "1", "ACME"],
    ]);
    expect(a.ordem).toEqual([...antes.ordem, 2]);
    expect(a.visiveis).toEqual([...antes.visiveis, true]);
    expect(a.larguras).toHaveLength(3);
  });

  it("tabela sem perfil abre aba nova", () => {
    let s = reducer(estadoInicial, { tipo: "criar", dados: parsearConsulta(csv([["X"], ["1"]])) });
    s = reducer(s, { tipo: "complementar", dados: [parsearConsulta(csv([["X"], ["2"]]))] });
    expect(s.abas).toHaveLength(2);
  });
});
