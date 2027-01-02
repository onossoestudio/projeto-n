import { redirect } from "next/navigation";
import { Cabeca } from "@/componentes/Cabeca";
import { Responder } from "@/componentes/paciente/Responder";
import { semNotas } from "@/nucleo/checkin";
import type { Pergunta } from "@/nucleo/formulario";
import { doPaciente, inicio } from "@/servidor/paciente";
export const metadata = { title: "Questionário" };
type Q = { id: string; titulo: string; perguntas: Pergunta[]; respondido_em: Date | null };
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, i = await inicio();
  const { e, previa } = await doPaciente(async (tx) => {
    const p = (await tx.query<Q>("select id, titulo, perguntas, null respondido_em from app.pac_previas()")).rows.find((x) => x.id === id);
    return { previa: !!p, e: p ?? (await tx.query<Q>("select * from app.pac_envios()")).rows.find((x) => x.id === id) };
  });
  if (!e) redirect("/app/monitoramento");
  return <><Cabeca titulo={e.titulo} voltar={["/app/monitoramento", "Voltar para os questionários"]} />{e.respondido_em ? <section className="cartela"><h2>Respostas enviadas</h2><p className="suave">{i.profissional} vai ler antes do próximo contato.</p></section> : <Responder previa={previa} id={e.id} perguntas={semNotas(e.perguntas)} profissional={i.profissional} />}</>;
}
