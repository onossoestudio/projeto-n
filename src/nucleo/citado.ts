import { semAcento } from "./ditado";
export type Pessoa = { id: string; nome: string; como_chamar?: string | null };
const LIGA = new Set(["de", "da", "do", "das", "dos", "e"]);
/** Nomes que também são palavras do dia a dia: sozinhos, só valem com inicial maiúscula no meio da frase ou depois de "paciente". */
const COMUNS = new Set(["clara", "rosa", "luz", "amora", "mel", "vitoria", "gloria", "aurora", "bela", "pilar", "flora", "margarida", "violeta", "oliveira", "pura", "alma", "sol", "lua", "serena", "franca", "branca", "linda", "celeste", "marina", "caju"]);
/** Aproxima grafias do mesmo som: Karol e Carol, Thais e Tais, Raphael e Rafael. */
const som = (p: string) => p.replace(/ph/g, "f").replace(/th/g, "t").replace(/y/g, "i").replace(/k/g, "c").replace(/w/g, "v").replace(/(.)\1+/g, "$1").replace(/h$/, "");
const partes = (t: string) => semAcento(t).split(/[^a-z0-9]+/).filter((p) => p.length > 1 && !LIGA.has(p));
/** Quem a pergunta cita pelo nome. Mais de um resultado quer dizer que a nutricionista precisa escolher. */
export function citados(texto: string, pessoas: Pessoa[]): Pessoa[] {
  const ditas = new Set(partes(texto).map(som));
  const firme = (p: string) => !COMUNS.has(p) || [...texto.matchAll(/\p{L}+/gu)].some((m) => semAcento(m[0]) === p && ((/^\p{Lu}/u.test(m[0]) && /[\p{L},]\s+$/u.test(texto.slice(0, m.index))) || /(paciente|ficha)(\s+d[aeo])?\s+$/i.test(texto.slice(0, m.index))));
  const notas = pessoas.map((p) => {
    const nome = partes(p.nome), apelido = partes(p.como_chamar ?? ""), conta = (l: string[]) => (l[0] && ditas.has(som(l[0])) ? new Set(l.map(som).filter((x) => ditas.has(x))).size : 0);
    const a = conta(nome), b = conta(apelido), n = Math.max(a, b);
    return n === 1 && !((a && firme(nome[0]!)) || (b && firme(apelido[0]!))) ? 0 : n;
  });
  const maior = Math.max(0, ...notas);
  return maior ? pessoas.filter((_, i) => notas[i] === maior) : [];
}
/** Tira do texto o nome da pessoa antes de ele sair para a IA. Nome que também é palavra comum só sai com inicial maiúscula. */
export function semNome(texto: string, p: Omit<Pessoa, "id">): string {
  const dela = new Set([...partes(p.nome), ...partes(p.como_chamar ?? "")].filter((x) => x !== "paciente").map(som));
  return texto.replace(/[\p{L}\p{M}]+/gu, (m) => { const s = semAcento(m); return s.length > 1 && dela.has(som(s)) && (!COMUNS.has(s) || /^\p{Lu}/u.test(m)) ? "[paciente]" : m; }).replace(/(?:paciente\s+)?\[paciente\](?:\s+(?:d[aeo]s?\s+|e\s+)?\[paciente\])*/gi, "[paciente]");
}
