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

type Elemento = { nome: string; atributos: [string, string][]; filhos: Elemento[]; texto: string };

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
        el.atributos.push([m[1], decodificar(m[3] ?? m[4])]);
        p = re.lastIndex;
      }
      while (/\s/.test(xml[p] ?? "")) p++;
      atual.filhos.push(el);
      if (xml.startsWith("/>", p)) i = p + 2;
      else if (xml[p] === ">") {
        pilha.push(el);
        i = p + 1;
      } else return null;
    }
  }
  if (pilha.length !== 1 || raiz.filhos.length !== 1 || raiz.texto.trim()) return null;
  return raiz.filhos[0];
}

function paraObjeto(el: Elemento): unknown {
  const atributos = el.atributos.filter(([n]) => n !== "xmlns" && !n.startsWith("xmlns:"));
  const texto = el.texto.trim();
  if (atributos.length === 0 && el.filhos.length === 0) return texto;
  const obj: Record<string, unknown> = {};
  for (const [n, v] of atributos) obj[`@${n}`] = v;
  const vezes = new Map<string, number>();
  for (const f of el.filhos) vezes.set(f.nome, (vezes.get(f.nome) ?? 0) + 1);
  for (const f of el.filhos) {
    const v = paraObjeto(f);
    // elemento repetido (ex.: <det> de cada item) vira lista
    if (vezes.get(f.nome)! > 1) ((obj[f.nome] ??= []) as unknown[]).push(v);
    else obj[f.nome] = v;
  }
  if (texto) obj["#text"] = texto;
  return obj;
}

/** Parece XML: começa com "<" e termina com ">". */
export const pareceXml = (v: string | null | undefined): boolean => {
  const t = v?.trim();
  return !!t && t.startsWith("<") && t.endsWith(">") && /<\/?[A-Za-z]/.test(t);
};

/** XML como objeto ({ raiz: {...} }); undefined quando não é XML. */
export function lerXml(v: string | null | undefined): unknown {
  if (!pareceXml(v)) return undefined;
  const el = analisar(v!.trim());
  return el ? { [el.nome]: paraObjeto(el) } : undefined;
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
