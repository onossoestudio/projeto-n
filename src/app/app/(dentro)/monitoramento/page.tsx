import { ListChecks } from "lucide-react";
import Link from "next/link";
import { diaCurto, hora } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { EvolucaoRespostas } from "@/componentes/EvolucaoRespostas";
import { linhasDe } from "@/nucleo/checkin";
import { respostaEmTexto, type Pergunta, type Respostas } from "@/nucleo/formulario";
import { doPaciente, inicio } from "@/servidor/paciente";
export const metadata = { title: "Questionários" };
type E = { id: string; titulo: string; criado_em: Date; vence_em: Date; respondido_em: Date | null; perguntas: Pergunta[]; respostas: Respostas | null };
export default async function P() {
  const { l, previas } = await doPaciente(async (tx) => ({ l: (await tx.query<E>("select * from app.pac_envios()")).rows, previas: (await tx.query<Pick<E, "id" | "titulo" | "vence_em">>("select id, titulo, vence_em from app.pac_previas()")).rows })), i = await inicio(), abertos = [...previas.map((e) => ({ ...e, previa: true })), ...l.filter((e) => !e.respondido_em).map((e) => ({ ...e, previa: false }))], feitos = l.filter((e) => e.respondido_em), linhas = linhasDe(l, i.sem_peso);
  return <><Cabeca titulo="Questionários" voltar={["/app/comunicacao", "Voltar para a comunicação"]} />
    {abertos.length > 0 && <ul className="pilha">{abertos.map((e) => <li key={e.id}><Link className="cartela faixa" href={`/app/monitoramento/${e.id}`}><span><b>{e.titulo}</b><span className="suave">{e.previa && "Antes da consulta. "}Responda até {diaCurto(e.vence_em)}, às {hora(e.vence_em)}</span></span></Link></li>)}</ul>}
    {!abertos.length && <section className="cartela"><Vazia icone={<ListChecks size={24} />} titulo="Tudo respondido">Quando {i.profissional} enviar um questionário novo, ele aparece aqui.</Vazia></section>}
    {linhas.length > 0 && <section className="cartela"><h2>Sua evolução</h2><EvolucaoRespostas linhas={linhas} /></section>}
    {feitos.length > 0 && <section className="cartela"><h2>Já respondidas</h2>{feitos.map((e) => <details key={e.id} className="recolhe interno"><summary><span>{e.titulo}</span><span className="suave">{diaCurto(e.respondido_em!)}</span></summary><dl>{e.perguntas.filter((p) => p.tipo !== "titulo").map((p) => <div key={p.id}><dt>{p.texto}</dt><dd className="quebra">{respostaEmTexto(p, e.respostas)}</dd></div>)}</dl></details>)}</section>}</>;
}
