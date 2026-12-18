import { describe, expect, it } from "vitest";
import { diagnosticar } from "../diagnostico";
import { estadoInicial, reducer } from "../estado";
import { buscaRapida, montarConsulta } from "../montar";
import { duracao, horaCompacta } from "../forcaVendas";
import { parsearConsulta } from "../parser";
import { relacionadosDoRegistro } from "../relacionados";
import { montarTela } from "../tela";
import { buscarPerfil, detectarPerfil } from "../perfis";

// exemplo real: pedido do Força de Vendas importado no Autcom (FGO_NUMPOK = NUMEROPEDIDO)
const CAB_COLUNAS =
  '"NUMEROPEDIDO","DATAPEDIDO","CODIGOCLIENTE","HORAINICIAL","HORAFINAL","DATAFATURAMENTO","CODTIPOPEDIDO","CODCONDPGTO","CODFORMAPGTO","CODTABELAPRECO","TIPOFRETE","ORDEMCOMPRA","OBSERVACAO1","OBSERVACAO2","TOTALBRUTO","TOTALLIQUIDO","TOTALBONIFICACAO","DESCONTOGERAL","DESCONTOESPECIAL","EMAILCOPIAPEDIDO","FATORFLEX","VALORFLEX","CODIGOVENDEDOR","SENHADESCONTOITENS","SENHAVERBAINSUFICIENTE","SENHADESCESPEXCEDIDO","SENHALIMITECREDITO","SENHAVALORMINBON","SENHAPERCMINBON","SENHAVALORMINIMOPEDIDO","SENHAVALORMINIMOPARC","SENHAMARGEM","LIBERADO","IMPORTADO","DATAIMPORTACAO","HORAIMPORTACAO","MOTIVOAUTORIZACAO","SENHAAUTORIZACAO","CODIGOROTA","CODIGOEMPRESA","CLIENTERETIRA","SENHADESCONTOTOTAL","SENHATITULOPROTESTOCHEQUEDEV","PRAZOSFLEXIVEIS","CPFCNPJ","LATITUDE","LONGITUDE","RAIO","CODTRANSPORTADORA","VALORFRETE","ESPECIE","STATUSGPS","PROVEDOR","PRECISAO","ALTITUDE","VELOCIDADE","DESPESASOPERACIONAIS","CODTRANSPORTADORA2","CODORIGEM","CODPROFISSIONAL","CODTIPOATENDIMENTO","LIBPOK","LIBPOKMOTIVO","LIBPOKOPERADOR","NUMPEDCOMPRA","OPEBAI","STATUSIMP","VENDACOMABASTECIMENTO","DATAENTREGA","TENTATIVASGRAVACAO","DATAPREVISAO","DATAINCLUSAO"';
const cab = (importado: string, dataImp: string, horaImp: string) =>
  [
    CAB_COLUNAS,
    `"AC_179631108144524-004","2026-12-03","10001078","121800","122400",\\N,"00","031","008","1","F",\\N,\\N,\\N,"486.27","486.27","0.00","0.00","0.00",\\N,\\N,\\N,"003",\\N,\\N,\\N,\\N,\\N,\\N,\\N,\\N,\\N,"S","${importado}",${dataImp},${horaImp},\\N,\\N,\\N,"004","S",\\N,\\N,\\N,"60300313000197",\\N,\\N,\\N,\\N,"0.00",\\N,\\N,\\N,\\N,\\N,\\N,"0.00",\\N,\\N,\\N,\\N,"S",\\N,\\N,\\N,\\N,\\N,\\N,\\N,"1",\\N,"2026-12-03 12:31:20"`,
  ].join("\n");
const CAB = cab("S", '"2026-12-03"', '"12:33:30"');

const item = (codigo: string, qtd: string, preco: string) =>
  `"AC_179631108144524-004","${codigo}","${qtd}","${preco}","0","${preco}","0.00","0.00","${preco}00",\\N,\\N,\\N,"",\\N,\\N,\\N,"S",\\N,\\N,"N",\\N,\\N,\\N,\\N,"",\\N,\\N,\\N,\\N,\\N,\\N,\\N,"0",\\N,\\N`;
const ITENS = [
  '"NUMEROPEDIDO","CODIGOPRODUTO","QTDEVENDA","PRECOTABELA","DESCONTO","PRECOVENDA","DESCONTOPEDIDO","DESCONTOESPECIAL","PRECOFINAL","FATORFLEX","VERBAITEM","PRECOCUSTO","TIPO","FLEXIBILIZA","CODIGOKIT","DESCMAXFLEX","CLIENTERETIRA","CODIGOEMPRESA","PRECOORIGINAL","PROMOCAO","OBSERVACAO","DESCRICAOESPECIAL","CODTABELAPRECO","NUMEROLOTE","SEQPRODUTOESP","PRECOMINIMO","VERBAFORNECEDOR","PRECOFINALVERBA","CABTABELAPRECO","DESCONTOPEDIDOVR","PRECOTABTABLET","DESCONTOCONDICAOPGTO","SEQUENCIALINCLUSAOITEM","NUMEROORDEMCOMPRA","NUMEROITEMNOPEDIDO"',
  item("01266", "4.00", "5.90"),
  item("01268", "2.00", "18.50"),
  item("05777", "3.00", "28.99"),
  item("06813", "3.00", "15.90"),
  item("07772", "2.00", "36.90"),
  item("08037", "3.00", "26.90"),
  item("08271", "3.00", "16.90"),
  item("09473", "8.00", "4.60"),
  item("09649", "2.00", "24.50"),
].join("\n");

const FATGOR = [
  '"AUTOINCREM","FGO_NUMDOC","FGO_ESPDOC","FGO_JAFATU","FGO_CODEMP","FGO_CODCLI","FGO_NUMPOK","FGO_TOTPRO"',
  '"00400000000000123001","000000123456","PD","N","004","10001078","AC_179631108144524-004","486.27"',
].join("\n");

const fatdor = (qtd0126: string) =>
  [
    '"AUTOINCREM","FDO_SEQGER","FDO_CODITE","FDO_QTDITE","FDO_UNITAR","FDO_TOTITE"',
    `"1","00400000000000123001","01266","${qtd0126}","5.90","${(Number(qtd0126) * 5.9).toFixed(2)}"`,
    '"2","00400000000000123001","01268","2","18.50","37.00"',
    '"3","00400000000000123001","05777","3","28.99","86.97"',
    '"4","00400000000000123001","06813","3","15.90","47.70"',
    '"5","00400000000000123001","07772","2","36.90","73.80"',
    '"6","00400000000000123001","08037","3","26.90","80.70"',
    '"7","00400000000000123001","08271","3","16.90","50.70"',
    '"8","00400000000000123001","09473","8","4.60","36.80"',
    '"9","00400000000000123001","09649","2","24.50","49.00"',
  ].join("\n");

const perfilDe = (texto: string) => {
  const d = detectarPerfil(parsearConsulta(texto).colunas.map((c) => c.nome));
  return d.tipo === "perfil" ? d.perfil.id : d.tipo;
};

const abrir = (...textos: string[]) => textos.reduce((s, t) => reducer(s, { tipo: "criar", dados: parsearConsulta(t) }), estadoInicial);

describe("Força de Vendas (FSPEDIDOCAB × FSPEDIDOITENS)", () => {
  it("reconhece cabeçalho e itens", () => {
    expect(perfilDe(CAB)).toBe("FSPEDIDOCAB");
    expect(perfilDe(ITENS)).toBe("FSPEDIDOITENS");
  });

  it("busca pelo nº do pedido: JOIN com os itens e, pela FATGOR (NUMPOK), o resto do fluxo", () => {
    const b = buscaRapida("fspedido")!;
    expect(montarConsulta(b, ["AC_179631108144524-004"], false)).toBe("SELECT * FROM FSPEDIDOCAB WHERE NUMEROPEDIDO = 'AC_179631108144524-004';");
    const sql = montarConsulta(b, ["AC_179631108144524-004"], true)!;
    const marcadores = sql.match(/>>\w+/g)!;
    expect(marcadores.slice(0, 6)).toEqual([">>FSPEDIDOCAB", ">>FSPEDIDOITENS", ">>CADITE", ">>FSPEDIDOITENSTINTA", ">>FSCLIENTE", ">>FATGOR"]);
    // a FATGOR desce pelas relações dela: itens, cliente, NF-e, fila…
    expect(marcadores).toEqual(expect.arrayContaining([">>FATDOR", ">>CADCLI", ">>LOGNFE", ">>FATAUT"]));
    // sem subir de volta para o próprio Força de Vendas, nem para o HUB (outro banco)
    expect(marcadores.filter((m) => m === ">>FSPEDIDOCAB")).toHaveLength(1);
    expect(sql).not.toContain("pedidos");
    // outra integração: nada nas tabelas do HUB
    expect(sql).not.toContain("HUBCIT");
    expect(sql).toContain("LEFT JOIN FSPEDIDOITENS t1\n       ON t1.NUMEROPEDIDO = t0.NUMEROPEDIDO");
    expect(sql).toContain("LEFT JOIN FATGOR t5\n       ON t5.FGO_NUMPOK = t0.NUMEROPEDIDO");
    expect(sql).toContain("LEFT JOIN FATDOR t6\n       ON t6.FDO_SEQGER = t5.AUTOINCREM");
    expect(sql.endsWith(" WHERE t0.NUMEROPEDIDO = 'AC_179631108144524-004';")).toBe(true);
  });

  it("busca pelo código do produto: itens com o cabeçalho do pedido", () => {
    const sql = montarConsulta(buscaRapida("fsitem")!, ["01266"], true)!;
    expect(sql.match(/>>\w+/g)).toEqual([">>FSPEDIDOITENS", ">>FSPEDIDOCAB"]);
    expect(sql).toContain("t1.DATAPEDIDO, t1.CODIGOCLIENTE, t1.CODIGOVENDEDOR, t1.IMPORTADO");
  });

  it("Tela: etapas finalizado no app → recebido → liberado → importado, com a hora do app legível", () => {
    const t = montarTela(parsearConsulta(CAB), 0, buscarPerfil("FSPEDIDOCAB"));
    expect(t.titulo).toBe("Pedido Força de Vendas AC_179631108144524-004");
    expect(t.etapas.map((e) => [e.rotulo, e.feito, e.quando])).toEqual([
      ["Finalizado no app", true, "2026-12-03 12:24:00"],
      ["Recebido no banco", true, "2026-12-03 12:31:20"],
      ["Liberado", true, null],
      ["Importado", true, "2026-12-03 12:33:30"],
    ]);
    const visita = t.secoes.find((x) => x.titulo === "Visita")!;
    expect(visita.campos.map((c) => c.texto)).toEqual(expect.arrayContaining(["12:18:00", "12:24:00"]));
  });

  it("liga cabeçalho, itens e o pedido importado na FATGOR", () => {
    const s = abrir(CAB, ITENS, FATGOR);
    const [c, i, f] = s.abas;
    expect(relacionadosDoRegistro(c, 0, s.abas)).toMatchObject([
      { rotulo: "Itens do pedido", abaId: i.id, quantidade: 9 },
      { rotulo: "Pedido no Autcom (FATGOR)", abaId: f.id, quantidade: 1 },
    ]);
    expect(relacionadosDoRegistro(f, 0, s.abas)).toMatchObject([{ rotulo: "Pedido no Força de Vendas", abaId: c.id, quantidade: 1 }]);
  });

  it("diagnóstico: importado, itens somam o total e conferem com a FATDOR", () => {
    const s = abrir(CAB, ITENS, FATGOR, fatdor("4"));
    const d = diagnosticar(s.abas[0], 0, s.abas);
    expect(d.pendentes).toEqual([]);
    expect(d.achados.map((a) => a.nivel)).toEqual(["info", "info", "ok", "ok", "ok"]);
    expect(d.achados[0].titulo).toBe("Pedido do app Acacia");
    expect(d.achados[1]).toEqual({
      nivel: "info",
      titulo: "Pedido levou 9 min 30 s do app até a importação",
      detalhe: "Finalizado no app 12:24:00 → recebido no banco 12:31:20 (+7 min 20 s) → importado 12:33:30 (+2 min 10 s)",
    });
    expect(d.achados.slice(2).map((a) => a.titulo.replace(/\s/g, " "))).toEqual([
      "Importado em 03/12/2026 12:33:30",
      "9 item(ns) somam R$ 486,27, igual ao total líquido",
      "9 item(ns) iguais aos da FATDOR (código, quantidade e valor)",
    ]);
  });

  it("diagnóstico: quantidade diferente na FATDOR", () => {
    const s = abrir(CAB, ITENS, FATGOR, fatdor("3"));
    const d = diagnosticar(s.abas[0], 0, s.abas);
    expect(d.achados[0]).toMatchObject({
      nivel: "alerta",
      titulo: "Itens do Força de Vendas diferentes do pedido importado (1)",
      detalhe: "Item 1266: quantidade 4 no Força de Vendas, 3 na FATDOR",
    });
  });

  it("diagnóstico: marcado como importado sem FATGOR", () => {
    const vazia = '"AUTOINCREM","FGO_NUMDOC","FGO_ESPDOC","FGO_JAFATU","FGO_NUMPOK"\n"1","000000000001","PD","N","OUTRO"';
    const s = abrir(CAB, ITENS, vazia);
    expect(diagnosticar(s.abas[0], 0, s.abas).achados[0]).toMatchObject({
      nivel: "erro",
      titulo: "Marcado como importado em 03/12/2026 12:33:30, mas não há FATGOR com FGO_NUMPOK = AC_179631108144524-004",
    });
    // sem a aba da FATGOR: pede a consulta
    expect(diagnosticar(abrir(CAB).abas[0], 0, abrir(CAB).abas).pendentes).toEqual(["Pedido no Autcom (FATGOR)", "Itens (FSPEDIDOITENS)"]);
  });

  it("diagnóstico: aguardando importação", () => {
    const s = abrir(cab("N", "\\N", "\\N"));
    const d = diagnosticar(s.abas[0], 0, s.abas, new Date(2026, 11, 3, 15, 0));
    expect(d.achados[0]).toMatchObject({ nivel: "alerta", titulo: "Aguardando importação há 2 h", detalhe: "TENTATIVASGRAVACAO: 1" });
  });

  it("diagnóstico: várias tentativas de gravação sem importar", () => {
    const texto = cab("N", "\\N", "\\N").replace(/"1",\\N,"2026-12-03 12:31:20"$/, '"3",\\N,"2026-12-03 12:31:20"');
    const s = abrir(texto);
    expect(diagnosticar(s.abas[0], 0, s.abas).achados[0]).toMatchObject({ nivel: "erro", titulo: "Importação tentou gravar 3 vezes e não concluiu" });
  });
});

describe("Força de Vendas: tempo do pedido", () => {
  it("hora sem separadores e duração legível", () => {
    expect(horaCompacta("121800")).toBe("12:18:00");
    expect(horaCompacta("92400")).toBe("09:24:00");
    expect(horaCompacta("12:33:30")).toBe("12:33:30");
    expect(duracao(570)).toBe("9 min 30 s");
    expect(duracao(3919)).toBe("1 h 05 min");
    expect(duracao(45)).toBe("45 s");
  });

  // exemplo real: AC_179631986092321-004, finalizado 15:15:00, no banco 16:16:15, importado 16:20:19
  it("alerta quando o pedido demora a chegar do aparelho", () => {
    const lento = CAB.replace('"121800","122400"', '"151000","151500"')
      .replace('"2026-12-03","12:33:30"', '"2026-12-03","16:20:19"')
      .replace('"2026-12-03 12:31:20"', '"2026-12-03 16:16:15"');
    const s = abrir(lento);
    expect(diagnosticar(s.abas[0], 0, s.abas).achados[0]).toMatchObject({
      nivel: "alerta",
      titulo: "Pedido levou 1 h 01 min do app até o banco",
    });
  });
});

describe("app do Força de Vendas pelo prefixo do pedido", () => {
  it("AC → Acacia, V → Faith", async () => {
    const { appForcaVendas } = await import("../diagnostico");
    expect(appForcaVendas("AC_179631108144524-004")).toBe("Acacia");
    expect(appForcaVendas("V001000183090126431408")).toBe("Faith");
    expect(appForcaVendas("SHML123")).toBeNull();
  });
});

describe("Tela do pedido do Força de Vendas", () => {
  it("mostra o app de origem no subtítulo", () => {
    const t = montarTela(parsearConsulta(CAB), 0, buscarPerfil("FSPEDIDOCAB"));
    expect(t.subtitulo.find((c) => c.rotulo === "App")?.texto).toBe("Acacia");
  });
});

describe("Cliente novo do app (FSCLIENTE)", () => {
  const CLI = [
    '"CLI_CODIGOCLIENTE","CLI_CGCCPF","CLI_C_G_C_","CLI_NOMCLI","CLI_LIBERADO","CLI_IMPORTADO","CLI_DATAIMPORTACAO","CLI_HORAIMPORTACAO"',
    '"C000079124126311711","1","13357989000137","CAIO CESAR","S","N","2026-12-17","14:17:32"',
  ].join("\n");
  const PED = [
    '"NUMEROPEDIDO","DATAPEDIDO","CODIGOCLIENTE","TOTALLIQUIDO","LIBERADO","IMPORTADO","CPFCNPJ"',
    '"V001000079123126591711","2026-12-17","C000079124126311711","4296.15","S","N","13357989000137"',
  ].join("\n");

  it("reconhece a tabela e liga ao pedido pelo código do cliente", () => {
    expect(perfilDe(CLI)).toBe("FSCLIENTE");
    expect(montarConsulta(buscaRapida("fscliente")!, ["C000079124126311711"], false)).toBe(
      "SELECT * FROM FSCLIENTE WHERE CLI_CODIGOCLIENTE = 'C000079124126311711';",
    );
  });

  it("diagnóstico: cliente novo ainda não importado", () => {
    const s = abrir(PED, CLI);
    const d = diagnosticar(s.abas[0], 0, s.abas);
    expect(d.achados.map((a) => a.titulo)).toContain("Cliente novo do app ainda não importado (FSCLIENTE)");
  });
});
