import { describe, expect, it } from "vitest";
import { estadoInicial, reducer } from "../estado";
import { sqlCadastros } from "../join";
import { buscaRapida, montarConsulta, separarValores } from "../montar";
import { parsearConsulta } from "../parser";
import { buscarPerfil } from "../perfis";
import { cadastrosPendentes, nomeDoRegistro, nomesDosCadastros } from "../relacionados";
import { comNomesDeCadastros, montarTela } from "../tela";

const csv = (linhas: string[][]) => linhas.map((l) => l.map((v) => `"${v}"`).join("\t")).join("\n");
const CHAVE = "35261205914556000107550010000195321923549114";

describe("NF-e pela chave de acesso", () => {
  it("aceita a chave em blocos de 4 (como no DANFE), uma por linha", () => {
    const blocos = CHAVE.replace(/(\d{4})(?=\d)/g, "$1 ");
    expect(separarValores(`${blocos}\n${blocos}`, false, true)).toEqual([CHAVE]);
    expect(separarValores(`${CHAVE}, 35261205914556000107550010000195331923549115`, false, true)).toHaveLength(2);
    // sem a opção, continua separando por espaço
    expect(separarValores("1 2")).toEqual(["1", "2"]);
  });

  it("JOIN traz o log, o XML e o pedido da nota", () => {
    const sql = montarConsulta(buscaRapida("nfechave")!, [CHAVE], true)!;
    expect(sql.match(/>>\w+/g)).toEqual([">>LOGNFE", ">>XMLNFE", ">>FATGOR"]);
    expect(sql).toContain("ON t2.FGO_NUMFAT = t0.NFE_NUMDOC");
    expect(sql.endsWith(` WHERE t0.NFE_ACESSO = '${CHAVE}';`)).toBe(true);
  });
});

function cenario() {
  const fgo = csv([
    ["AUTOINCREM", "FGO_NUMDOC", "FGO_ESPDOC", "FGO_JAFATU", "FGO_CODEMP", "FGO_CODCLI", "FGO_CODVEN", "FGO_CODDIG", "FGO_CODTRA"],
    ["00100000000000001001", "000001000001", "PD", "0", "004", "00059205", "167", "167", "00032"],
  ]);
  const ope = csv([["OPE_CODOPE", "OPE_CODEMP", "OPE_NOMOPE"], ["167", "004", "VENDAS MERCADO LIVRE"]]);
  const emp = csv([["EMP_CODEMP", "EMP_CGCEMP", "EMP_RAZSOC", "EMP_FANTAS"], ["004", "62646687000194", "MARLU BAZAR LTDA", "MARLU"]]);
  const cli = csv([["CLI_CODCLI", "CLI_CGCCPF", "CLI_NOMCLI"], ["00059205", "26261545200", "MARIANA BUNSTER PINTO"]]);
  let s = estadoInicial;
  for (const t of [fgo, ope, emp, cli]) s = reducer(s, { tipo: "criar", dados: parsearConsulta(t) });
  return s.abas;
}

describe("nomes dos cadastros na Tela", () => {
  it("reconhece as tabelas de cadastro pela coluna-chave", () => {
    expect(cenario().map((a) => a.perfilId)).toEqual(["FATGOR", "CADOPE", "CADEMP", "CADCLI"]);
  });

  it("acha a coluna de nome pelo prefixo da tabela", () => {
    const abas = cenario();
    expect(nomeDoRegistro(abas[1], 0)).toBe("VENDAS MERCADO LIVRE");
    expect(nomeDoRegistro(abas[2], 0)).toBe("MARLU BAZAR LTDA");
    expect(nomeDoRegistro(abas[3], 0)).toBe("MARIANA BUNSTER PINTO");
  });

  it("põe o nome ao lado do código, sem mudar o valor original", () => {
    const abas = cenario();
    const nomes = nomesDosCadastros(abas[0], 0, abas);
    expect(Object.fromEntries(nomes)).toEqual({
      FGO_CODVEN: "VENDAS MERCADO LIVRE",
      FGO_CODDIG: "VENDAS MERCADO LIVRE",
      FGO_CODEMP: "MARLU BAZAR LTDA",
      FGO_CODCLI: "MARIANA BUNSTER PINTO",
    });
    const tela = comNomesDeCadastros(montarTela(abas[0].dados, 0, buscarPerfil("FATGOR")), nomes);
    const campos = [...tela.subtitulo, ...tela.secoes.flatMap((s) => s.campos)];
    const cli = campos.find((c) => c.nome === "FGO_CODCLI")!;
    expect(cli.texto).toBe("00059205 · MARIANA BUNSTER PINTO");
    expect(cli.raw).toBe("00059205");
    // transportadora sem aba aberta: só o código
    expect(campos.find((c) => c.nome === "FGO_CODTRA")!.texto).toBe("00032");
  });

  it("um SELECT com todos os cadastros, uma aba por tabela", () => {
    const abas = cenario();
    const sql = sqlCadastros(cadastrosPendentes(abas[0], 0))!;
    expect(sql).toContain("'' AS `>>CADOPE`, t");
    expect(sql).toMatch(/LEFT JOIN CADOPE t\d\n {7}ON t\d\.OPE_CODOPE = '167'/);
    expect(sql).toMatch(/LEFT JOIN CADEMP t\d\n {7}ON t\d\.EMP_CODEMP = '004'/);
    expect(sql).toContain("FROM (SELECT 1) t0");
    expect(sql).not.toContain("CLICTT");
  });
});
