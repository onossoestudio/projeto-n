import { FlaskConical } from "lucide-react";
import Link from "next/link";
import { dataBR } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { UmExame } from "@/componentes/paciente/UmExame";
import { doPaciente, entregue, entregues, inicio, type Conteudo } from "@/servidor/paciente";
export const metadata = { title: "Exames" };
export default async function P() {
  const i = await inicio(), l = await doPaciente(async (tx) => { const r: Conteudo[] = []; for (const e of (await entregues(tx, ["exame"])).slice(0, 24)) { const c = await entregue(tx, e.id); if (c?.data) r.push(c); } return r.sort((a, b) => b.data!.localeCompare(a.data!)); });
  const m = new Map<string, { data: string; valor: number }[]>();
  // Unidade diferente não entra na mesma linha: o número não seria comparável.
  for (const c of [...l].reverse()) for (const r of c.resultados ?? []) if (r.valor !== null) { const k = r.unidade ? `${r.nome} (${r.unidade})` : r.nome; m.set(k, [...(m.get(k) ?? []), { data: c.data!, valor: r.valor }]); }
  const series = [...m].filter(([, p]) => p.length > 1).map(([nome, pontos]) => ({ nome, pontos })).sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
  return <><Cabeca titulo="Exames" voltar={["/app/acompanhamento", "Voltar para o acompanhamento"]} />
    {l.length ? <><ul className="pilha">{l.map((c) => <li key={c.id}><Link className="cartela faixa" href={`/app/entrega/${c.id}`}><span><b>{dataBR(c.data!)}</b><span className="suave">{c.resultados?.length === 1 ? "1 resultado" : `${c.resultados?.length ?? 0} resultados`}</span></span></Link></li>)}</ul>{series.length > 0 && <UmExame series={series} />}</>
      : <section className="cartela"><Vazia icone={<FlaskConical size={24} />} titulo="Nenhum exame liberado">Quando {i.profissional} liberar um resultado, ele aparece aqui.</Vazia></section>}</>;
}
