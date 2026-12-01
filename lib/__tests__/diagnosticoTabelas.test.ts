import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { diagnosticar, gtinValido, temDiagnostico } from "../diagnostico";
import { estadoInicial, reducer } from "../estado";
import { parsearConsulta } from "../parser";

const fixture = (nome: string) => readFileSync(join(__dirname, "../../fixtures", nome), "utf-8");
const csv = (linhas: string[][]) => linhas.map((l) => l.map((v) => `"${v}"`).join("\t")).join("\n");
const criar = (...textos: string[]) => textos.reduce((s, t) => reducer(s, { tipo: "criar", dados: parsearConsulta(t) }), estadoInicial).abas;
const AGORA = new Date(2026, 11, 1, 15, 11, 1); // 01/12/2026 15:11:01
const achados = (abas: ReturnType<typeof criar>, i = 0) =>
  diagnosticar(abas[0], i, abas, AGORA).achados.map((a) => `${a.nivel}: ${a.titulo}`.replace(/ /g, " "));

describe("diagnóstico em mais tabelas", () => {
  it("LOGNFE, CADITE e FATAUT têm diagnóstico", () => {
    expect(["LOGNFE", "CADITE", "FATAUT"].every(temDiagnostico)).toBe(true);
  });

  it("GTIN: dígito verificador", () => {
    expect(gtinValido("7898713630217")).toBe(true);
    expect(gtinValido("7897753676407")).toBe(true);
    expect(gtinValido("7897753676408")).toBe(false);
  });
});

describe("LOGNFE", () => {
  const fgo = csv([
    ["AUTOINCREM", "FGO_NUMDOC", "FGO_ESPDOC", "FGO_JAFATU", "FGO_CODEMP", "FGO_CODCLI", "FGO_NUMFAT"],
    ["001", "000000009001", "PD", "1", "003", "00217599", "000000019532"],
  ]);
  const log = (troca: [string, string][] = []) => troca.reduce((t, [a, b]) => t.replace(a, b), fixture("exemplo-lognfe-19532.txt"));

  it("autorizada, com XML e pedido: tudo ok", () => {
    expect(achados(criar(log(), fixture("exemplo-xmlnfe.txt"), fgo))).toEqual([
      "ok: NF-e autorizada em 01/12/2026 13:10:48",
      "ok: Chave de acesso válida (NF-e (55), série 1, nº 19532, SP)",
      "ok: XML gravado (cStat 100), de acordo com o log",
      "ok: Pedido 000000009001",
    ]);
  });

  it("sem as abas do XML e do pedido, pede para abrir", () => {
    expect(diagnosticar(criar(log())[0], 0, criar(log()), AGORA).pendentes).toEqual(["XML da NF-e (XMLNFE)", "Pedido (FATGOR)"]);
  });

  it("rejeição com orientação, processamento parado e chave de outra nota", () => {
    const rejeitada = criar(log([["Autorizado o uso da NF-e", "Rejeição: Duplicidade de NF-e"], ['"2026-12-01 13:10:48"', '""']]));
    const d = diagnosticar(rejeitada[0], 0, rejeitada, AGORA).achados;
    expect(d[0]).toMatchObject({ nivel: "erro", titulo: "NF-e rejeitada: Rejeição: Duplicidade de NF-e", detalhe: expect.stringContaining("consulte a chave na SEFAZ") });

    const parada = criar(log([["Autorizado o uso da NF-e", "Lote em processamento"], ['"2026-12-01 13:10:48"', '""']]));
    expect(achados(parada)[0]).toBe("erro: NF-e em processamento há 2 h");

    const outra = criar(log([['"000000019532"', '"000000019533"']]));
    expect(achados(outra)).toContain("alerta: Chave de acesso de outra nota");
  });
});

describe("CADITE", () => {
  const item = (ncm: string, barras: string) =>
    csv([
      ["ITE_CODITE", "ITE_DESITE", "ITE_CODGRU", "ITE_CODEMP", "ITE_CODUNI", "ITE_CLAIPI", "ITE_CODBAR"],
      ["00004", "KIT RETENTOR", "006002", "001", "UN", ncm, barras],
    ]);
  const iteger = csv([
    ["ITE_CODITE", "ITE_CODEMP", "ITE_SALDOS", "ITE_PRECUS", "ITE_PREVE1"],
    ["00004", "001", "-2", "50.00", "40.00"],
  ]);
  const germat = csv([["GMT_CODITE", "GMT_CODEMP", "GMT_TIPQTD", "AUTOINCREM"], ["00004", "001", "1", "00100000000000000777"]]);
  const detmat = (qtd: string) => csv([["DMT_SEQGER", "DMT_ITESUB", "DMT_QTDITE"], ["00100000000000000777", "00010", qtd], ["00100000000000000999", "00011", "1"]]);

  it("cadastro, preços e KIT em ordem", () => {
    const ok = csv([["ITE_CODITE", "ITE_CODEMP", "ITE_SALDOS", "ITE_PRECUS", "ITE_PREVE1"], ["00004", "001", "5", "40.00", "60.00"]]);
    expect(achados(criar(item("40169300", "7897753676407"), ok, germat, detmat("2")))).toEqual([
      "ok: Cadastro fiscal do item preenchido (NCM, unidade, código de barras)",
      "ok: Preços e estoque sem problema (1 empresa(s))",
      "ok: KIT com 1 componente(s)",
    ]);
  });

  it("aponta NCM zerado, EAN inválido, estoque negativo, venda abaixo do custo e componente zerado", () => {
    const d = diagnosticar(criar(item("00000000", "7897753676408"), iteger, germat, detmat("0"))[0], 0, criar(item("00000000", "7897753676408"), iteger, germat, detmat("0")), AGORA).achados;
    const por = (re: RegExp) => d.find((a) => re.test(a.titulo))!;
    expect(por(/Cadastro do item/).detalhe).toBe("NCM vazio ou zerado (ITE_CLAIPI) · código de barras 7897753676408 com dígito verificador inválido");
    expect(por(/Preços e estoque/).detalhe!.replace(/ /g, " ")).toBe("estoque negativo: -2 · preço de venda R$ 40,00 abaixo do custo R$ 50,00");
    expect(por(/Componente do KIT/).detalhe).toBe("Componente(s): 00010");
  });

  it("KIT sem componentes e itens sem aba de preços", () => {
    const abas = criar(item("40169300", "1000010001003"), germat, csv([["DMT_SEQGER", "DMT_ITESUB", "DMT_QTDITE"], ["00100000000000000999", "00011", "1"]]));
    const d = diagnosticar(abas[0], 0, abas, AGORA);
    expect(d.achados.map((a) => `${a.nivel}: ${a.titulo}`)).toContain("erro: KIT sem componentes");
    expect(d.pendentes).toEqual(["Preços e estoque (ITEGER)"]);
  });
});

describe("FATAUT", () => {
  it("espera prevista (data de coleta) é informativa; sem a FATGOR pede para abrir", () => {
    const abas = criar(fixture("exemplo-fataut.txt"));
    const d = diagnosticar(abas[0], 0, abas, AGORA);
    expect(d.achados[0]).toMatchObject({ nivel: "info", titulo: expect.stringMatching(/^Aguardando na fila há \d+ dias \(espera prevista\)$/) });
    expect(d.achados[0].detalhe).toContain("Data ainda não permitida para faturamento");
    expect(d.pendentes).toEqual(["Pedido (FATGOR)"]);
  });

  it("erro do robô, fila parada e fatura diferente da do pedido", () => {
    const fat = (numfat: string, msg: string) =>
      csv([
        ["AUTOINCREM", "FAT_NUMDOC", "FAT_ESPDOC", "FAT_EMPDOC", "FAT_DTAINS", "FAT_NUMFAT", "FAT_LOGMSG"],
        ["1", "000000000001", "PD", "001", "2026-11-28 10:00:00", numfat, `${"-".repeat(20)}\n01/12/2026 10:00:00 - ${msg}`],
      ]);
    const fgo = csv([
      ["AUTOINCREM", "FGO_NUMDOC", "FGO_ESPDOC", "FGO_JAFATU", "FGO_CODEMP", "FGO_NUMFAT"],
      ["9", "000000000001", "PD", "1", "001", "000000000077"],
    ]);
    expect(achados(criar(fat("", "Erro ao gerar a nota: CFOP inválido"), fgo))[0]).toBe("erro: Fila parada por erro do robô");
    expect(achados(criar(fat("", "Tentando faturar"), fgo))).toContain("alerta: Na fila sem fatura há 3 dias");
    expect(achados(criar(fat("000000000078", "ok"), fgo))).toContain("alerta: Fatura da fila diferente da do pedido");
  });
});
