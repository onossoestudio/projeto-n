"use client";
import { Check, Send, ShieldCheck } from "lucide-react";
import { useState, type MouseEvent, type ReactNode } from "react";
import { AREAS, EXTRAS, type DaEquipe } from "@/nucleo/equipe";
import { SIGILO } from "@/nucleo/sigilo";
import { convidar } from "@/servidor/acoes";
import { Formulario } from "./Formulario";

/** As chaves de cada função: o que já vem ligado e o que só abre quando a nutricionista liga. Com `form`, pertencem a um formulário que está em outro lugar da tela. */
export function Chaves({ funcao, restricoes = [], liberacoes = [], form, inativo }: { funcao: DaEquipe; restricoes?: string[]; liberacoes?: string[]; form?: string; inativo?: boolean }) {
  const lista = (l: (typeof AREAS)[DaEquipe], name: string, ligada: (area: string) => boolean) => <ul className="limpo chaves">{l.map(([area, nome, texto]) => <li key={area}><label className="chave"><span><b>{nome}</b><small>{texto}</small></span><input type="checkbox" role="switch" name={name} value={area} form={form} disabled={inativo} defaultChecked={ligada(area)} /></label></li>)}</ul>;
  return <><h3 className="sobre">Já vem ligado</h3>{lista(AREAS[funcao], "pode", (a) => !restricoes.includes(a))}
    <h3 className="sobre">Fechado até você ligar</h3>{funcao === "secretaria" && <p className="suave pequeno">Do atendimento, a secretária só lê. Não muda nada.</p>}{lista(EXTRAS[funcao], "abre", (a) => liberacoes.includes(a))}</>;
}
const NOME: Record<DaEquipe, string> = { secretaria: "O que a secretária acessa", estagiaria: "O que a estagiária acessa" };
/** O convite e, ao lado, as chaves da função escolhida nele. Os dois vão no mesmo envio. */
export function Convidar({ children }: { children: ReactNode }) {
  const [funcao, setFuncao] = useState<DaEquipe>("secretaria"), [aberta, setAberta] = useState<DaEquipe | "sigilo" | null>("secretaria");
  const escolher = (f: DaEquipe) => { setFuncao(f); setAberta(f); };
  const abrir = (x: DaEquipe | "sigilo") => (e: MouseEvent) => { e.preventDefault(); if (aberta === x) setAberta(null); else if (x === "sigilo") setAberta(x); else escolher(x); };
  return <div className="com-direita"><div className="pilha">
    <section className="cartela"><h2>Convidar para a equipe</h2><p className="suave">A pessoa cria o próprio acesso e aceita o termo de sigilo antes de entrar.</p>
      <Formulario id="convite" acao={convidar} botao="Enviar convite" icone={<Send size={16} aria-hidden />} limpar aoConcluir={() => escolher("secretaria")} className="campos">
        <div className="par"><label className="campo">Nome<input name="nome" required minLength={2} maxLength={120} autoComplete="off" /></label><label className="campo">E-mail<input name="email" type="email" required maxLength={254} autoComplete="off" /></label></div>
        <div className="par"><label className="campo">Função<select name="funcao" value={funcao} onChange={(e) => escolher(e.target.value as DaEquipe)}><option value="secretaria">Secretária</option><option value="estagiaria">Estagiária</option></select></label>{funcao === "estagiaria" && <label className="campo">Fim do estágio<input name="termino" type="date" required /></label>}</div>
        <p className="suave pequeno">Escolha em “{NOME[funcao]}” o que fica ligado. O convite chega por e-mail e vale 7 dias.</p></Formulario></section>
    {children}</div>
    <aside className="cartela acesso">{(["secretaria", "estagiaria"] as const).map((f) => <details key={f} open={aberta === f}><summary onClick={abrir(f)}>{NOME[f]}</summary><Chaves funcao={f} form="convite" inativo={funcao !== f} /></details>)}
      <details open={aberta === "sigilo"}><summary onClick={abrir("sigilo")}>Termo de sigilo</summary><ul className="limpo">{SIGILO.map((t) => <li key={t}><Check size={16} aria-hidden />{t}</li>)}</ul></details>
      <p className="suave pequeno nota-acesso"><ShieldCheck size={16} aria-hidden /><span>Os dados continuam sob a sua responsabilidade. Oriente quem entra e encerre o acesso de quem sai.</span></p></aside></div>;
}
