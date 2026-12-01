import { describe, expect, it } from "vitest";
import { estadoInicial, reducer } from "../estado";
import { sqlJoin } from "../join";
import { buscaRapida, montarConsulta } from "../montar";
import { parsearConsulta } from "../parser";
import { chaveParaDestino, ligacoesEmOutroBanco } from "../perfis";
import { relacionadosDoRegistro, relacoesPendentes } from "../relacionados";
import { sqlRelacionado } from "../tela";

const csv = (linhas: string[][]) => linhas.map((l) => l.map((v) => `"${v}"`).join("\t")).join("\n");
const fgo = csv([
  ["AUTOINCREM", "FGO_NUMDOC", "FGO_ESPDOC", "FGO_JAFATU", "FGO_NUMPOK"],
  ["001", "000000013225", "PD", "1", "MLB_SHML48393151803"],
  ["002", "000000013226", "PD", "1", "AMZ_702-8724657-3393834"],
]);
const hub = csv([
  ["id_hub", "order_id", "dominio", "valor_total_liquido_receber"],
  ["1", "SHML48393151803", "marjolumkt", "51.46"],
  ["2", "702-8724657-3393834", "marjolumkt", "10.00"],
]);
const criar = (...textos: string[]) => textos.reduce((s, t) => reducer(s, { tipo: "criar", dados: parsearConsulta(t) }), estadoInicial).abas;

describe("pedido do ERP × pedido do HUBCitel (outro banco)", () => {
  it("converte o número para o formato de cada lado", () => {
    expect(chaveParaDestino("MLB_SHML1", { perfilDestino: "HUB_PEDIDOS", chaveMarketplace: true })).toBe("SHML1");
    expect(chaveParaDestino("SHML1", { perfilDestino: "FATGOR", chaveMarketplace: true })).toBe("MLB_SHML1");
    expect(chaveParaDestino("702-8724657-3393834", { perfilDestino: "FATGOR", chaveMarketplace: true })).toBe("AMZ_702-8724657-3393834");
    expect(chaveParaDestino("MLB_SHML1", { perfilDestino: "HUB_PEDIDOS" })).toBe("MLB_SHML1");
  });

  it("do pedido no Autcom sugere o SELECT no banco do HUB, sem o prefixo", () => {
    const abas = criar(fgo);
    const p = relacoesPendentes(abas[0], 0, abas).find((r) => r.perfilDestino === "HUB_PEDIDOS")!;
    expect(p).toMatchObject({ rotulo: "Pedido no HUBCitel", tabela: "pedidos", chave: "SHML48393151803", banco: "HUB" });
    expect(sqlRelacionado(p.tabela, p.colunaDestino, p.chave!, p.extras)).toBe("SELECT * FROM pedidos WHERE order_id = 'SHML48393151803';");
    // as relações do mesmo banco não são marcadas
    expect(relacoesPendentes(abas[0], 0, abas).find((r) => r.perfilDestino === "FATDOR")!.banco).toBeUndefined();
  });

  it("do pedido no HUB sugere o SELECT no Autcom, com o prefixo", () => {
    const abas = criar(hub);
    const p = relacoesPendentes(abas[0], 1, abas).find((r) => r.perfilDestino === "FATGOR")!;
    expect(p).toMatchObject({ rotulo: "Pedido no Autcom (ERP)", chave: "AMZ_702-8724657-3393834", banco: "ERP" });
  });

  it("com as duas abas abertas, liga nos dois sentidos", () => {
    const abas = criar(fgo, hub);
    expect(abas.map((a) => a.perfilId)).toEqual(["FATGOR", "HUB_PEDIDOS"]);
    expect(relacionadosDoRegistro(abas[0], 0, abas).find((r) => r.abaNome === abas[1].nome)).toMatchObject({ chave: "SHML48393151803", quantidade: 1 });
    expect(relacionadosDoRegistro(abas[0], 1, abas).find((r) => r.abaNome === abas[1].nome)).toMatchObject({ quantidade: 1 });
    expect(relacionadosDoRegistro(abas[1], 0, abas).find((r) => r.abaNome === abas[0].nome)).toMatchObject({ chave: "MLB_SHML48393151803", quantidade: 1 });
  });

  it("nunca entra no JOIN (bancos diferentes)", () => {
    const abas = criar(fgo);
    expect(sqlJoin(abas[0].dados, 0, "FATGOR")).not.toContain("pedidos");
    expect(montarConsulta(buscaRapida("hubpedido")!, ["SHML1"], true)).not.toContain("FATGOR");
    expect(ligacoesEmOutroBanco("FATGOR")).toEqual([{ perfil: "HUB_PEDIDOS", rotulo: "Pedido no HUBCitel", banco: "HUB" }]);
    expect(ligacoesEmOutroBanco("HUB_PEDIDOS")).toEqual([{ perfil: "FATGOR", rotulo: "Pedido no Autcom (ERP)", banco: "ERP" }]);
  });
});
