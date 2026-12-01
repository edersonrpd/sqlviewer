/**
 * Leitura de XML (ex.: NFE_ARQXML da XMLNFE) para a visão em árvore.
 *
 * O XML vira objetos e listas, como um JSON, para reaproveitar a mesma árvore, busca
 * e marcação de colunas: atributos viram chaves "@nome" (sem os xmlns), elementos
 * repetidos viram lista e um elemento só com texto vira o próprio texto.
 */

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodificar(t: string): string {
  return t.replace(/&(#x[0-9a-fA-F]+|#\d+|[A-Za-z]+);/g, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTIDADES[e] ?? m;
  });
}

/** Trecho do texto original: [início, fim). */
type Trecho = [number, number];

type Elemento = {
  nome: string;
  /** nome, valor e onde está o valor (entre as aspas) */
  atributos: [string, string, Trecho][];
  filhos: Elemento[];
  texto: string;
  /** conteúdo entre <tag> e </tag> */
  conteudo?: Trecho;
  /** o "/>" de um elemento vazio (<CNPJ/>) */
  vazio?: Trecho;
};

/** Árvore de elementos; null quando o texto não é um XML bem formado. */
function analisar(xml: string): Elemento | null {
  const raiz: Elemento = { nome: "", atributos: [], filhos: [], texto: "" };
  const pilha: Elemento[] = [raiz];
  let i = 0;
  while (i < xml.length) {
    const lt = xml.indexOf("<", i);
    const atual = pilha[pilha.length - 1];
    if (lt < 0) {
      if (xml.slice(i).trim()) return null;
      break;
    }
    if (lt > i) atual.texto += decodificar(xml.slice(i, lt));
    if (xml.startsWith("<?", lt)) {
      const f = xml.indexOf("?>", lt);
      if (f < 0) return null;
      i = f + 2;
    } else if (xml.startsWith("<!--", lt)) {
      const f = xml.indexOf("-->", lt);
      if (f < 0) return null;
      i = f + 3;
    } else if (xml.startsWith("<![CDATA[", lt)) {
      const f = xml.indexOf("]]>", lt);
      if (f < 0) return null;
      atual.texto += xml.slice(lt + 9, f);
      i = f + 3;
    } else if (xml.startsWith("<!", lt)) {
      const f = xml.indexOf(">", lt);
      if (f < 0) return null;
      i = f + 1;
    } else if (xml.startsWith("</", lt)) {
      const f = xml.indexOf(">", lt);
      if (f < 0) return null;
      const nome = xml.slice(lt + 2, f).trim();
      if (pilha.length < 2 || atual.nome !== nome) return null;
      atual.conteudo = [atual.conteudo![0], lt];
      pilha.pop();
      i = f + 1;
    } else {
      // tag de abertura: nome e atributos (valores entre aspas podem ter ">")
      const re = /\s*([^\s=/>]+)\s*=\s*("([^"]*)"|'([^']*)')/y;
      const mNome = /^<([A-Za-z_][\w.:-]*)/.exec(xml.slice(lt, lt + 200));
      if (!mNome) return null;
      const el: Elemento = { nome: mNome[1], atributos: [], filhos: [], texto: "" };
      let p = lt + mNome[0].length;
      for (;;) {
        re.lastIndex = p;
        const m = re.exec(xml);
        if (!m) break;
        const fimValor = re.lastIndex - 1;
        const bruto = m[3] ?? m[4];
        el.atributos.push([m[1], decodificar(bruto), [fimValor - bruto.length, fimValor]]);
        p = re.lastIndex;
      }
      while (/\s/.test(xml[p] ?? "")) p++;
      atual.filhos.push(el);
      if (xml.startsWith("/>", p)) {
        el.vazio = [p, p + 2];
        i = p + 2;
      } else if (xml[p] === ">") {
        el.conteudo = [p + 1, p + 1];
        pilha.push(el);
        i = p + 1;
      } else return null;
    }
  }
  if (pilha.length !== 1 || raiz.filhos.length !== 1 || raiz.texto.trim()) return null;
  return raiz.filhos[0];
}

/** Caminho legível: $.products[0].saleFee (o mesmo da visão JSON). */
export function juntarCaminho(pai: string, chave: string | number): string {
  return typeof chave === "number" ? `${pai}[${chave}]` : /^[A-Za-z_$][\w$]*$/.test(chave) ? `${pai}.${chave}` : `${pai}[${JSON.stringify(chave)}]`;
}

/** Onde um valor editável está no texto: texto do elemento, valor de atributo ou elemento vazio. */
export type PosicaoXml = { tipo: "texto" | "atributo" | "vazio"; trecho: Trecho; nome: string };

function paraObjeto(el: Elemento, caminho: string, posicoes: Map<string, PosicaoXml>): unknown {
  const atributos = el.atributos.filter(([n]) => n !== "xmlns" && !n.startsWith("xmlns:"));
  const texto = el.texto.trim();
  // só texto (sem elementos filhos): dá para editar o conteúdo inteiro
  const textual = el.filhos.length === 0;
  if (atributos.length === 0 && textual) {
    if (el.vazio) posicoes.set(caminho, { tipo: "vazio", trecho: el.vazio, nome: el.nome });
    else if (el.conteudo) posicoes.set(caminho, { tipo: "texto", trecho: el.conteudo, nome: el.nome });
    return texto;
  }
  const obj: Record<string, unknown> = {};
  for (const [n, v, trecho] of atributos) {
    obj[`@${n}`] = v;
    posicoes.set(juntarCaminho(caminho, `@${n}`), { tipo: "atributo", trecho, nome: n });
  }
  const vezes = new Map<string, number>();
  for (const f of el.filhos) vezes.set(f.nome, (vezes.get(f.nome) ?? 0) + 1);
  for (const f of el.filhos) {
    const base = juntarCaminho(caminho, f.nome);
    // elemento repetido (ex.: <det> de cada item) vira lista
    if (vezes.get(f.nome)! > 1) {
      const lista = (obj[f.nome] ??= []) as unknown[];
      lista.push(paraObjeto(f, juntarCaminho(base, lista.length), posicoes));
    } else obj[f.nome] = paraObjeto(f, base, posicoes);
  }
  if (texto || (textual && el.conteudo)) {
    obj["#text"] = texto;
    if (textual && el.conteudo) posicoes.set(juntarCaminho(caminho, "#text"), { tipo: "texto", trecho: el.conteudo, nome: el.nome });
  }
  return obj;
}

/** Parece XML: começa com "<" e termina com ">". */
export const pareceXml = (v: string | null | undefined): boolean => {
  const t = v?.trim();
  return !!t && t.startsWith("<") && t.endsWith(">") && /<\/?[A-Za-z]/.test(t);
};

/**
 * XML como objeto ({ raiz: {...} }) e, por caminho, onde cada valor editável está no
 * texto; undefined quando não é XML.
 */
export function lerXmlEditavel(v: string | null | undefined): { dado: unknown; posicoes: Map<string, PosicaoXml> } | undefined {
  if (!pareceXml(v)) return undefined;
  const el = analisar(v!);
  if (!el) return undefined;
  const posicoes = new Map<string, PosicaoXml>();
  const raiz = paraObjeto(el, juntarCaminho("$", el.nome), posicoes);
  return { dado: { [el.nome]: raiz }, posicoes };
}

/** XML como objeto ({ raiz: {...} }); undefined quando não é XML. */
export function lerXml(v: string | null | undefined): unknown {
  return lerXmlEditavel(v)?.dado;
}

const escaparTexto = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escaparAtributo = (v: string) => escaparTexto(v).replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * Troca um valor no texto do XML (escapando &, < e >), sem mexer no resto: o XML
 * continua igual ao do banco, só com o valor novo.
 */
export function editarXml(xml: string, pos: PosicaoXml, novo: string): string {
  const [ini, fim] = pos.trecho;
  const trecho =
    pos.tipo === "atributo" ? escaparAtributo(novo) : pos.tipo === "vazio" ? (novo === "" ? "/>" : `>${escaparTexto(novo)}</${pos.nome}>`) : escaparTexto(novo);
  return xml.slice(0, ini) + trecho + xml.slice(fim);
}

/** XML com uma tag por linha e aninhamento de 2 espaços (para ler e copiar). */
export function indentarXml(xml: string): string {
  let nivel = 0;
  const partes = xml.trim().replace(/>\s*</g, ">\n<").split("\n");
  return partes
    .map((p) => {
      if (/^<\//.test(p)) nivel = Math.max(0, nivel - 1);
      const l = "  ".repeat(nivel) + p;
      if (/^<[^!?/]([^>]*[^/])?>$/.test(p) && !/<\/[^>]+>$/.test(p)) nivel++;
      return l;
    })
    .join("\n");
}
