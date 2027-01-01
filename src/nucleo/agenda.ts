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
  const data = (v: string): Date | null => {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(v.trim());
    if (!m) return null;
    const [, a, me, d, h = "00", mi = "00", , z] = m;
    return z ? new Date(`${a}-${me}-${d}T${h}:${mi}:00Z`) : instante(`${a}-${me}-${d}`, `${h}:${mi}`);
  };
  const DIA = 864e5, ordem = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  /** Datas que foram tiradas de uma série, ou remarcadas à parte: nelas a repetição não vale. */
  const fora = new Map<string, Set<number>>(), tirar = (uid: string, d: Date | null) => { if (d) fora.set(uid, (fora.get(uid) ?? new Set()).add(d.getTime())); };
  const blocos = t.replace(/\r?\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1).map((b) => {
    const ls = b.split("END:VEVENT")[0]!.split(/\r?\n/).map((l) => { const x = l.indexOf(":"); return [l.slice(0, x).split(";")[0]!, l.slice(x + 1)] as const; }), c = new Map(ls), uid = c.get("UID") ?? "";
    for (const [k, v] of ls) if (k === "EXDATE") for (const x of v.split(",")) tirar(uid, data(x));
    if (c.has("RECURRENCE-ID")) tirar(uid, data(c.get("RECURRENCE-ID")!));
    return c;
  });
  for (const c of blocos) {
    const inicio = data(c.get("DTSTART") ?? ""), fim = data(c.get("DTEND") ?? ""), uid = c.get("UID");
    if (!inicio || !fim || !uid || c.get("STATUS") === "CANCELLED" || c.get("TRANSP") === "TRANSPARENT" || fim <= inicio) continue;
    const dura = fim.getTime() - inicio.getTime(), t0 = inicio.getTime(), regra = c.get("RRULE") ?? "", parte = (n: string) => new RegExp(`(?:^|;)${n}=([^;]+)`).exec(regra)?.[1];
    const por = c.has("RECURRENCE-ID") ? undefined : parte("FREQ"), cada = Math.max(1, Number(parte("INTERVAL") ?? 1) || 1), vezes = Number(parte("COUNT") ?? Infinity);
    const limite = Math.min(ate.getTime(), data(parte("UNTIL") ?? "")?.getTime() ?? Infinity), tiradas = c.has("RECURRENCE-ID") ? undefined : fora.get(uid);
    const local = new Date(t0 - 3 * 36e5), semana = local.getUTCDay(), dias = (parte("BYDAY") ?? "").split(",").filter(Boolean);
    /** As datas da volta número k, em ordem. */
    const volta = (k: number): number[] => {
      if (por === "DAILY") return [t0 + k * cada * DIA];
      // A semana começa na segunda, como no padrão: de duas em duas semanas, segunda e quarta caem na mesma semana.
      if (por === "WEEKLY") return (dias.length ? dias.map((d) => ordem.indexOf(d)).filter((d) => d >= 0) : [semana]).map((d) => ((d + 6) % 7) - ((semana + 6) % 7)).sort((a, b) => a - b).map((d) => t0 + (k * cada * 7 + d) * DIA);
      const mes = local.getUTCMonth() + (por === "YEARLY" ? 12 : 1) * k * cada, primeiro = new Date(Date.UTC(local.getUTCFullYear(), mes, 1)), ultimo = new Date(Date.UTC(local.getUTCFullYear(), mes + 1, 0)).getUTCDate(), hora = (t0 - 3 * 36e5) % DIA;
      const nd = por === "MONTHLY" ? /^(-?\d)([A-Z]{2})$/.exec(dias[0] ?? "") : null;
      const dia = !nd ? Number(parte("BYMONTHDAY") ?? local.getUTCDate()) : Number(nd[1]) > 0 ? 1 + ((ordem.indexOf(nd[2]!) - primeiro.getUTCDay() + 7) % 7) + (Number(nd[1]) - 1) * 7
        : ultimo - ((new Date(primeiro.getTime() + (ultimo - 1) * DIA).getUTCDay() - ordem.indexOf(nd[2]!) + 7) % 7);
      // Dia 31 não existe em todo mês: nesse mês não há compromisso. Dia -1 é o último.
      const certo = dia < 0 ? ultimo + 1 + dia : dia;
      return certo >= 1 && certo <= ultimo ? [primeiro.getTime() + (certo - 1) * DIA + hora + 3 * 36e5] : [];
    };
    const repete = por === "DAILY" || por === "WEEKLY" || por === "MONTHLY" || por === "YEARLY";
    // Série antiga e sem contagem começa a ser aberta perto do período pedido, e não de anos atrás.
    const tamanho = { DAILY: 1, WEEKLY: 7, MONTHLY: 31, YEARLY: 366 }[por ?? ""] ?? 1, pula = repete && vezes === Infinity ? Math.max(0, Math.floor((de.getTime() - t0 - dura) / (tamanho * cada * DIA)) - 1) : 0;
    let n = 0;
    for (let k = pula; k < pula + 5000 && n < vezes && saida.length < 2000; k++) {
      const ds = repete ? volta(k) : [t0];
      for (const x of ds) {
        if (x < t0 || x > limite || n >= vezes) continue;
        n++;
        if (x + dura > de.getTime() && !tiradas?.has(x)) saida.push({ uid: uid.slice(0, 300), inicio: new Date(x), fim: new Date(x + dura) });
      }
      if (!repete || t0 + k * cada * tamanho * 0.9 * DIA - 7 * DIA > limite) break;
    }
  }
  return saida.slice(0, 2000);
}
