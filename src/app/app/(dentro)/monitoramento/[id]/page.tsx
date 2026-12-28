import { redirect } from "next/navigation";
import { Cabeca } from "@/componentes/Cabeca";
import { Responder } from "@/componentes/paciente/Responder";
import type { Pergunta } from "@/nucleo/formulario";
import { doPaciente, inicio } from "@/servidor/paciente";
export const metadata = { title: "Perguntas" };
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, i = await inicio();
  const e = await doPaciente(async (tx) => (await tx.query<{ id: string; titulo: string; perguntas: Pergunta[]; respondido_em: Date | null }>("select * from app.pac_envios()")).rows.find((x) => x.id === id));
  if (!e) redirect("/app/monitoramento");
  return <><Cabeca titulo={e.titulo} voltar={["/app/monitoramento", "Voltar para as perguntas"]} />{e.respondido_em ? <section className="cartela"><h2>Respostas enviadas</h2><p className="suave">{i.profissional} vai ler antes do próximo contato.</p></section> : <Responder id={e.id} perguntas={e.perguntas} profissional={i.profissional} />}</>;
}
