import { CalendarDays } from "lucide-react";
import { notFound } from "next/navigation";
import { dataISO } from "@/comum";
import { BotaoAgendar, EditarConsulta } from "@/componentes/Agenda";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { SQL_AVULSOS, type Avulso } from "@/nucleo/servicos";
import { Consulta, SQL_CONSULTAS, type LinhaConsulta } from "@/componentes/Consulta";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Agenda do paciente" };
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p, funcao, pode, le } = await ficha(id);
  if (!le) notFound();
  const { l, avulsos } = await dados(async (tx) => ({ avulsos: (await tx.query<Avulso>(SQL_AVULSOS)).rows, l: (await tx.query<LinhaConsulta>(`${SQL_CONSULTAS} where c.paciente_id = $1 order by c.inicio desc limit 100`, [id])).rows }));
  const agora = new Date(), proximas = l.filter((c) => c.fim >= agora && c.situacao !== "cancelada").reverse(), antes = l.filter((c) => !proximas.includes(c)), edita = pode("agenda"), marcar = edita && !p.arquivado_em && <BotaoAgendar avulsos={avulsos} pessoa={{ id, nome: p.nome }} hoje={dataISO(new Date())} />;
  const lista = (cs: LinhaConsulta[], aberta: boolean) => <ul className="lista">{cs.map((c) => <li key={c.id}><Consulta c={c} funcao={funcao} pode={edita} />{aberta && edita && <EditarConsulta avulsos={avulsos} c={c} funcao={funcao} pode={edita} botao="Remarcar ou editar" />}</li>)}</ul>;
  return <><Cabeca sobre="Agenda" titulo={p.nome}>{l.length > 0 && marcar}</Cabeca>
    {l.length ? <div className="pilha"><section className="cartela"><h2>Próximas</h2>{proximas.length ? lista(proximas, true) : <p className="vazio">Nenhum horário marcado.</p>}</section>{antes.length > 0 && <section className="cartela"><h2>Anteriores</h2>{lista(antes, false)}</section>}</div>
      : <section className="cartela"><Vazia icone={<CalendarDays size={24} />} titulo="Nenhum horário marcado" acoes={marcar}>Os horários desta pessoa aparecem aqui e na agenda.</Vazia></section>}</>;
}
