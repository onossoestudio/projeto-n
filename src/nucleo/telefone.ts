/** Os DDDs que existem no Brasil. */
const DDD = new Set("11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99".split(" "));
/** Celular escrito do jeito antigo, com oito números e um traço no meio: 9123-4567. */
const ANTIGO = /(^|\D)9\d{3}[-.\s]\d{4}\s*$/;
const deFora = (v: string) => /^\s*(\+|00)/.test(v) && !/^\s*(\+|00)\s*55/.test(v);

/** DDD e número, sem país nem zeros na frente. Fixo começa de 2 a 5 e tem 8 números. Celular tem 9: o que começa de 6 a 8 ganha o 9 que falta. */
function local(v: string) {
  let n = v.replace(/\D/g, "").replace(/^0+/, "");
  if (n.startsWith("55") && (/^\s*(\+|00)/.test(v) || n.length > 11 || (n.length === 11 && DDD.has(n.slice(2, 4)) && n[4] === "9" && n[2] === "5"))) n = n.slice(2).replace(/^0+/, "");
  const ddd = n.slice(0, 2); let r = n.slice(2).replace(/^[01]+/, "");
  if (/^[6-8]/.test(r)) r = `9${r}`;
  return { ddd, r: r.slice(0, r[0] === "9" ? 9 : 8) };
}
const juntar = (ddd: string, r: string) => { const meio = r[0] === "9" ? 5 : 4; return r ? `(${ddd}) ${r.slice(0, meio)}${r.length > meio ? `-${r.slice(meio)}` : ""}` : ddd ? `(${ddd}` : ""; };

/** O texto do campo enquanto a pessoa digita. Número de outro país só com + na frente. */
export function digitarTelefone(v: string, colado = false) {
  if (deFora(v)) return `+${v.replace(/\D/g, "").replace(/^00/, "").slice(0, 15)}`;
  // "+55" ainda sem o DDD: espera o próximo número.
  if (/^\s*\+\s*55\s*$/.test(v)) return "+55";
  const { ddd, r } = local(v);
  return juntar(ddd, colado && r.length === 8 && ANTIGO.test(v) ? `9${r}` : r);
}
/** Como fica guardado: só números, com o código do país. Vazio continua vazio. */
export function telefone(v: string) {
  if (deFora(v)) return v.replace(/\D/g, "").replace(/^00/, "");
  const { ddd, r } = local(v);
  return ddd ? `55${ddd}${r.length === 8 && ANTIGO.test(v) ? "9" : ""}${r}` : "";
}
/** O que há de errado com o número guardado. Vazio quando está certo. */
export function erroTelefone(n: string) {
  if (!n) return "";
  if (!n.startsWith("55")) return /^\d{10,15}$/.test(n) ? "" : "Telefone de outro país incompleto. Inclua o código do país.";
  const ddd = n.slice(2, 4), r = n.slice(4);
  if (ddd.length < 2 || !r) return "Telefone incompleto. Digite o DDD e o número.";
  if (!DDD.has(ddd)) return `O DDD ${ddd} não existe. Confira o telefone.`;
  if (r[0] === "9") return r.length === 9 ? "" : "Celular incompleto. São 9 números depois do DDD.";
  return /^[2-5]\d{7}$/.test(r) ? "" : "Telefone fixo incompleto. São 8 números depois do DDD.";
}
export const telefoneBR = (n: string) => (/^55\d{10,11}$/.test(n) ? juntar(n.slice(2, 4), n.slice(4)) : /^\d{10,15}$/.test(n) ? `+${n}` : n);
/** Campo que aceita telefone ou outro contato: só arruma quando o texto é um número. */
export const pareceTelefone = (v: string) => /^[\d\s()+.-]+$/.test(v) && /\d/.test(v);
