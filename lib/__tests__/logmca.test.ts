import { describe, expect, it } from "vitest";
import { buscaRapida, montarConsulta } from "../montar";
import { buscarPerfil, detectarPerfil } from "../perfis";
import { montarHistorico } from "../historico";
import { readFileSync } from "node:fs";
import { join } from "node:path";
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

describe("LOGMCA – linha do tempo na Tela", () => {
  const dados = parsearConsulta(readFileSync(join(__dirname, "../../fixtures/exemplo-logmca.txt"), "utf8"));
  const perfil = buscarPerfil("LOGMCA");

  it("ordena as operações por data e hora e marca a aberta", () => {
    const h = montarHistorico(dados, 3, perfil);
    expect(h.map((o) => o.evento.split(" ")[0])).toEqual(["INCLUSÃO", "ALTERAÇÃO", "BAIXA", "ESTORNO", "BAIXA"]);
    expect(h.find((o) => o.atual)?.linha).toBe(3);
    expect(h.map((o) => o.cor)).toEqual(["azul", "amarelo", "verde", "vermelho", "verde"]);
  });

  it("mostra o que mudou em relação à operação anterior", () => {
    const h = montarHistorico(dados, 0, perfil);
    expect(h[0].mudancas).toEqual([]);
    expect(h[1].mudancas.map((m) => m.nome)).toEqual(["MCA_PIXS_N"]);
    const estorno = h[3].mudancas;
    expect(estorno.find((m) => m.nome === "MCA_VALSTA")).toMatchObject({ antes: "R$\u00a00,00", depois: "R$\u00a011,42" });
    expect(estorno.find((m) => m.nome === "MCA_DTABAI")?.depois).toBeNull();
    expect(h[2].detalhes.map((d) => d.texto)).toEqual(["frmBaixaCartoes", "026"]);
  });
});
