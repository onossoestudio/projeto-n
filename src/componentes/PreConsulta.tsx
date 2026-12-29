"use client";
import { ExternalLink, Pause, Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { criarLink, pausarPedidos } from "@/servidor/acoes-conexoes";
import { EscolherPessoa } from "./Agenda";
import { CopiarLink, Formulario } from "./Formulario";
import { avisar } from "./Janela";
export function LinkAgendamento({ link, aceita }: { link: string; aceita: boolean }) {
  const [indo, setIndo] = useState(false), [erro, setErro] = useState(""), rotas = useRouter();
  async function trocar() { setIndo(true); setErro(""); const r = await pausarPedidos(!aceita); setIndo(false); if (r.erro) setErro(r.erro); else { avisar(r.ok ?? ""); rotas.refresh(); } }
  return <><CopiarLink link={link} /><span className="acoes"><a className="botao discreto" href={link} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden />Abrir</a>
    <button type="button" className="botao discreto" disabled={indo} onClick={() => void trocar()}>{aceita ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{aceita ? "Pausar" : "Voltar a receber"}</button></span>{erro && <p className="aviso erro" role="alert">{erro}</p>}</>;
}
/** O link é de uma pessoa só: por isso ela é escolhida antes. */
export function EnviarPreConsulta({ pessoas, perguntas }: { pessoas: { id: string; nome: string }[]; perguntas: string }) {
  return <Formulario acao={criarLink} botao="Criar link" className="campos"><input type="hidden" name="tipo" value="pre_consulta" /><input type="hidden" name="alvo" value={perguntas} /><EscolherPessoa pessoas={pessoas} /></Formulario>;
}
