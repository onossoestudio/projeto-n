import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { MODALIDADE, SITUACAO, TIPO, diaCurto, diaLongo, hora, maiuscula } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { doPaciente, inicio } from "@/servidor/paciente";
export const metadata = { title: "Consultas" };
type C = { id: string; inicio: Date; fim: Date; tipo: string; modalidade: string; situacao: string; link: string | null };
export default async function P() {
  const l = await doPaciente(async (tx) => (await tx.query<C>("select * from app.pac_consultas()")).rows), i = await inicio(), t = Date.now();
  const vem = l.filter((c) => c.fim.getTime() > t && ["agendada", "confirmada"].includes(c.situacao)).reverse(), foi = l.filter((c) => !vem.includes(c));
  return <><Cabeca titulo="Consultas" voltar={["/app/mais", "Voltar"]} />
    {vem.map((c) => <section key={c.id} className="cartela"><p className="sobre">{TIPO[c.tipo]}, {MODALIDADE[c.modalidade]!.toLowerCase()}</p><h2>{maiuscula(diaLongo(c.inicio))}, às {hora(c.inicio)}</h2>{c.modalidade === "online" && (c.link ? <p className="acoes"><a className="botao" href={c.link} target="_blank" rel="noreferrer">Entrar na chamada</a></p> : <p className="suave">O link da chamada vem do consultório perto da hora.</p>)}</section>)}
    {!vem.length && <section className="cartela"><Vazia icone={<CalendarDays size={22} />} titulo="Nenhuma consulta marcada" acoes={i.agendar && <Link className="botao" href={`/p/${i.agendar}`}>Pedir um horário</Link>}>Quando houver uma, o dia e a hora aparecem aqui.</Vazia></section>}
    {vem.length > 0 && <p className="suave">Para mudar o horário, fale com o consultório{i.contato ? `: ${i.contato}` : ""}.{i.agendar && <> Você também pode <Link href={`/p/${i.agendar}`}>pedir outro horário</Link>.</>}</p>}
    {foi.length > 0 && <section className="cartela"><h2>Anteriores</h2><ul className="lista">{foi.map((c) => <li key={c.id} className="linha"><div><span className="nome">{diaCurto(c.inicio)}, {hora(c.inicio)}</span><p className="suave">{TIPO[c.tipo]}</p></div><span className={`situacao ${c.situacao}`}>{SITUACAO[c.situacao]}</span></li>)}</ul></section>}</>;
}
