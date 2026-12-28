export const FUSO = "America/Sao_Paulo";

const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, ...o });
export const hora = (d: Date) => f({ hour: "2-digit", minute: "2-digit" }).format(d);
export const diaLongo = (d: Date) => f({ weekday: "long", day: "numeric", month: "long" }).format(d);
export const diaCurto = (d: Date) => f({ day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
/** Data no formato do banco (aaaa-mm-dd), no fuso do consultório. */
export const dataISO = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(d);
export const somarDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const dataValida = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) &&
  new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v;
export const dataBR = (iso: string) => iso.split("-").reverse().join("/");

export const TIPO: Record<string, string> = { primeira: "Primeira consulta", retorno: "Retorno", avaliacao: "Avaliação" };
export const MODALIDADE: Record<string, string> = { presencial: "Presencial", online: "Online" };
export const SITUACAO: Record<string, string> = { agendada: "Agendada", confirmada: "Confirmada", realizada: "Realizada", faltou: "Faltou", cancelada: "Cancelada" };

/** Telefone só com números, com 55 na frente quando vier sem o código do país. */
export function telefone(v: string) {
  const n = v.replace(/\D/g, "");
  return n.length === 10 || n.length === 11 ? `55${n}` : n;
}
export const telefoneBR = (n: string) => n.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");

/** Lê CSV com aspas, separado por vírgula ou ponto e vírgula. */
export function lerCSV(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, "");
  const primeira = t.split(/\r?\n/, 1)[0] ?? "";
  const sep = (primeira.match(/;/g)?.length ?? 0) >= (primeira.match(/,/g)?.length ?? 0) ? ";" : ",";
  const linhas: string[][] = [];
  let campo = "", linha: string[] = [], aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"' && campo === "") aspas = true;
    else if (c === sep) { linha.push(campo.trim()); campo = ""; }
    else if (c === "\n") { linha.push(campo.trim()); linhas.push(linha); linha = []; campo = ""; }
    else if (c !== "\r") campo += c;
  }
  if (campo || linha.length) { linha.push(campo.trim()); linhas.push(linha); }
  return linhas.filter((l) => l.some(Boolean));
}

const limpar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export type LinhaImportada = { nome: string; email: string | null; telefone: string | null; nascimento: string | null };
export function pacientesDoCSV(texto: string): { validas: LinhaImportada[]; problemas: string[] } {
  const [cab, ...resto] = lerCSV(texto);
  const col = (...nomes: string[]) => { const t = (cab ?? []).map((c) => limpar(c).replace(/_/g, " ")); for (const n of nomes) if (t.includes(n)) return t.indexOf(n); return -1; };
  const iNome = col("nome", "nome completo", "paciente", "nome do paciente", "cliente", "name", "full name");
  if (iNome < 0) return { validas: [], problemas: ["A primeira linha precisa ter uma coluna chamada Nome."] };
  const iEmail = col("email", "e-mail", "email do paciente", "e-mail do paciente", "mail"), iTel = col("celular", "whatsapp", "telefone celular", "telefone", "telefone 1", "fone", "contato", "phone", "mobile"), iNasc = col("nascimento", "data de nascimento", "data nascimento", "dt nascimento", "dt. nascimento", "data nasc", "data nasc.", "birthdate", "birthday");
  const validas: LinhaImportada[] = [], problemas: string[] = [];
  resto.forEach((l, i) => {
    const onde = `Linha ${i + 2}`;
    const nome = l[iNome] ?? "", email = (l[iEmail] ?? "").toLowerCase(), tel = telefone(l[iTel] ?? "");
    let nasc = l[iNasc] ?? "";
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(nasc)) nasc = nasc.split("/").reverse().join("-");
    if (nome.length < 2 || nome.length > 120) return void problemas.push(`${onde}: nome ausente ou longo demais.`);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return void problemas.push(`${onde}: e-mail inválido.`);
    if (tel && !/^\d{10,15}$/.test(tel)) return void problemas.push(`${onde}: telefone inválido.`);
    if (nasc && (!dataValida(nasc) || nasc <= "1900-01-01" || nasc > new Date().toISOString().slice(0, 10)))
      return void problemas.push(`${onde}: data de nascimento inválida. Use dia/mês/ano.`);
    validas.push({ nome, email: email || null, telefone: tel || null, nascimento: nasc || null });
  });
  return { validas, problemas };
}

const formatos = new Map<number, Intl.NumberFormat>();
/** Número para a tela. O arredondamento acontece só aqui. */
export function num(v: number, casas = 1) {
  if (!formatos.has(casas)) formatos.set(casas, new Intl.NumberFormat("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: 0 }));
  return formatos.get(casas)!.format(v);
}

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const reais = (v: number | string) => moeda.format(Number(v));
/** Instante a partir de dia e hora no fuso do consultório. O Brasil não tem horário de verão desde 2019. */
export const instante = (dia: string, h: string) => new Date(`${dia}T${h}:00-03:00`);
export const zap = (tel: string, texto: string) => `https://wa.me/${tel}?text=${encodeURIComponent(texto)}`;
export const primeiroNome = (p: { nome: string; como_chamar?: string | null }) => p.como_chamar || p.nome.split(" ")[0]!;

export type Funcao = "nutricionista" | "secretaria" | "estagiaria";
export const NOME_FUNCAO: Record<Funcao, string> = { nutricionista: "Nutricionista", secretaria: "Secretária", estagiaria: "Estagiária" };
export const maiuscula = (t: string) => t.replace(/^./, (l) => l.toUpperCase());
export const idadeTexto = (p: { idade: number | null; meses?: number | null }) => (p.idade === null ? "Idade não informada" : p.idade < 2 && p.meses != null ? `${p.meses} meses` : `${p.idade} anos`);
export function cpfValido(n: string) {
  if (!/^\d{11}$/.test(n) || /^(\d)\1+$/.test(n)) return false;
  const digito = (t: number) => { let s = 0; for (let i = 0; i < t; i++) s += Number(n[i]) * (t + 1 - i); return ((s * 10) % 11) % 10; };
  return digito(9) === Number(n[9]) && digito(10) === Number(n[10]);
}
export const cpfBR = (n: string) => n.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
export const iniciaisDe = (nome: string) => { const p = nome.trim().split(/\s+/); return ((p[0]?.[0] ?? "") + (p.length > 1 ? p.at(-1)![0] : "")).toUpperCase(); };
