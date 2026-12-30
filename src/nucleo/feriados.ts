import { somarDias } from "@/comum";
/** Páscoa pelo cálculo de Meeus, válido para o calendário gregoriano. */
export function pascoa(ano: number) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return `${ano}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}
/** Feriados nacionais por lei federal. Zumbi e Consciência Negra: Lei 14.759, de 2023. */
const FIXOS: Record<string, string> = { "01-01": "Ano-Novo", "04-21": "Tiradentes", "05-01": "Dia do Trabalho", "09-07": "Independência", "10-12": "Nossa Senhora Aparecida", "11-02": "Finados", "11-15": "Proclamação da República", "11-20": "Consciência Negra", "12-25": "Natal" };
/** Sem expediente bancário, embora não sejam feriado por lei: Carnaval e Corpus Christi. */
const PONTES: [number, string][] = [[-48, "Carnaval"], [-47, "Carnaval"], [60, "Corpus Christi"]];
export type Feriado = { nome: string; lei: boolean };
export function feriado(iso: string): Feriado | null {
  const ano = Number(iso.slice(0, 4)), fixo = FIXOS[iso.slice(5)];
  if (fixo && (iso.slice(5) !== "11-20" || ano >= 2024)) return { nome: fixo, lei: true };
  const p = pascoa(ano);
  if (iso === somarDias(p, -2)) return { nome: "Sexta-feira Santa", lei: true };
  const ponte = PONTES.find(([n]) => iso === somarDias(p, n));
  return ponte ? { nome: ponte[1], lei: false } : null;
}
/** Fim de semana, feriado nacional e dia sem banco passam para o próximo dia útil. */
export function diaUtil(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return d === 0 || d === 6 || feriado(iso) ? diaUtil(somarDias(iso, 1)) : iso;
}
