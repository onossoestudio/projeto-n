import { Camera } from "lucide-react";
import Link from "next/link";
import { FUSO, dataISO, diaLongo } from "@/comum";
import { Vazia } from "@/componentes/Cabeca";
import { BotaoRegistrar } from "@/componentes/paciente/Registrar";
import { Registro, type LinhaDiario } from "@/componentes/paciente/Registro";
import { porDia } from "@/nucleo/diario";
import { CATEGORIA, type Categoria } from "@/nucleo/paciente";
import { doPaciente, inicio } from "@/servidor/paciente";
export const metadata = { title: "Diário" };
const POR = 20, semana = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "short" });
const curto = (d: Date) => { const s = semana.format(d).replace(".", ""); return `${s[0]!.toUpperCase()}${s.slice(1, 3)}.`; };
export default async function P({ searchParams }: { searchParams: Promise<{ tipo?: string; antes?: string }> }) {
  const q = await searchParams, tipo = q.tipo && Object.hasOwn(CATEGORIA, q.tipo) ? (q.tipo as Categoria) : null, antes = q.antes && !Number.isNaN(Date.parse(q.antes)) ? q.antes : null, i = await inicio();
  const d = await doPaciente(async (tx) => (await tx.query<LinhaDiario>("select * from app.pac_diario($1, $2, $3)", [antes, tipo, POR + 1])).rows);
  const l = d.slice(0, POR), base = tipo ? `tipo=${tipo}&` : "";
  return <><header className="linha pac-ola"><h1>Diário</h1><BotaoRegistrar /></header>
    <div className="alternar largo rola" role="group" aria-label="Filtrar"><Link href="/app/diario" aria-current={!tipo ? "true" : undefined}>Tudo</Link>{(Object.keys(CATEGORIA) as Categoria[]).map((k) => <Link key={k} href={`/app/diario?tipo=${k}`} aria-current={tipo === k ? "true" : undefined}>{CATEGORIA[k]}</Link>)}</div>
    {l.length ? porDia(l, dataISO).map(([dia, rs]) => <section key={dia} className="dia"><h2 className="dia-marca" aria-label={diaLongo(rs[0]!.quando)}><b aria-hidden>{Number(dia.slice(8))}</b><span aria-hidden>{curto(rs[0]!.quando)}</span></h2><ul>{rs.map((r) => <Registro key={r.id} r={r} profissional={i.profissional} />)}</ul></section>)
      : <section className="cartela"><Vazia icone={<Camera size={24} />} titulo="Nada por aqui ainda">Registre refeições, exercícios ou como você está. {i.profissional} vê e responde por aqui.</Vazia></section>}
    {d.length > POR && <p><Link className="botao discreto" href={`/app/diario?${base}antes=${encodeURIComponent(l.at(-1)!.quando.toISOString())}`}>Ver mais antigos</Link></p>}
    <p className="suave pequeno">O diário não é canal de urgência. Se estiver passando mal, procure atendimento.</p></>;
}
