import { dataISO, instante, somarDias } from "@/comum";
export type Turno = { dia: number; de: string; ate: string };
export type Periodo = { inicio: Date; fim: Date };
/** Horários que cabem no atendimento, fora do que está ocupado e da antecedência mínima. */
export function horariosLivres(turnos: Turno[], duracao: number, ocupado: Periodo[], antecedenciaHoras: number, agora: Date, dias = 21): Record<string, string[]> {
  const saida: Record<string, string[]> = {}, minimo = agora.getTime() + antecedenciaHoras * 36e5, hoje = dataISO(agora);
  for (let i = 0; i <= dias; i++) {
    const dia = somarDias(hoje, i), semana = new Date(`${dia}T12:00Z`).getUTCDay(), livres: string[] = [];
    for (const t of turnos.filter((t) => t.dia === semana)) {
      const fimTurno = instante(dia, t.ate).getTime();
      for (let x = instante(dia, t.de).getTime(); x + duracao * 6e4 <= fimTurno; x += duracao * 6e4) {
        const fim = x + duracao * 6e4;
        if (x >= minimo && !ocupado.some((o) => o.inicio.getTime() < fim && o.fim.getTime() > x)) livres.push(new Date(x - 3 * 36e5).toISOString().slice(11, 16));
      }
    }
    if (livres.length) saida[dia] = [...new Set(livres)].sort();
  }
  return saida;
}
const utc = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const texto = (t: string) => t.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => `\\${c}`);
export function paraICS(nome: string, itens: { id: string; inicio: Date; fim: Date; titulo: string; situacao: string; atualizado: Date }[]) {
  const l = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nutri App//Agenda//PT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${texto(nome)}`];
  // O final do UID guarda o nome antigo de propósito: se mudasse, as agendas que já assinam o endereço mostrariam cada consulta duas vezes.
  for (const i of itens) l.push("BEGIN:VEVENT", `UID:${i.id}@projeto-n`, `DTSTAMP:${utc(i.atualizado)}`, `DTSTART:${utc(i.inicio)}`, `DTEND:${utc(i.fim)}`, `SUMMARY:${texto(i.titulo)}`, `STATUS:${i.situacao === "agendada" ? "TENTATIVE" : "CONFIRMED"}`, "END:VEVENT");
  // Linhas longas são quebradas, como pede o formato.
  return [...l, "END:VCALENDAR", ""].map((x) => x.replace(/(.{60})(?=.)/gu, "$1\r\n ")).join("\r\n");
}
/** Lê só início, fim e identificador. Título e descrição da agenda pessoal são ignorados de propósito. */
export function lerICS(t: string, de: Date, ate: Date): { uid: string; inicio: Date; fim: Date }[] {
  const saida: { uid: string; inicio: Date; fim: Date }[] = [];
  const data = (chave: string, v: string): Date | null => {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(v.trim());
    if (!m) return null;
    const [, a, me, d, h = "00", mi = "00", , z] = m;
    return z ? new Date(`${a}-${me}-${d}T${h}:${mi}:00Z`) : instante(`${a}-${me}-${d}`, `${h}:${mi}`);
  };
  for (const bloco of t.replace(/\r?\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1)) {
    const c = new Map(bloco.split("END:VEVENT")[0]!.split(/\r?\n/).map((l) => { const i = l.indexOf(":"); return [l.slice(0, i).split(";")[0]!, [l.slice(0, i), l.slice(i + 1)]] as const; }));
    const inicio = c.get("DTSTART") && data(...(c.get("DTSTART") as [string, string])), fim = c.get("DTEND") && data(...(c.get("DTEND") as [string, string])), uid = c.get("UID")?.[1];
    if (!inicio || !fim || !uid || c.get("STATUS")?.[1] === "CANCELLED" || c.get("TRANSP")?.[1] === "TRANSPARENT" || fim <= inicio) continue;
    // Repetição semanal ou diária é aberta aqui. Outras regras entram só na primeira data.
    const regra = c.get("RRULE")?.[1] ?? "", passo = /FREQ=DAILY/.test(regra) ? 1 : /FREQ=WEEKLY/.test(regra) ? 7 : 0, cada = passo * Number(/INTERVAL=(\d+)/.exec(regra)?.[1] ?? 1);
    const ultimo = /UNTIL=(\w+)/.exec(regra)?.[1], limite = Math.min(ate.getTime(), (ultimo ? data("", ultimo)?.getTime() : undefined) ?? Infinity), vezes = Number(/COUNT=(\d+)/.exec(regra)?.[1] ?? 1000);
    const ordem = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"], porDia = passo === 7 ? /BYDAY=([A-Z,]+)/.exec(regra)?.[1]?.split(",").map((x) => (ordem.indexOf(x) - new Date(inicio.getTime() - 3 * 36e5).getUTCDay() + 7) % 7).filter((x) => x >= 0).sort() ?? [0] : [0];
    let n = 0;
    for (let k = 0; k < 1000 && n < vezes; k++) {
      let passou = false;
      for (const desvio of porDia) {
        const x = inicio.getTime() + (k * cada + desvio) * 864e5;
        if (x > limite || n >= vezes) { passou = true; break; }
        n++;
        if (x + (fim.getTime() - inicio.getTime()) > de.getTime()) saida.push({ uid: uid.slice(0, 300), inicio: new Date(x), fim: new Date(x + fim.getTime() - inicio.getTime()) });
      }
      if (passou || !passo) break;
    }
  }
  return saida.slice(0, 2000);
}
