"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { abrirConviteApp, excluirConta, sairDoConsultorio } from "@/servidor/acoes-paciente";
import { ComCodigo, Assinatura } from "../ComCodigo";
import { Senha } from "@/componentes/Senha";
import { Enviar } from "../Enviar";
import { Formulario } from "../Formulario";
import { esquecerRascunhos } from "./Registrar";
import { esquecerPlano } from "./SemInternet";
import { AVISO_CONTA, conta, explicar } from "../cliente-login";
export function Sair() { return <button type="button" className="botao discreto" onClick={async () => { await Promise.all([esquecerPlano(), esquecerRascunhos()]); await conta.signOut(); window.location.assign("/app/entrar"); }}>Sair da conta</button>; }
export function Convite({ logado }: { logado: boolean }) {
  return <ComCodigo abrir={abrirConviteApp}>{(d) => <><div><h1>{d.profissional} abriu um espaço para você</h1><p className="suave">Plano alimentar, diário, consultas e materiais em um só lugar, pelo navegador do celular.</p></div>
    <p>Use uma conta com o e-mail <b>{d.email}</b>.</p>
    {logado ? <p><Link className="botao" href="/app/acesso">Continuar</Link></p> : <p className="acoes"><Link className="botao" href="/app/criar-conta">Criar conta</Link><Link className="botao discreto" href="/app/entrar">Já tenho conta</Link></p>}<Assinatura d={d} /></>}</ComCodigo>;
}
export function CriarConta() {
  const [erro, setErro] = useState(""), [feito, setFeito] = useState(false), [indo, setIndo] = useState(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setErro(""); setIndo(true);
    const r = await conta.signUp.email({ name: String(f.get("nome")).trim(), email: String(f.get("email")), password: String(f.get("senha")), callbackURL: "/app/entrar?confirmado=1" });
    setIndo(false);
    if (r.error) setErro(explicar(r.error)); else setFeito(true);
  }
  if (feito) return <><h1>Confirme seu e-mail</h1><p className="suave">{AVISO_CONTA}</p><p><Link href="/app/entrar">Ir para a entrada</Link></p></>;
  return <><div><h1>Criar conta</h1><p className="suave">Use o mesmo e-mail que recebeu o convite.</p></div>
    <form method="post" onSubmit={enviar}><label className="campo">Nome completo<input name="nome" autoComplete="name" minLength={2} maxLength={120} required /></label>
      <label className="campo">E-mail<input name="email" type="email" autoComplete="username" required /></label>
      <Senha nova ajuda="Pelo menos 12 caracteres. Uma frase curta funciona bem." />
      {erro && <p className="aviso erro" role="alert">{erro}</p>}<Enviar ocupado={indo}>{indo ? "Criando…" : "Criar conta"}</Enviar></form>
    <p className="suave"><Link href="/app/entrar">Já tenho conta</Link></p></>;
}
export function Encerrar() { return <Formulario acao={sairDoConsultorio} botao="Encerrar meu acesso" tipo="discreto" confirmar="Encerrar agora" />; }
export function Excluir({ email }: { email: string }) {
  return <Formulario acao={excluirConta} botao="Excluir minha conta" tipo="discreto" confirmar="Excluir de vez" className="campos"><input type="text" className="armadilha" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden aria-label="E-mail da conta" /><label className="campo">Sua senha<input type="password" name="senha" autoComplete="current-password" maxLength={128} required /></label></Formulario>;
}
