"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Enviar } from "@/componentes/Enviar";
import { conta, explicar } from "@/componentes/cliente-login";

export default function RecuperarSenha() {
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const r = await conta.requestPasswordReset({ email: String(new FormData(e.currentTarget).get("email")), redirectTo: "/nova-senha" });
    if (r.error) setErro(explicar(r.error)); else setFeito(true);
  }
  if (feito) return <><h1>Confira seu e-mail</h1><p className="suave">Se houver uma conta com esse endereço, o link chega em instantes e vale por 30 minutos.</p><p><Link href="/entrar">Voltar</Link></p></>;
  return (
    <>
      <h1>Criar nova senha</h1>
      <form method="post" onSubmit={enviar}>
        <label className="campo">E-mail da conta<input name="email" type="email" autoComplete="username" required autoFocus /></label>
        {erro && <p className="aviso erro" role="alert">{erro}</p>}
        <Enviar>Receber link</Enviar>
      </form>
      <p className="suave"><Link href="/entrar">Voltar</Link></p>
    </>
  );
}
