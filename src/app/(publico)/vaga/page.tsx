"use client";
import { useState } from "react";
import { diaLongo, hora } from "@/comum";
import { ComCodigo } from "@/componentes/ComCodigo";
import type { Estado } from "@/servidor/acao";
import { abrirVaga, responderVaga, type Vaga } from "@/servidor/acoes-publicas";
export default function P() { return <ComCodigo abrir={abrirVaga}>{(d, c) => <Tela d={d} c={c} />}</ComCodigo>; }
function Tela({ d, c }: { d: Vaga; c: string }) {
  const [e, setE] = useState<Estado>({}), [indo, setIndo] = useState(false), inicio = new Date(d.inicio);
  const responder = async (sim: boolean) => { setIndo(true); setE(await responderVaga(c, sim)); setIndo(false); };
  return <><div><h1>Abriu um horário para você</h1><p className="suave">{d.consultorio}</p></div>
    <p><b>{diaLongo(inicio)}, das {hora(inicio)} às {hora(new Date(d.fim))}</b><br />Atendimento {d.modalidade}</p>
    {e.ok || e.erro ? <p className={`aviso ${e.erro ? "erro" : ""}`} role="status">{e.ok ?? e.erro}</p> : d.aceita ? <p className="aviso">Você já confirmou este horário.</p> : !d.aberta ? <p className="aviso">O prazo para responder acabou. Você continua na lista de espera.</p>
      : <><p className="suave">O horário fica guardado para você até {diaLongo(new Date(d.expira_em))}, {hora(new Date(d.expira_em))}.</p><p className="acoes"><button className="botao" disabled={indo} onClick={() => responder(true)}>Quero este horário</button><button className="botao discreto" disabled={indo} onClick={() => responder(false)}>Não posso</button></p></>}</>;
}
