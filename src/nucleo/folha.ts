/** Documento pronto para sair em PDF, Word ou tela. Um formato só para tudo o que o paciente recebe. */
export type Bloco =
  | { t: "titulo" | "sub" | "texto" | "nota"; texto: string }
  | { t: "lista"; itens: string[] }
  | { t: "tabela"; cab: string[]; linhas: string[][] }
  | { t: "grafico"; titulo: string; unidade: string; pontos: { data: string; valor: number }[] }
  | { t: "foto"; arquivo: string }
  | { t: "quebra" };
export type Folha = { titulo: string; paciente: string | null; data: string; blocos: Bloco[]; comIA?: boolean; /** Código de conferência do documento emitido. */ codigo?: string | null; endereco?: string | null; assinar?: boolean };
export type AjustesFolha = { paisagem?: boolean; quebrar?: boolean; marcaDagua?: boolean; rodape?: string };
export type Marca = { consultorio: string; profissional: string; registro: string; contato: string | null; endereco: string | null; ajustes: AjustesFolha };
export const AVISO_IA = "Documento preparado com apoio de inteligência artificial e revisado pela profissional.";
/** Texto corrido com linhas em branco vira parágrafos; linhas com hífen viram lista. */
export function emBlocos(texto: string): Bloco[] {
  return texto.trim().split(/\n\s*\n/).filter((p) => p.trim()).map((p) => {
    const l = p.split("\n").map((x) => x.trim()).filter(Boolean);
    if (l.every((x) => /^[-•*]\s+/.test(x))) return { t: "lista", itens: l.map((x) => x.replace(/^[-•*]\s+/, "")) };
    if (l.length === 1 && /^#{1,3}\s+/.test(l[0]!)) return { t: "sub", texto: l[0]!.replace(/^#+\s+/, "") };
    return { t: "texto", texto: l.join("\n") };
  });
}
