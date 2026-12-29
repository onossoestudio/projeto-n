import { ListChecks } from "lucide-react";
import Link from "next/link";
import { diaCurto, hora } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { emTexto, type Pergunta, type Respostas } from "@/nucleo/formulario";
import { doPaciente, inicio } from "@/servidor/paciente";
export const metadata = { title: "Perguntas" };
type E = { id: string; titulo: string; criado_em: Date; vence_em: Date; respondido_em: Date | null; perguntas: Pergunta[]; respostas: Respostas | null };
export default async function P() {
  const l = await doPaciente(async (tx) => (await tx.query<E>("select * from app.pac_envios()")).rows), i = await inicio(), abertos = l.filter((e) => !e.respondido_em), feitos = l.filter((e) => e.respondido_em);
  return <><Cabeca titulo="Perguntas" voltar={["/app/mais", "Voltar"]} />
    {abertos.length > 0 && <ul className="pilha">{abertos.map((e) => <li key={e.id}><Link className="cartela faixa" href={`/app/monitoramento/${e.id}`}><span><b>{e.titulo}</b><span className="suave">Responda até {diaCurto(e.vence_em)}, às {hora(e.vence_em)}</span></span></Link></li>)}</ul>}
    {!abertos.length && <section className="cartela"><Vazia icone={<ListChecks size={24} />} titulo="Tudo respondido">Quando {i.profissional} enviar perguntas novas, elas aparecem aqui.</Vazia></section>}
    {feitos.length > 0 && <section className="cartela"><h2>Já respondidas</h2>{feitos.map((e) => <details key={e.id} className="recolhe interno"><summary><span>{e.titulo}</span><span className="suave">{diaCurto(e.respondido_em!)}</span></summary><dl>{e.perguntas.filter((p) => p.tipo !== "titulo").map((p) => <div key={p.id}><dt>{p.texto}</dt><dd className="quebra">{emTexto(e.respostas?.[p.id])}</dd></div>)}</dl></details>)}</section>}</>;
}
