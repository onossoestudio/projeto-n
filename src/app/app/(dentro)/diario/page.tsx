import { Camera } from "lucide-react";
import Link from "next/link";
import { Vazia } from "@/componentes/Cabeca";
import { NovoRegistro } from "@/componentes/paciente/NovoRegistro";
import { Registro, type LinhaDiario } from "@/componentes/paciente/Registro";
import { CATEGORIA, partesDoPlano, type Categoria } from "@/nucleo/paciente";
import { doPaciente, entregue, inicio, planosDe } from "@/servidor/paciente";
export const metadata = { title: "Diário" };
const POR = 20;
export default async function P({ searchParams }: { searchParams: Promise<{ tipo?: string; antes?: string }> }) {
  const q = await searchParams, tipo = q.tipo && Object.hasOwn(CATEGORIA, q.tipo) ? (q.tipo as Categoria) : null, antes = q.antes && !Number.isNaN(Date.parse(q.antes)) ? q.antes : null, i = await inicio();
  const d = await doPaciente(async (tx) => { const { hoje } = await planosDe(tx), c = hoje && (await entregue(tx, hoje.id)); return { refeicoes: c?.folha ? partesDoPlano(c.folha.blocos, c.refeicoes, false).refeicoes.map((r) => r.nome) : [], l: (await tx.query<LinhaDiario>("select * from app.pac_diario($1, $2, $3)", [antes, tipo, POR + 1])).rows }; });
  const l = d.l.slice(0, POR), base = tipo ? `tipo=${tipo}&` : "";
  return <><header className="linha pac-ola"><h1>Diário</h1><NovoRegistro refeicoes={d.refeicoes} /></header>
    <div className="alternar largo rola" role="group" aria-label="Filtrar"><Link href="/app/diario" aria-current={!tipo ? "true" : undefined}>Tudo</Link>{(Object.keys(CATEGORIA) as Categoria[]).map((k) => <Link key={k} href={`/app/diario?tipo=${k}`} aria-current={tipo === k ? "true" : undefined}>{CATEGORIA[k]}</Link>)}</div>
    {l.length ? <ul className="pilha">{l.map((r) => <Registro key={r.id} r={r} profissional={i.profissional} />)}</ul> : <section className="cartela"><Vazia icone={<Camera size={24} />} titulo="Nada por aqui ainda">Registre refeições, exercícios ou como você está. {i.profissional} vê e responde por aqui.</Vazia></section>}
    {d.l.length > POR && <p><Link className="botao discreto" href={`/app/diario?${base}antes=${encodeURIComponent(l.at(-1)!.quando.toISOString())}`}>Ver mais antigos</Link></p>}
    <p className="suave pequeno">O diário não é canal de urgência. Se estiver passando mal, procure atendimento.</p></>;
}
