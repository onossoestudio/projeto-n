import { dataValida, somarDias } from "@/comum";
/** Avisa alguns dias antes do vencimento. Atrasado e já cobrado volta à lista depois de uma semana. */
export const ANTECEDENCIA = 4, REPETIR = 7;
/** Cobrança que pede ação hoje. Usa as tabelas app.lancamento l e app.paciente p, e $1 é o dia de hoje. */
export const SQL_A_COBRAR = `l.tipo = 'entrada' and l.pago_em is null and l.cancelado_em is null and not p.demonstracao and l.vencimento <= $1::date + ${ANTECEDENCIA}
  and (l.cobrado_em is null or (l.vencimento < $1::date and (l.cobrado_em <= l.vencimento or l.cobrado_em <= $1::date - ${REPETIR})))`;

export type Parcela = { valor: number; vencimento: string; entrada?: boolean };
/** Sábado e domingo passam para segunda. Feriado não entra na conta. */
export function diaUtil(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return d === 6 ? somarDias(iso, 2) : d === 0 ? somarDias(iso, 1) : iso;
}
/** Mesmo dia, n meses depois. Mês curto usa o último dia. */
export function somarMeses(iso: string, n: number) {
  const [a, m, d] = iso.split("-").map(Number) as [number, number, number], fim = new Date(Date.UTC(a, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(a, m - 1 + n, Math.min(d, fim), 12)).toISOString().slice(0, 10);
}
/** O primeiro vencimento fica como a pessoa escolheu. Os seguintes caem em dia útil. A última parcela recebe a diferença de centavos. */
export function montarParcelas(total: number, n: number, primeiro: string, entrada = 0): Parcela[] {
  const c = Math.round(total * 100), e = Math.round(entrada * 100), resto = c - e;
  if (!dataValida(primeiro) || !(c > 0) || !Number.isInteger(n) || n < 1 || n > 24 || !(e >= 0) || !(resto >= n)) return [];
  const cada = Math.floor(resto / n), quando = (i: number) => (i ? diaUtil(somarMeses(primeiro, i)) : primeiro);
  return [...(e ? [{ valor: e / 100, vencimento: primeiro, entrada: true }] : []),
    ...Array.from({ length: n }, (_, i) => ({ valor: (i === n - 1 ? resto - cada * (n - 1) : cada) / 100, vencimento: quando(i + (e ? 1 : 0)) }))];
}
