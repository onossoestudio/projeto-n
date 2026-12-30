import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { SITUACAO, TIPO, diaCurto, hora } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { ConsultaMarcada, marcadas, type ConsultaDoPaciente } from "@/componentes/paciente/Consulta";
import { doPaciente, inicio } from "@/servidor/paciente";
export const metadata = { title: "Agendamento" };
export default async function P() {
  const l = await doPaciente(async (tx) => (await tx.query<ConsultaDoPaciente>("select * from app.pac_consultas()")).rows), i = await inicio();
  const vem = marcadas(l), foi = l.filter((c) => !vem.includes(c));
  return <><Cabeca titulo="Agendamento" voltar={["/app/comunicacao", "Voltar para a comunicação"]} />
    {vem.map((c) => <ConsultaMarcada key={c.id} c={c} />)}
    {!vem.length && <section className="cartela"><Vazia icone={<CalendarDays size={24} />} titulo="Nenhuma consulta marcada" acoes={i.agendar && <Link className="botao" href={`/p/${i.agendar}`}>Pedir um horário</Link>}>Quando houver uma, o dia e a hora aparecem aqui.</Vazia></section>}
    {vem.length > 0 && <p className="suave">Para mudar o horário, fale com o consultório{i.contato ? `: ${i.contato}` : ""}.{i.agendar && <> Você também pode <Link href={`/p/${i.agendar}`}>pedir outro horário</Link>.</>}</p>}
    {foi.length > 0 && <section className="cartela"><h2>Anteriores</h2><ul className="lista">{foi.map((c) => <li key={c.id} className="linha"><div><span className="nome">{diaCurto(c.inicio)}, {hora(c.inicio)}</span><p className="suave">{TIPO[c.tipo]}</p></div><span className={`situacao ${c.situacao}`}>{SITUACAO[c.situacao]}</span></li>)}</ul></section>}</>;
}
