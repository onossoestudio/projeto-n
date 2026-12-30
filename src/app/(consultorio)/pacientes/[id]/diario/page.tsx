import { Camera } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { num } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { Mural } from "@/componentes/Diario";
import { dados } from "@/servidor/contexto";
import { feed } from "@/servidor/espaco";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Diário" };
const POR = 24;
export default async function P({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ antes?: string }> }) {
  const { id } = await params, { antes } = await searchParams, { p, nutri, pode } = await ficha(id);
  if (!pode("diario")) notFound();
  const d = await dados(async (tx) => ({ l: await feed(tx, { paciente: id, antes: antes && !Number.isNaN(Date.parse(antes)) ? antes : null, limite: POR + 1 }), meta: (await tx.query<{ m: number | null }>("select meta_agua m from app.ajuste_app where paciente_id = $1", [id])).rows[0]?.m ?? null,
    agua: (await tx.query<{ dia: string; ml: number }>("select to_char((quando at time zone 'America/Sao_Paulo')::date, 'DD/MM') dia, sum(ml)::int ml from app.registro_diario where paciente_id = $1 and categoria = 'agua' and quando > now() - interval '7 days' group by (quando at time zone 'America/Sao_Paulo')::date order by (quando at time zone 'America/Sao_Paulo')::date desc", [id])).rows }));
  const l = d.l.slice(0, POR);
  return <><Cabeca sobre="Diário" titulo={p.nome} />
    {d.agua.length > 0 && <section className="cartela"><h2>Água, últimos 7 dias</h2><ul className="agua-dias">{d.agua.map((a) => <li key={a.dia}><span className="suave">{a.dia}</span><progress max={d.meta ?? Math.max(2000, ...d.agua.map((x) => x.ml))} value={a.ml} aria-label={`Água em ${a.dia}`} /><span className="numero">{num(a.ml, 0)} ml</span></li>)}</ul>{d.meta && <p className="suave pequeno">Meta de {num(d.meta, 0)} ml por dia.</p>}</section>}
    {l.length ? <Mural lista={l} nutri={nutri} /> : <section className="cartela"><Vazia icone={<Camera size={24} />} titulo="Nenhum registro ainda" acoes={nutri && <Link className="botao" href={`/pacientes/${id}/aplicativo`}>Ver acesso ao aplicativo</Link>}>O diário é preenchido pelo paciente no aplicativo.</Vazia></section>}
    {d.l.length > POR && <p><Link className="botao discreto" href={`?antes=${encodeURIComponent(l.at(-1)!.quando.toISOString())}`}>Ver mais antigos</Link></p>}</>;
}
