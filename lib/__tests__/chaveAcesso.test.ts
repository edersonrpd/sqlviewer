import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { decodificarChave, descreverChave, dvChave } from "../chaveAcesso";
import { estadoInicial, reducer } from "../estado";
import { parsearConsulta } from "../parser";
import { buscarPerfil } from "../perfis";
import { montarTela } from "../tela";

const CHAVE = "35261205914556000107550010000195321923549114";
const fixture = (nome: string) => readFileSync(join(__dirname, "../../fixtures", nome), "utf-8");

describe("chave de acesso", () => {
  it("decodifica e confere o dígito verificador", () => {
    expect(dvChave(CHAVE.slice(0, 43))).toBe("4");
    expect(decodificarChave(CHAVE)).toMatchObject({
      uf: "SP",
      mesAno: "12/2026",
      emitente: "05.914.556/0001-07",
      modelo: "NF-e (55)",
      serie: "1",
      numero: "19532",
      dvOk: true,
    });
    expect(decodificarChave("3326 1162 6466 8700 0194 5500 1000 0128 6619 1383 2391")).toMatchObject({ uf: "RJ", numero: "12866", dvOk: true });
    expect(decodificarChave(CHAVE.slice(0, 43) + "5")).toMatchObject({ dvOk: false, dvCalculado: "4" });
    expect(decodificarChave("123")).toBeNull();
  });

  it("na Tela, a chave aparece decodificada abaixo do valor", () => {
    const d = parsearConsulta(fixture("exemplo-xmlnfe.txt"));
    const t = montarTela(d, 0, buscarPerfil("XMLNFE"));
    const campo = t.secoes.flatMap((s) => s.campos).find((c) => c.nome === "NFE_ACESSO")!;
    expect(campo.nota).toBe(descreverChave(CHAVE));
    expect(campo.nota).toContain("SP · 12/2026 · emitente 05.914.556/0001-07 · NF-e (55) · série 1 · nº 19532 · dígito verificador ok");
    expect(campo.notaAlerta).toBe(false);
  });
});

describe("cor do status da LOGNFE pelo retorno da SEFAZ", () => {
  const cor = (retorno: string) => {
    const t = fixture("exemplo-lognfe-19532.txt").replace("Autorizado o uso da NF-e", retorno);
    const s = reducer(estadoInicial, { tipo: "criar", dados: parsearConsulta(t) });
    return montarTela(s.abas[0].dados, 0, buscarPerfil("LOGNFE")).indicadores[0].cor;
  };
  it("autorizada verde, rejeição vermelho, cancelamento amarelo", () => {
    expect(cor("Autorizado o uso da NF-e")).toBe("verde");
    expect(cor("Rejeição: Duplicidade de NF-e")).toBe("vermelho");
    expect(cor("Cancelamento de NF-e homologado")).toBe("amarelo");
    expect(cor("Uso Denegado")).toBe("vermelho");
    expect(cor("Lote em processamento")).toBe("amarelo");
    expect(cor("qualquer outro")).toBe("azul");
  });
});
