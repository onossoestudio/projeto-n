"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Enviar } from "@/componentes/Enviar";
import { conta, explicar } from "@/componentes/cliente-login";

export default function CriarConta() {
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState(false);
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setErro(""); setEnviando(true);
    const r = await conta.signUp.email({ name: String(f.get("nome")).trim(), email: String(f.get("email")), password: String(f.get("senha")), callbackURL: "/entrar?confirmado=1" });
    setEnviando(false);
    if (r.error) setErro(explicar(r.error)); else setFeito(true);
  }
  if (feito) return <><h1>Confirme seu e-mail</h1><p className="suave">Se o endereço puder receber uma conta nova, o link chega em instantes e vale por 1 hora.</p><p><Link href="/entrar">Ir para a entrada</Link></p></>;
  return (
    <>
      <h1>Criar conta</h1>
      <form method="post" onSubmit={enviar}>
        <label className="campo">Nome completo<input name="nome" autoComplete="name" minLength={2} maxLength={120} required autoFocus /></label>
        <label className="campo">E-mail<input name="email" type="email" autoComplete="username" required /></label>
        <label className="campo">Senha<input name="senha" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /><small>Pelo menos 12 caracteres. Uma frase curta funciona bem.</small></label>
        {erro && <p className="aviso erro" role="alert">{erro}</p>}
        <Enviar ocupado={enviando}>{enviando ? "Criando…" : "Criar conta"}</Enviar>
      </form>
      <p className="suave"><Link href="/entrar">Já tenho conta</Link></p>
    </>
  );
}
