import { describe, expect, it } from "vitest";
import { buscaRapida, montarConsulta } from "../montar";
import { detectarPerfil } from "../perfis";
import { readFileSync } from "node:fs";
import { parsearConsulta } from "../parser";
import { diagnosticar, temDiagnostico } from "../diagnostico";
import { estadoInicial, reducer } from "../estado";
import { fontesJson } from "../jsonVisao";
import { relacionadosDoRegistro } from "../relacionados";
import { montarFluxo } from "../fluxo";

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

describe("HUB – log de anúncios: Tela, JSON, relações e diagnóstico", () => {
  const criar = (...textos: string[]) => textos.reduce((s, t) => reducer(s, { tipo: "criar", dados: parsearConsulta(t) }), estadoInicial).abas;
  const log = readFileSync("fixtures/exemplo-hub-log-marketplaces.txt", "utf8");
  const itens = "order_id\tcodigo_item\tanuncio_id\tdominio\tquantidade\nSHML1\t04393\tMLB4700233304\tandraort2\t1\nSHML2\t04393\tMLB4700233304\toutro\t1";
  const textos = (abas: ReturnType<typeof criar>, i: number) => diagnosticar(abas[0], i, abas).achados.map((a) => `${a.nivel}: ${a.titulo}`);

  it("diagnóstico: sucesso, rate limit e anúncio a sincronizar", () => {
    const abas = criar(log);
    expect(temDiagnostico("HUB_LOG_MARKETPLACES")).toBe(true);
    expect(textos(abas, 0)).toContain("ok: AtualizarEstoque enviada com sucesso");
    expect(textos(abas, 2)).toContain("info: Limite de requisições do marketplace (429)");
    expect(textos(abas, 3)).toContain("alerta: Anúncio precisa ser sincronizado");
  });

  it("JSON dos dados enviados e vendas do anúncio no mesmo domínio", () => {
    const abas = criar(log, itens);
    expect(fontesJson(abas[0], 1, abas).map((f) => f.coluna)).toContain("dados_cadatrais");
    const rel = relacionadosDoRegistro(abas[0], 3, abas).find((r) => r.abaId === abas[1].id)!;
    expect(rel.quantidade).toBe(1);
    expect(montarFluxo(abas[0], 3, abas).length).toBeGreaterThan(0);
  });
});
