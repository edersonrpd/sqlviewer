import { describe, expect, it } from "vitest";
import { buscaRapida, montarConsulta } from "../montar";
import { detectarPerfil } from "../perfis";
import { parsearConsulta } from "../parser";

describe("LOGMCA – log da movimentação de cartões", () => {
  it("resultado colado é reconhecido como LOGMCA, não MOVCAR", () => {
    const t = parsearConsulta(
      '"AUTOINCREM","MCA_DESCRI","MCA_DTALOG","MCA_HORLOG","MCA_NOMFRM","MCA_NUMPOK"\n' +
        '"00100000001013666004","INCLUSÃO","2026-11-02","16:56:42","WebServCitel","MLB_SHML48409012995"',
    );
    const d = detectarPerfil(t.colunas.map((c) => c.nome));
    expect(d.tipo === "perfil" && d.perfil.id).toBe("LOGMCA");
  });

  it("MOVCAR continua sendo MOVCAR", () => {
    const d = detectarPerfil(["AUTOINCREM", "MCA_NUMPOK", "MCA_VALORI"]);
    expect(d.tipo === "perfil" && d.perfil.id).toBe("MOVCAR");
  });

  it("busca rápida pelo NUMPOK com o prefixo do marketplace", () => {
    const sql = montarConsulta(buscaRapida("logmca")!, ["SHML48409012995"], false)!;
    expect(sql).toContain("LOGMCA");
    expect(sql).toContain("MLB_SHML48409012995");
  });
});

describe("LOGMCA no JOIN do pedido", () => {
  it("o JOIN pelo NUMPOK traz o log da MOVCAR", () => {
    const sql = montarConsulta(buscaRapida("numpok")!, ["SHML48409012995"], true)!;
    expect(sql).toContain("LOGMCA");
  });
});
