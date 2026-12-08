import { describe, expect, it } from "vitest";
import { buscaRapida, montarConsulta } from "../montar";
import { detectarPerfil } from "../perfis";
import { readFileSync } from "node:fs";
import { parsearConsulta } from "../parser";

describe("HUB – log de atualização de anúncios", () => {
  const b = buscaRapida("hublogmkt")!;

  it("sem id_empresa não gera SQL", () => {
    expect(montarConsulta(b, ["MLB123"], false, [])).toBeNull();
  });

  it("filtra pela empresa e pelo anúncio ou código externo, com o nome do marketplace", () => {
    const sql = montarConsulta(b, ["MLB123", "47570"], false, ["55"])!;
    expect(sql).toContain("LEFT JOIN marketplaces m ON m.code = l.marketplace_type");
    expect(sql).toContain("WHERE l.id_empresa = '55'");
    expect(sql).toContain("AND (l.produto_id_marketplace IN ('MLB123', '47570') OR l.produto_codigo_externo IN ('MLB123', '47570'))");
  });

  it("exemplo real (sem a coluna marketplace do JOIN) também é reconhecido", () => {
    const t = parsearConsulta(readFileSync("fixtures/exemplo-hub-log-marketplaces.txt", "utf8"));
    expect(t.linhas).toHaveLength(5);
    const d = detectarPerfil(t.colunas.map((c) => c.nome));
    expect(d.tipo === "perfil" && d.perfil.id).toBe("HUB_LOG_MARKETPLACES");
    expect(montarConsulta(b, ["MLB4700233304"], false, ["andraort2"])).toContain("WHERE l.id_empresa = 'andraort2'");
  });

  it("resultado colado é reconhecido pelo perfil", () => {
    const t = parsearConsulta("id\tid_empresa\tmarketplace_type\tmarketplace\tproduto_id_marketplace\tevento_status\n1\t55\t0\tMercado Livre\tMLB123\tERRO");
    const d = detectarPerfil(t.colunas.map((c) => c.nome));
    expect(d.tipo === "perfil" && d.perfil.id).toBe("HUB_LOG_MARKETPLACES");
  });
});
