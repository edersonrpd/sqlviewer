import { describe, expect, it } from "vitest";
import { estadoInicial, reducer } from "../estado";
import { parsearConsulta } from "../parser";
import { detectarPerfil } from "../perfis";
import { relacionadosDoRegistro } from "../relacionados";
import { montarConciliacoes } from "../valores";

// exemplo real: par de faróis vendido como KIT no Mercado Livre (pedido MLB_SHML48697377816)
const INFPED = [
  '"INF_AUTINC","INF_MARKET","INF_NUMPOK","INF_CODITE","INF_DESITE","INF_UNITAR","INF_QTDITE","INF_DESESP","INF_TOTITE","INF_FRECOM","INF_FREVEN","INF_PERTAX","INF_VALTAX","INF_ORDORI","INF_DTACAD","INF_TIPPED","INF_TOTTAX","INF_ANUID_","INF_ITEPUB","INF_REBMKT","INF_PACKID"',
  '"187608","Mercado Livre","MLB_SHML48697377816","23891","Par Farol Mascara Negra - Compativel com Chevrolet Prisma 2011","1024.5300","1.0000","60.00","1024.53","0.00","29.25","11.30","115.74","2000019922154398","2026-12-01 16:52:03","Classic","0.00","MLB5226350914","","0.0000",""',
].join("\n");
const AUX = [
  '"INF_AUTINC","INF_SEQDET","INF_MARKET","INF_NUMPOK","INF_CODITE","INF_DESITE","INF_UNITAR","INF_QTDITE","INF_DESESP","INF_TOTITE","INF_FRECOM","INF_FREVEN","INF_PERTAX","INF_VALTAX","INF_ORDORI","INF_DTACAD"',
  '"280839","187608","Mercado Livre","MLB_SHML48697377816","22878","FAROL LD CHEVROLET","1024.4898","1.0000","59.9976","1024.4898","0.0000","29.2489","11.3000","115.7673","2000019922154398","2026-12-01 16:52:03"',
  '"280840","187608","Mercado Livre","MLB_SHML48697377816","23858","FAROL LE CHEVROLET","0.0402","1.0000","0.0024","0.0402","0.0000","0.0011","11.3000","0.0045","2000019922154398","2026-12-01 16:52:03"',
].join("\n");

const perfilDe = (texto: string) => {
  const d = detectarPerfil(parsearConsulta(texto).colunas.map((c) => c.nome));
  return d.tipo === "perfil" ? d.perfil.id : d.tipo;
};

describe("KIT no HUB (HUBCIT_INFPED × HUBCIT_INFPED_AUX)", () => {
  it("reconhece cada tabela pelo próprio perfil", () => {
    expect(perfilDe(INFPED)).toBe("HUBCIT_INFPED");
    expect(perfilDe(AUX)).toBe("HUBCIT_INFPED_AUX");
  });

  it("liga o item aos componentes pelo INF_SEQDET e confere a soma", () => {
    let s = reducer(estadoInicial, { tipo: "criar", dados: parsearConsulta(INFPED) });
    s = reducer(s, { tipo: "criar", dados: parsearConsulta(AUX) });
    const [item, comp] = s.abas;
    expect(relacionadosDoRegistro(item, 0, s.abas)).toMatchObject([{ rotulo: "Componentes do KIT", abaId: comp.id, quantidade: 2 }]);
    expect(relacionadosDoRegistro(comp, 0, s.abas)).toMatchObject([{ rotulo: "Item do pedido no HUB (KIT)", abaId: item.id, quantidade: 1 }]);
    const [total, tarifa] = montarConciliacoes(item, 0, s.abas);
    expect(total).toMatchObject({ rotulo: "Componentes do KIT × item", estado: "bate", diferenca: 0 });
    // 115,7673 + 0,0045 = 115,7718 nos componentes × 115,74 no item: arredondamento do rateio
    expect(tarifa).toMatchObject({ rotulo: "Tarifa dos componentes × tarifa do item", estado: "diferente", diferenca: 0.03 });
  });
});
