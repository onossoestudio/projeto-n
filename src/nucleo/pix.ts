/** Pix copia e cola estático, no padrão BR Code do Banco Central. Não passa por intermediário. */
const campo = (id: string, v: string) => id + String(v.length).padStart(2, "0") + v;
const simples = (t: string, max: number) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 .-]/g, "").trim().slice(0, max);
export function crc16(t: string) {
  let c = 0xffff;
  for (let i = 0; i < t.length; i++) {
    c ^= t.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, "0");
}
/** O padrão exige nome e cidade no código. O app preenche: quem paga vê no banco o titular da chave. */
export type Pix = { chave: string; nome: string; cidade: string };
export function pixCopiaCola(p: Pix, valor: number, id = "***") {
  const corpo = campo("00", "01") + campo("26", campo("00", "br.gov.bcb.pix") + campo("01", p.chave)) + campo("52", "0000") + campo("53", "986") + campo("54", valor.toFixed(2)) +
    campo("58", "BR") + campo("59", simples(p.nome, 25) || "N") + campo("60", simples(p.cidade, 15) || "BRASIL") + campo("62", campo("05", id.replace(/[^A-Za-z0-9*]/g, "").slice(0, 25) || "***")) + "6304";
  return corpo + crc16(corpo);
}
const cpfConfere = (n: string) => [9, 10].every((k) => { let s = 0; for (let i = 0; i < k; i++) s += Number(n[i]) * (k + 1 - i); return ((s * 10) % 11) % 10 === Number(n[k]); });
/** CPF, CNPJ, telefone com +55, e-mail ou chave aleatória. */
export function chavePix(v: string): string | null {
  const t = v.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) && t.length <= 77) return t.toLowerCase();
  if (/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(t)) return t.toLowerCase();
  const n = t.replace(/\D/g, "");
  if (/^\+/.test(t) && /^55\d{10,11}$/.test(n)) return `+${n}`;
  // Telefone sem +55 também tem 11 números. O dígito verificador separa um do outro.
  if (/^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(t) && cpfConfere(n)) return n;
  const cnpj = t.toUpperCase().replace(/[.\/-]/g, "");
  return /^[0-9A-Z]{12}\d{2}$/.test(cnpj) ? cnpj : null;
}
