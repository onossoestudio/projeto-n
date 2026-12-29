"use client";
import { ChevronRight, Mic, NotebookPen, Pause, PenLine, Play, Stethoscope, Video } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { iniciarAtendimento } from "@/servidor/acoes-ficha";
import { useGravacao } from "./Gravacao";
import { Janela } from "./Janela";
import { relogio } from "./useGravador";
export type DeHoje = { id: string; texto: string; online: boolean };
/** Botão no alto do menu da ficha. Durante a gravação, vira o cronômetro. */
export function Iniciar({ paciente, hoje, podeGravar, temAnamnese }: { paciente: { id: string; nome: string }; hoje: DeHoje[]; podeGravar: boolean; temAnamnese: boolean }) {
  const c = useGravacao()!, rotas = useRouter(), base = `/pacientes/${paciente.id}`;
  const [aberto, setAberto] = useState(false), [consulta, setConsulta] = useState<DeHoje | null | undefined>(undefined), [indo, setIndo] = useState(false), [erro, setErro] = useState("");
  if (c.dono?.id === paciente.id && c.g.estado !== "parado") return <button type="button" className="botao iniciar" onClick={c.g.estado === "gravando" ? c.g.pausar : c.g.seguir} title={c.g.estado === "gravando" ? "Pausar gravação" : "Continuar gravação"}>
    {c.g.estado === "gravando" ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}<span className="cronometro">{relogio(c.g.segundos)}</span></button>;
  const escolhida = hoje.length ? consulta : null, fechar = () => { setAberto(false); setConsulta(undefined); setErro(""); };
  async function abrir(gravar: boolean) {
    setIndo(true); setErro("");
    // O microfone vem antes: se a pessoa negar, nada é criado.
    if (gravar && !(await c.comecar(paciente))) { setIndo(false); setErro("Não foi possível usar o microfone. Veja se outra gravação está aberta e se o navegador liberou o acesso."); return; }
    const r = await iniciarAtendimento(paciente.id, escolhida?.id ?? null);
    setIndo(false);
    if (r.erro) { setErro(gravar ? `${r.erro} A gravação já começou: pare por aqui se não quiser continuar.` : r.erro); return; }
    fechar(); rotas.push(`${base}/prontuario/${r.id}`);
  }
  const passo = (Icone: typeof Mic, titulo: string, texto: ReactNode, aoClicar: () => void, travado = false) => <li key={titulo}><button type="button" disabled={indo || travado} onClick={aoClicar}><span className="selo" aria-hidden><Icone size={20} /></span><span><b>{titulo}</b><small>{texto}</small></span><ChevronRight size={16} aria-hidden /></button></li>;
  return <><button type="button" className="botao iniciar" title="Iniciar atendimento" onClick={() => setAberto(true)}><Stethoscope size={16} aria-hidden /><span>Iniciar atendimento</span></button>
    {aberto && createPortal(<Janela titulo={escolhida === undefined ? "Qual consulta?" : "Como você quer registrar?"} sobre="Iniciar atendimento" icone={<Stethoscope size={20} />} fechar={fechar}>
      <ul className="escolhas">{escolhida === undefined ? <>{hoje.map((h) => passo(h.online ? Video : Stethoscope, h.texto, h.online ? "Online, marcada para hoje" : "Presencial, marcada para hoje", () => setConsulta(h)))}{passo(PenLine, "Sem agendamento", "Atender agora, sem horário na agenda", () => setConsulta(null))}</> : <>
        {escolhida?.online && passo(Video, "Entrar na chamada", "Vídeo pelo app, com gravação por lá", () => { fechar(); rotas.push(`/agenda/chamada/${escolhida.id}`); })}
        {!escolhida?.online && passo(Mic, "Gravar e escrever", podeGravar ? "Avise a pessoa antes. O áudio é apagado em 30 dias" : "Falta o termo de gravação, em Dados cadastrais", () => void abrir(true), !podeGravar)}
        {passo(PenLine, "Só escrever", "Abre o registro da consulta", () => void abrir(false))}
        {!temAnamnese && passo(NotebookPen, "Começar pela anamnese", "Ainda não há nenhuma nesta ficha", () => { fechar(); rotas.push(`${base}/anamnese`); })}</>}</ul>
      {erro && <p className="aviso erro" role="alert">{erro}</p>}{hoje.length > 0 && escolhida !== undefined && <p><button type="button" className="texto" onClick={() => setConsulta(undefined)}>Voltar e escolher outra consulta</button></p>}</Janela>, document.body)}</>;
}
