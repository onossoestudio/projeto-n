"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { conta } from "@/componentes/cliente-login";
import { aceitarConvite } from "@/servidor/acoes";

/** O código vem depois do #, parte do endereço que o navegador não envia ao servidor. */
export default function Convite() {
  const { data, isPending } = conta.useSession();
  const [codigo, setCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  useEffect(() => {
    const novo = window.location.hash.slice(1);
    if (novo) { sessionStorage.setItem("convite", novo); history.replaceState(null, "", "/convite"); }
    setCodigo(sessionStorage.getItem("convite") ?? "");
  }, []);
  async function aceitar() {
    sessionStorage.removeItem("convite");
    const r = await aceitarConvite(codigo ?? "");
    if (r?.erro) setErro(r.erro);
  }
  if (codigo === null || isPending) return <p className="suave">Abrindo convite…</p>;
  if (!codigo) return <><h1>Convite não encontrado</h1><p className="suave">Abra de novo o link completo que você recebeu.</p></>;
  return (
    <>
      <div><h1>Convite para a equipe</h1><p className="suave">Use uma conta com o mesmo e-mail que recebeu o convite.</p></div>
      {erro && <p className="aviso erro" role="alert">{erro}</p>}
      {data ? <button className="botao" onClick={aceitar}>Aceitar convite</button> : <p className="acoes"><Link className="botao" href="/criar-conta">Criar conta</Link><Link className="botao discreto" href="/entrar">Já tenho conta</Link></p>}
    </>
  );
}
