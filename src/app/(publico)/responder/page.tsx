"use client";
import { useState } from "react";
import { Assinatura, ComCodigo } from "@/componentes/ComCodigo";
import { CampoPergunta } from "@/componentes/EditorRespostas";
import { pedeAtencao } from "@/nucleo/questionarios";
import type { Respostas } from "@/nucleo/formulario";
import type { Estado } from "@/servidor/acao";
import { abrirLink, responderPreConsulta, type PreConsulta } from "@/servidor/acoes-publicas";
const abrir = (c: string) => abrirLink<PreConsulta>(c, "pre_consulta");
export default function P() { return <ComCodigo abrir={abrir}>{(d, c) => <Tela d={d} c={c} />}</ComCodigo>; }
function Tela({ d, c }: { d: PreConsulta; c: string }) {
  const [r, setR] = useState<Respostas>({}), [e, setE] = useState<Estado>({}), [indo, setIndo] = useState(false);
  if (e.ok || d.usado) return <div><h1>{e.ok ? "Respostas enviadas" : "Você já respondeu"}</h1><p className="suave">{d.profissional} vai ler antes da consulta. Pode fechar esta página.</p>{pedeAtencao(r) && <p className="aviso">Se você está pensando em se machucar, não fique só. Ligue para o CVV, 188, de graça e a qualquer hora. Em perigo imediato, ligue para o SAMU, 192.</p>}</div>;
  return <><div><h1>Olá, {d.paciente}</h1><p className="suave">Estas respostas ajudam a preparar sua consulta. Só a nutricionista e quem ela autoriza na equipe leem.</p><Assinatura d={d} /></div>
    <div className="campos">{(d.perguntas ?? []).map((p) => <CampoPergunta key={p.id} p={p} valor={r[p.id]} mudar={(v) => setR((a) => ({ ...a, [p.id]: v }))} />)}</div>
    {e.erro && <p className="aviso erro" role="alert">{e.erro}</p>}
    <p><button className="botao" disabled={indo} onClick={async () => { setIndo(true); setE(await responderPreConsulta(c, r)); setIndo(false); }}>{indo ? "Enviando…" : "Enviar respostas"}</button></p>
    <p className="suave pequeno">O link serve para um envio. Se estiver passando mal, procure atendimento de urgência em vez de escrever aqui.</p></>;
}
