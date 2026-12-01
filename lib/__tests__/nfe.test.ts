import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { diagnosticar } from "../diagnostico";
import { estadoInicial, reducer } from "../estado";
import { lerNFe } from "../nfe";
import { parsearConsulta } from "../parser";

const fixture = (nome: string) => readFileSync(join(__dirname, "../../fixtures", nome), "utf-8");
const csv = (linhas: string[][]) => linhas.map((l) => l.map((v) => `"${v}"`).join("\t")).join("\n");
const xmlDoFixture = () => parsearConsulta(fixture("exemplo-xmlnfe.txt")).linhas[0][1]!;

describe("lerNFe", () => {
  it("lê identificação, partes, itens, totais e protocolo", () => {
    const n = lerNFe(xmlDoFixture())!;
    expect(n).toMatchObject({ chave: "35261205914556000107550010000195321923549114", modelo: "55", serie: "1", numero: "19532", ambiente: "1" });
    expect(n.emitente).toMatchObject({ doc: "05914556000107", nome: "MACEDO MATERIAIS CONSTRUCAO LTDA" });
    expect(n.destinatario.doc).toBe("33000662987");
    expect(n.destinatario.endereco).toMatchObject({ CEP: "89830000", UF: "SC" });
    expect(n.entrega).toMatchObject({ xLgr: "RUA ARTUR JACOB NEULS, 883" });
    expect(n.itens).toEqual([expect.objectContaining({ nItem: "1", cProd: "36525", qCom: 1, vProd: 84.45 })]);
    expect(n.totais).toMatchObject({ vProd: 84.45, vFrete: 26.99, vNF: 111.44 });
    expect(n.protocolo).toMatchObject({ cStat: "100", nProt: "135265251439057" });
    expect(lerNFe("<a>1</a>")).toBeNull();
  });
});

function cenario(o: { qtd?: string; cep?: string; valfat?: string; semXml?: boolean; frete?: string; tipo?: string; doc?: string } = {}) {
  const fgo = csv([
    ["AUTOINCREM", "FGO_NUMDOC", "FGO_ESPDOC", "FGO_JAFATU", "FGO_CODEMP", "FGO_CODCLI", "FGO_NUMFAT", "FGO_VALFAT", "FGO_VLRCON", "FGO_TOTPRO", "FGO_TOTFRE", "FGO_CEPETR", "FGO_NUMPOK"],
    ["00100000000000009001", "000000009001", "PD", "1", "003", "00217599", "000000019532", o.valfat ?? "111.44", "111.44", "84.45", "26.99", "89830000", "MLB_SHML1"],
  ]);
  const fdo = csv([["FDO_SEQGER", "FDO_CODITE", "FDO_QTDITE", "FDO_TOTITE", "FDO_DESCRI"], ["00100000000000009001", "36525", o.qtd ?? "1.0000", "84.45", "BANQUETA"]]);
  // como no Autcom: CLI_CGCCPF é o tipo de pessoa (2 = CPF) e o número fica em CLI_C_G_C_
  const cli = csv([["CLI_CODCLI", "CLI_CGCCPF", "CLI_C_G_C_", "CLI_C_E_P_"], ["00217599", o.tipo ?? "2", o.doc ?? "33000662987", o.cep ?? "89830000"]]);
  const log = csv([["ID", "LOG_PEDIDO", "LOG_VLRCON", "LOG_VERIFICADO", "LOG_JSON"], ["1", "MLB_SHML1", "111.44", "N", `{""totalFreightPrice"":${o.frete ?? "26.99"}}`]]);
  const textos = [fgo, fdo, cli, log, fixture("exemplo-lognfe-19532.txt"), ...(o.semXml ? [] : [fixture("exemplo-xmlnfe.txt")])];
  let s = estadoInicial;
  for (const t of textos) s = reducer(s, { tipo: "criar", dados: parsearConsulta(t) });
  return s.abas;
}

// o Intl separa "R$" do valor com espaço não separável
const achadosDe = (abas: ReturnType<typeof cenario>) =>
  diagnosticar(abas[0], 0, abas).achados.map((a) => ({ ...a, titulo: a.titulo.replace(/\u00a0/g, " "), detalhe: a.detalhe?.replace(/\u00a0/g, " ") }));
const xmlAchados = (abas: ReturnType<typeof cenario>) =>
  achadosDe(abas)
    .filter((a) => /XML|Frete/.test(a.titulo))
    .map((a) => `${a.nivel}: ${a.titulo}`);

describe("diagnóstico: XML da NF-e × pedido", () => {
  it("tudo confere", () => {
    const abas = cenario();
    expect(abas.map((a) => a.perfilId)).toEqual(["FATGOR", "FATDOR", "CADCLI", "HUBCIT_LOGPED", "LOGNFE", "XMLNFE"]);
    expect(xmlAchados(abas)).toEqual([
      "ok: XML autorizado (cStat 100), protocolo 135265251439057",
      "ok: Valor da nota no XML igual ao do pedido (R$ 111,44)",
      "ok: 1 item(ns) do XML iguais aos do pedido (código, quantidade e valor)",
      "ok: Destinatário do XML confere (CPF/CNPJ, tipo de pessoa, CEP do destinatário, CEP de entrega)",
      "ok: Frete igual no HUB e no pedido (R$ 26,99)",
    ]);
  });

  it("aponta valor, quantidade, CEP e frete diferentes", () => {
    const abas = cenario({ qtd: "2.0000", cep: "89830001", valfat: "100.00", frete: "10.00" });
    const d = achadosDe(abas);
    const achado = (re: RegExp) => d.find((a) => re.test(a.titulo))!;
    expect(achado(/Valor da nota no XML/)).toMatchObject({ nivel: "alerta", detalhe: expect.stringContaining("Pedido (FGO_VALFAT): R$ 100,00") });
    expect(achado(/Itens do XML/).detalhe).toBe("Item 36525: quantidade 1 no XML, 2 no pedido");
    expect(achado(/Destinatário/).detalhe).toBe("CEP do destinatário: 89830000 no XML, 89830001 em CLI_C_E_P_");
    expect(achado(/Frete/)).toMatchObject({ nivel: "info", detalhe: expect.stringContaining("HUB (totalFreightPrice): R$ 10,00") });
  });

  it("CPF/CNPJ vem de CLI_C_G_C_ e o tipo de pessoa de CLI_CGCCPF", () => {
    const outro = achadosDe(cenario({ doc: "11122233344" })).find((a) => /Destinatário/.test(a.titulo))!;
    expect(outro.detalhe).toBe("CPF/CNPJ: 33000662987 no XML, 11122233344 em CLI_C_G_C_");
    const cnpj = achadosDe(cenario({ tipo: "1" })).find((a) => /Destinatário/.test(a.titulo))!;
    expect(cnpj.detalhe).toBe("Tipo de pessoa: CPF no XML, CNPJ no cadastro (CLI_CGCCPF = 1)");
  });

  it("sem a aba da XMLNFE, pede para abrir", () => {
    const abas = cenario({ semXml: true });
    expect(diagnosticar(abas[0], 0, abas).pendentes).toContain("XML da NF-e (XMLNFE)");
  });
});
