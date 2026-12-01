import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { csvDoLote, diagnosticarLote, textoDoLote } from "../diagnostico";
import { aplicarEdicoes, edicaoXml, guardarEdicaoXml, idCelula } from "../edicoesXml";
import { estadoInicial, idsDaSessao, reducer } from "../estado";
import { parsearConsulta } from "../parser";
import { lerSessao, serializarSessao } from "../sessao";

const csv = (linhas: string[][]) => linhas.map((l) => l.map((v) => `"${v}"`).join("\t")).join("\n");
const fixture = (nome: string) => readFileSync(join(__dirname, "../../fixtures", nome), "utf-8");

describe("diagnóstico em lote", () => {
  function cenario() {
    const fgo = csv([
      ["AUTOINCREM", "FGO_NUMDOC", "FGO_ESPDOC", "FGO_JAFATU", "FGO_NUMFAT", "FGO_VALFAT", "FGO_VLRCON", "FGO_MEN001", "FGO_NUMPOK"],
      ["001", "000000000001", "PD", "1", "", "", "100.00", "", ""],
      ["002", "000000000002", "PD", "1", "000000000010", "90.00", "100.00", "", ""],
      ["003", "000000000003", "PD", "0", "", "", "50.00", "PEDIDO E-COMMERCE: X", ""],
    ]);
    return reducer(estadoInicial, { tipo: "criar", dados: parsearConsulta(fgo) }).abas;
  }

  it("lista os problemas de cada registro", () => {
    const abas = cenario();
    const lote = diagnosticarLote(abas[0], abas, [0, 1, 2]);
    expect(lote.map((l) => [l.titulo, l.nivel, l.problemas.map((p) => p.titulo)])).toEqual([
      ["000000000001", "info", []],
      ["000000000002", "alerta", ["Valor faturado diferente do valor contábil"]],
      ["000000000003", "erro", ["Pedido de e-commerce sem NUMPOK"]],
    ]);
  });

  it("texto para o chamado só com os que têm problema, e CSV com todos", () => {
    const abas = cenario();
    const lote = diagnosticarLote(abas[0], abas, [0, 1, 2]);
    const texto = textoDoLote(lote).replace(/ /g, " ");
    expect(texto).toContain("Diagnóstico de 3 registro(s): 2 com problema, 1 sem problema.");
    expect(texto).toContain("Pedido 000000000002\n  [ALERTA] Valor faturado diferente do valor contábil (Faturado (FGO_VALFAT): R$ 90,00");
    expect(texto).toContain("Pedido 000000000003\n  [ERRO] Pedido de e-commerce sem NUMPOK");
    expect(texto).not.toContain("000000000001");
    expect(texto).toContain("Não verificado: Itens (FATDOR)");
    const linhas = csvDoLote(lote).replace(/^﻿/, "").trim().split("\r\n");
    expect(linhas[0]).toBe("Pedido;Nível;Problema;Detalhe");
    expect(linhas[1]).toBe("000000000001;ok;Sem problemas;");
    expect(linhas).toHaveLength(4);
  });
});

describe("edições do XML na sessão", () => {
  it("vão no arquivo e voltam nas abas abertas, com os ids novos", () => {
    let s = reducer(estadoInicial, { tipo: "criar", dados: parsearConsulta(fixture("exemplo-xmlnfe.txt")) });
    const aba = s.abas[0];
    const original = aba.dados.linhas[0][1]!;
    const editado = original.replace("<CEP>89830000</CEP>", "<CEP>89830001</CEP>");
    guardarEdicaoXml(idCelula(aba.id, 0, 1), { original, texto: editado, alterados: new Set(["$.nfeProc.NFe.infNFe.dest.enderDest.CEP"]) });

    const arquivo = serializarSessao(s);
    expect(JSON.parse(arquivo).edicoesXml).toEqual([{ aba: aba.id, linha: 0, coluna: 1, texto: editado, alterados: ["$.nfeProc.NFe.infNFe.dest.enderDest.CEP"] }]);

    const lida = lerSessao(arquivo);
    expect(lida.edicoesXml).toHaveLength(1);
    // abre por cima da aba que já está aberta: a nova aba ganha outro id
    const ids = idsDaSessao(s, lida.abas.length);
    aplicarEdicoes(lida.edicoesXml, ids);
    s = reducer(s, { tipo: "abrirSessao", abas: lida.abas, ativa: lida.ativa });
    expect(s.abas.map((a) => a.id)).toEqual([aba.id, ids[0]]);
    expect(edicaoXml(idCelula(ids[0], 0, 1), original)?.texto).toBe(editado);
  });

  it("edição que não bate com os dados do arquivo é ignorada", () => {
    const s = reducer(estadoInicial, { tipo: "criar", dados: parsearConsulta(fixture("exemplo-xmlnfe.txt")) });
    const arq = JSON.parse(serializarSessao(s));
    arq.edicoesXml = [
      { aba: s.abas[0].id, linha: 0, coluna: 0, texto: "<a/>", alterados: [] },
      { aba: s.abas[0].id, linha: 0, coluna: 1, texto: "não é xml", alterados: [] },
      { aba: "outra", linha: 0, coluna: 1, texto: "<a/>", alterados: [] },
    ];
    expect(lerSessao(JSON.stringify(arq)).edicoesXml).toEqual([]);
  });
});
