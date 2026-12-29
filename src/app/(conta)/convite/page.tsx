"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { conta } from "@/componentes/cliente-login";
import { SIGILO } from "@/nucleo/sigilo";
import { aceitarConvite } from "@/servidor/acoes";

/** O código vem depois do #, parte do endereço que o navegador não envia ao servidor. */
export default function Convite() {
  const { data, isPending } = conta.useSession();
  const [codigo, setCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState(""), [li, setLi] = useState(false), [indo, setIndo] = useState(false);
  useEffect(() => {
    const novo = window.location.hash.slice(1);
    if (novo) { sessionStorage.setItem("convite", novo); history.replaceState(null, "", "/convite"); }
    setCodigo(sessionStorage.getItem("convite") ?? "");
  }, []);
  async function aceitar() {
    setIndo(true); sessionStorage.removeItem("convite");
    const r = await aceitarConvite(codigo ?? "", li);
    setIndo(false); if (r?.erro) setErro(r.erro);
  }
  if (codigo === null || isPending) return <p className="suave">Abrindo convite…</p>;
  if (!codigo) return <><h1>Convite não encontrado</h1><p className="suave">Abra de novo o link completo que você recebeu.</p></>;
  return (
    <>
      <div><h1>Convite para a equipe</h1><p className="suave">Use uma conta com o mesmo e-mail que recebeu o convite.</p></div>
      {erro && <p className="aviso erro" role="alert">{erro}</p>}
      {data ? <><h2>Termo de sigilo</h2><ul className="passos">{SIGILO.map((t) => <li key={t}>{t}</li>)}</ul><label className="marcar"><input type="checkbox" checked={li} onChange={(e) => setLi(e.target.checked)} /><span>Li e aceito o termo de sigilo.</span></label><button className="botao" disabled={!li || indo} onClick={aceitar}>{indo ? "Um instante…" : "Aceitar e entrar"}</button></> : <p className="acoes"><Link className="botao" href="/criar-conta">Criar conta</Link><Link className="botao discreto" href="/entrar">Já tenho conta</Link></p>}
    </>
  );
}
