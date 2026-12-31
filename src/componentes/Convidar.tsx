"use client";
import { Check, Send, ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";
import { CHAVES, INICIAIS } from "@/nucleo/equipe";
import { SIGILO } from "@/nucleo/sigilo";
import { convidar } from "@/servidor/acoes";
import { Formulario } from "./Formulario";

/** Tudo o que a pessoa pode acessar, com uma chave para cada coisa. Com `form`, as chaves pertencem a um formulário que está em outro lugar da tela. */
export function Chaves({ liberacoes, form }: { liberacoes: string[]; form?: string }) {
  return <>{CHAVES.map(([grupo, l]) => <section key={grupo} className="grupo-chaves"><h3 className="sobre">{grupo}</h3><ul className="limpo chaves">{l.map(([area, nome, texto]) => <li key={area}><label className="chave"><span><b>{nome}</b><small>{texto}</small></span><input type="checkbox" role="switch" name="abre" value={area} form={form} defaultChecked={liberacoes.includes(area)} /></label></li>)}</ul></section>)}</>;
}
/** O convite e, ao lado, as chaves da pessoa. Os dois vão no mesmo envio. */
export function Convidar({ children }: { children: ReactNode }) {
  return <div className="com-direita"><div className="pilha">
    <section className="cartela"><h2>Convidar para a equipe</h2><p className="suave">Secretária, estagiária ou quem mais ajudar você. A pessoa cria o próprio acesso e aceita o termo de sigilo antes de entrar.</p>
      <Formulario id="convite" acao={convidar} botao="Enviar convite" icone={<Send size={16} aria-hidden />} limpar className="campos">
        <div className="par"><label className="campo">Nome<input name="nome" required minLength={2} maxLength={120} autoComplete="off" /></label><label className="campo">E-mail<input name="email" type="email" required maxLength={254} autoComplete="off" /></label></div>
        <label className="campo">Acesso até<input name="termino" type="date" /><small>Opcional. Serve para estágio ou período de teste: depois desse dia, o acesso fecha sozinho.</small></label>
        <p className="suave pequeno">Escolha em “O que a pessoa acessa” o que fica ligado. O convite chega por e-mail e vale 7 dias.</p></Formulario></section>
    {children}</div>
    <aside className="cartela acesso"><details open><summary>O que a pessoa acessa</summary><p className="suave pequeno">Você decide. Dá para mudar depois, a qualquer hora.</p><Chaves form="convite" liberacoes={INICIAIS} /></details>
      <details><summary>Termo de sigilo</summary><ul className="limpo">{SIGILO.map((t) => <li key={t}><Check size={16} aria-hidden />{t}</li>)}</ul></details>
      <p className="suave pequeno nota-acesso"><ShieldCheck size={16} aria-hidden /><span>Os dados continuam sob a sua responsabilidade. Oriente quem entra e encerre o acesso de quem sai.</span></p></aside></div>;
}
