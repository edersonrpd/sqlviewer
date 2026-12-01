import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { estadoInicial, reducer } from "../estado";
import { buscarNoJson, correspondencias, fontesJson, indiceDeValores } from "../jsonVisao";
import { buscaRapida, montarConsulta } from "../montar";
import { parsearConsulta } from "../parser";
import { relacoesPendentes } from "../relacionados";
import { partesComRegistros, separarPorMarcadores } from "../join";
import { updateDeValor } from "../update";
import { editarXml, indentarXml, lerXml, lerXmlEditavel } from "../xml";

const fixture = (nome: string) => readFileSync(join(__dirname, "../../fixtures", nome), "utf-8");

function cenario() {
  let s = reducer(estadoInicial, { tipo: "criar", dados: parsearConsulta(fixture("exemplo-lognfe-19532.txt")) });
  s = reducer(s, { tipo: "criar", dados: parsearConsulta(fixture("exemplo-xmlnfe.txt")) });
  return s.abas;
}

type NFe = {
  nfeProc: {
    "@versao": string;
    NFe: { infNFe: { "@Id": string; ide: { nNF: string; dhEmi: string }; entrega: { CNPJ: string; xLgr: string }; det: { "@nItem": string; prod: { vProd: string } }; total: { ICMSTot: { vNF: string } } } };
    protNFe: { infProt: { chNFe: string; cStat: string } };
  };
};

describe("lerXml", () => {
  it("converte elementos, atributos, vazios, listas e entidades", () => {
    const x = lerXml('<?xml version="1.0"?><a xmlns="urn:x" v="1"><b>1</b><b>2</b><c/><d>x &amp; y&#13;z</d><e k=\'q\'>t</e></a>');
    expect(x).toEqual({ a: { "@v": "1", b: ["1", "2"], c: "", d: "x & y\rz", e: { "@k": "q", "#text": "t" } } });
  });

  it("texto que não é XML bem formado fica de fora", () => {
    expect(lerXml("<a><b></a>")).toBeUndefined();
    expect(lerXml("texto")).toBeUndefined();
    expect(lerXml("<a>1</a><b/>")).toBeUndefined();
  });

  it("indenta uma tag por linha", () => {
    expect(indentarXml("<a><b>1</b><c/></a>")).toBe("<a>\n  <b>1</b>\n  <c/>\n</a>");
  });
});

describe("XMLNFE", () => {
  it("reconhece a tabela, abre na visão JSON/XML e liga pela chave de acesso", () => {
    const abas = cenario();
    expect(abas.map((a) => a.perfilId)).toEqual(["LOGNFE", "XMLNFE"]);
    expect(abas[1].visao).toBe("json");
    const nfe = lerXml(abas[1].dados.linhas[0][1]) as NFe;
    expect(nfe.nfeProc["@versao"]).toBe("4.00");
    expect(nfe.nfeProc.NFe.infNFe.ide.nNF).toBe("19532");
    expect(nfe.nfeProc.NFe.infNFe.entrega).toMatchObject({ CNPJ: "", xLgr: "RUA ARTUR JACOB NEULS, 883" });
    expect(nfe.nfeProc.protNFe.infProt.cStat).toBe("100");
  });

  it("no log da NF-e, o XML vem da aba ligada", () => {
    const abas = cenario();
    const fontes = fontesJson(abas[0], 0, abas);
    expect(fontes.map((f) => [f.rotulo, f.formato, f.ligada])).toEqual([["XMLNFE.NFE_ARQXML", "xml", true]]);
    // e na própria XMLNFE
    expect(fontesJson(abas[1], 0, abas).map((f) => f.rotulo)).toEqual(["XMLNFE.NFE_ARQXML"]);
  });

  it("marca no XML os valores que estão nas colunas do log", () => {
    const abas = cenario();
    const dado = fontesJson(abas[0], 0, abas)[0].dado as NFe;
    const inf = dado.nfeProc.NFe.infNFe;
    const indice = indiceDeValores(abas[0], 0, abas);
    const colunas = (v: unknown) => correspondencias(indice, v).map((c) => `${c.aproximado ? "≈" : "="}${c.coluna}`);
    expect(colunas(dado.nfeProc.protNFe.infProt.chNFe)).toEqual(["=NFE_ACESSO", "=XMLNFE.NFE_ACESSO"]);
    expect(colunas(inf["@Id"])).toEqual(["≈NFE_ACESSO", "≈XMLNFE.NFE_ACESSO"]);
    expect(colunas(inf.ide.nNF)).toEqual(["≈NFE_NUMDOC"]);
    expect(colunas(inf.ide.dhEmi)).toEqual(["≈NFE_DTAAUT", "≈NFE_DTAEMI"]);
    // tpNF 1 não casa com flags e séries
    expect(colunas("1")).toEqual([]);
  });

  it("na aba XMLNFE, marca as colunas da LOGNFE ligada", () => {
    const abas = cenario();
    const indice = indiceDeValores(abas[1], 0, abas);
    expect(correspondencias(indice, "Autorizado o uso da NF-e").map((c) => c.coluna)).toEqual(["LOGNFE.NFE_OBSERV"]);
  });

  it("busca por tag abre os ancestrais", () => {
    const abas = cenario();
    const { achados } = buscarNoJson(fontesJson(abas[1], 0, abas)[0].dado, "vNF");
    expect([...achados]).toEqual(expect.arrayContaining(["$.nfeProc.NFe.infNFe.total.ICMSTot.vNF", "$.nfeProc.NFe.infNFe.total.vNFTot"]));
  });

  it("LOGNFE sem a aba do XML sugere o SELECT pela chave", () => {
    const s = reducer(estadoInicial, { tipo: "criar", dados: parsearConsulta(fixture("exemplo-lognfe-19532.txt")) });
    const p = relacoesPendentes(s.abas[0], 0, s.abas).find((r) => r.perfilDestino === "XMLNFE");
    expect(p).toMatchObject({ tabela: "XMLNFE", colunaDestino: "NFE_ACESSO", chave: "35261205914556000107550010000195321923549114" });
  });

  it("busca rápida da LOGNFE traz o XML no JOIN", () => {
    const sql = montarConsulta(buscaRapida("nfe")!, ["19532"], true)!;
    expect(sql).toContain("LEFT JOIN XMLNFE t1\n       ON t1.NFE_ACESSO = t0.NFE_ACESSO");
    expect(sql).toContain("WHERE t0.NFE_NUMDOC = '000000019532'");
  });
});

describe("editar o XML", () => {
  const xml = '<a v="1"><b>x</b><c/><d k="q">t</d><e><f>1</f><f>2</f></e></a>';

  it("troca só o valor editado (texto, atributo, vazio e lista), escapando caracteres especiais", () => {
    const { posicoes } = lerXmlEditavel(xml)!;
    expect(editarXml(xml, posicoes.get("$.a.b")!, "R&D <1>")).toBe('<a v="1"><b>R&amp;D &lt;1&gt;</b><c/><d k="q">t</d><e><f>1</f><f>2</f></e></a>');
    expect(editarXml(xml, posicoes.get('$.a["@v"]')!, 'x"y')).toBe('<a v="x&quot;y"><b>x</b><c/><d k="q">t</d><e><f>1</f><f>2</f></e></a>');
    expect(editarXml(xml, posicoes.get("$.a.c")!, "novo")).toContain("<c>novo</c>");
    expect(editarXml(xml, posicoes.get('$.a.d["#text"]')!, "u")).toContain('<d k="q">u</d>');
    expect(editarXml(xml, posicoes.get("$.a.e.f[1]")!, "9")).toContain("<f>1</f><f>9</f>");
    // o resultado continua um XML válido e com o valor novo
    expect(lerXml(editarXml(xml, posicoes.get("$.a.b")!, "R&D <1>"))).toMatchObject({ a: { b: "R&D <1>" } });
  });

  it("CEP do destinatário da NF-e e UPDATE da XMLNFE pela chave de acesso", () => {
    const abas = cenario();
    const original = abas[1].dados.linhas[0][1]!;
    const { posicoes } = lerXmlEditavel(original)!;
    const novo = editarXml(original, posicoes.get("$.nfeProc.NFe.infNFe.dest.enderDest.CEP")!, "89830001");
    // só o CEP do destinatário muda (o da entrega, igual, fica como estava)
    expect(novo).toBe(original.replace("<CEP>89830000</CEP>", "<CEP>89830001</CEP>"));
    expect(novo.match(/<CEP>89830000<\/CEP>/g)).toHaveLength(1);
    const sql = updateDeValor(abas[1], 0, 1, novo)!;
    expect(sql).toContain("UPDATE XMLNFE\n   SET NFE_ARQXML = '<?xml");
    expect(sql).toContain("<CEP>89830001</CEP>");
    expect(sql.endsWith(" WHERE NFE_ACESSO = '35261205914556000107550010000195321923549114';")).toBe(true);
  });
});

describe("JOIN do pedido com a NF-e", () => {
  const cab = ['">>FATGOR"', '"FGO_NUMDOC"', '"FGO_NUMFAT"', '">>LOGNFE"', '"NFE_NUMDOC"', '"NFE_ACESSO"', '"NFE_STATUS"', '">>XMLNFE"', '"NFE_ACESSO"', '"NFE_ARQXML"'];
  const linha = (l: string[]) => l.map((v) => `"${v}"`).join("\t");

  it("pedido sem nota não abre as abas LOGNFE e XMLNFE", () => {
    const d = parsearConsulta([cab.join("\t"), linha(["", "000001000001", "", "", "", "", "", "", "", ""])].join("\n"));
    expect(partesComRegistros(separarPorMarcadores(d)!).map((p) => p.tabela)).toEqual(["FATGOR"]);
  });

  it("nome repetido com o apelido da tabela (t10.NFE_ACESSO, como o CitelSQL copia) não impede reconhecer a XMLNFE", () => {
    const k = "33261162646687000194550010000128661913832391";
    const d = parsearConsulta(
      [
        '">>FATDOR","FDO_SEQGER","t1.AUTOINCREM","FDO_CODITE",">>LOGNFE","NFE_NUMDOC","NFE_ACESSO","NFE_STATUS",">>XMLNFE","t10.NFE_ACESSO","NFE_ARQXML"',
        `"","001","002","22160","","000000012866","${k}","AT","","${k}","<a>1</a>"`,
      ].join("\n"),
    );
    const partes = partesComRegistros(separarPorMarcadores(d)!);
    const s = reducer(estadoInicial, { tipo: "criarVarias", dados: partes.map((p) => p.dados) });
    expect(s.abas.map((a) => [a.nome, a.perfilId])).toEqual([
      ["FATDOR", "FATDOR"],
      ["LOGNFE", "LOGNFE"],
      ["XMLNFE", "XMLNFE"],
    ]);
    expect(s.abas[0].dados.colunas.map((c) => c.nome)).toEqual(["FDO_SEQGER", "AUTOINCREM", "FDO_CODITE"]);
    expect(s.abas[2].dados.colunas.map((c) => c.original)).toEqual(["NFE_ACESSO", "NFE_ARQXML"]);
  });

  it("pedido com nota abre a LOGNFE e o XML", () => {
    const k = "35261205914556000107550010000195321923549114";
    const d = parsearConsulta([cab.join("\t"), linha(["", "000001000001", "000000019532", "", "000000019532", k, "AT", "", k, "<a>1</a>"])].join("\n"));
    const partes = partesComRegistros(separarPorMarcadores(d)!);
    expect(partes.map((p) => p.tabela)).toEqual(["FATGOR", "LOGNFE", "XMLNFE"]);
    expect(partes[2].dados.colunas.map((c) => c.nome)).toEqual(["NFE_ACESSO", "NFE_ARQXML"]);
  });
});

describe("JOIN a partir de um registro da LOGNFE", () => {
  it("filtra também por empresa, cliente e série (o nº da nota se repete)", async () => {
    const { sqlJoin } = await import("../join");
    const d = parsearConsulta(fixture("exemplo-lognfe-19532.txt"));
    expect(sqlJoin(d, 0, "LOGNFE")!.endsWith(" WHERE t0.NFE_NUMDOC = '000000019532' AND t0.NFE_CODEMP = '003' AND t0.NFE_CODCLI = '00217599' AND t0.NFE_SERIE_ = '1';")).toBe(true);
  });
});
