"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Enviar } from "@/componentes/Enviar";
import { conta, explicar } from "@/componentes/cliente-login";

export default function NovaSenha() {
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState(false);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    const r = await conta.resetPassword({ newPassword: String(new FormData(e.currentTarget).get("senha")), token });
    if (r.error) setErro(explicar(r.error)); else setFeito(true);
  }
  if (feito) return <><h1>Senha trocada</h1><p className="suave">Os outros acessos abertos foram encerrados.</p><p><Link href="/entrar">Entrar</Link></p></>;
  return (
    <>
      <h1>Nova senha</h1>
      <form method="post" onSubmit={enviar}>
        <label className="campo">Senha<input name="senha" type="password" autoComplete="new-password" minLength={12} maxLength={128} required autoFocus /><small>Pelo menos 12 caracteres.</small></label>
        {erro && <p className="aviso erro" role="alert">{erro}</p>}
        <Enviar>Trocar senha</Enviar>
      </form>
    </>
  );
}
