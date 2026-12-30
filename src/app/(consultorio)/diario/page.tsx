import { Camera } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { Mural } from "@/componentes/Diario";
import { CATEGORIA } from "@/nucleo/paciente";
import { dados } from "@/servidor/contexto";
import { permite } from "@/nucleo/equipe";
import { feed } from "@/servidor/espaco";
export const metadata = { title: "Diário" };
const POR = 24;
export default async function P({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams, tipo = q.tipo && Object.hasOwn(CATEGORIA, q.tipo) ? q.tipo : null, paciente = z.uuid().safeParse(q.paciente).data ?? null, abertos = q.ver === "abertos", antes = q.antes && !Number.isNaN(Date.parse(q.antes)) ? q.antes : null;
  const d = await dados(async (tx, quem) => !permite(quem, "diario") ? null : { nutri: quem.funcao === "nutricionista", l: await feed(tx, { paciente, categoria: tipo, abertos, antes, limite: POR + 1 }),
    pessoas: (await tx.query<{ id: string; nome: string }>("select p.id, p.nome from app.paciente p where exists (select 1 from app.registro_diario r where r.paciente_id = p.id and r.categoria <> 'agua') order by lower(p.nome)")).rows });
  if (!d) notFound();
  const url = (m: Record<string, string | null>) => { const s = new URLSearchParams(); for (const [k, v] of Object.entries({ tipo, paciente, ver: abertos ? "abertos" : null, ...m })) if (v) s.set(k, v); return `/diario?${s}`; }, l = d.l.slice(0, POR);
  return <><Cabeca titulo="Diário" nota="O que os pacientes registraram no aplicativo." />
    <div className="ferramentas filtros-diario"><div className="alternar" role="group" aria-label="Situação"><Link href={url({ ver: null })} aria-current={!abertos ? "true" : undefined}>Todos</Link><Link href={url({ ver: "abertos" })} aria-current={abertos ? "true" : undefined}>Sem resposta</Link></div>
      <div className="alternar" role="group" aria-label="Tipo"><Link href={url({ tipo: null })} aria-current={!tipo ? "true" : undefined}>Tudo</Link>{Object.entries(CATEGORIA).map(([k, n]) => <Link key={k} href={url({ tipo: k })} aria-current={tipo === k ? "true" : undefined}>{n}</Link>)}</div>
      {d.pessoas.length > 0 && <form className="acoes" action="/diario">{tipo && <input type="hidden" name="tipo" value={tipo} />}{abertos && <input type="hidden" name="ver" value="abertos" />}<select name="paciente" aria-label="Paciente" defaultValue={paciente ?? ""}><option value="">Todos os pacientes</option>{d.pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select><button className="botao discreto">Filtrar</button></form>}</div>
    {l.length ? <Mural lista={l} nutri={d.nutri} comNome /> : <section className="cartela"><Vazia icone={<Camera size={24} />} titulo={abertos ? "Tudo respondido" : "Nenhum registro"}>Fotos de refeições, exercícios e comentários dos pacientes aparecem aqui.</Vazia></section>}
    {d.l.length > POR && <p><Link className="botao discreto" href={url({ antes: l.at(-1)!.quando.toISOString() })}>Ver mais antigos</Link></p>}</>;
}
