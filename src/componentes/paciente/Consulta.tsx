import { diaLongo, hora, maiuscula, MODALIDADE, TIPO } from "@/comum";
import { EntrarNaChamada } from "./EntrarNaChamada";
export type ConsultaDoPaciente = { id: string; inicio: Date; fim: Date; tipo: string; modalidade: string; situacao: string; link: string | null };
export const marcadas = (l: ConsultaDoPaciente[]) => l.filter((c) => c.fim.getTime() + 36e5 > Date.now() && ["agendada", "confirmada"].includes(c.situacao)).reverse();
/** Consulta marcada. A online traz a porta de entrada: o link de fora, se houver, ou a sala do próprio app. */
export function ConsultaMarcada({ c }: { c: ConsultaDoPaciente }) {
  const aberta = c.inicio.getTime() - 18e5 <= Date.now();
  return <section className="cartela"><p className="sobre">{TIPO[c.tipo]}, {MODALIDADE[c.modalidade]!.toLowerCase()}</p><h2>{maiuscula(diaLongo(c.inicio))}, às {hora(c.inicio)}</h2>
    {c.modalidade === "online" && (c.link ? <p className="acoes"><a className="botao" href={c.link} target="_blank" rel="noreferrer">Entrar na chamada</a></p> : aberta ? <EntrarNaChamada consulta={c.id} /> : <p className="suave">A chamada abre aqui 30 minutos antes.</p>)}</section>;
}
