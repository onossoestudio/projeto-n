"use client";
import { Video } from "lucide-react";
import { useState } from "react";
import { abrirChamada } from "@/servidor/acoes-paciente";
export function EntrarNaChamada({ consulta }: { consulta: string }) {
  const [erro, setErro] = useState(""), [indo, setIndo] = useState(false);
  return <><p className="acoes"><button type="button" className="botao" disabled={indo} onClick={async () => { setIndo(true); setErro(""); const r = await abrirChamada(consulta).catch(() => ({ erro: "Sem conexão. Tente de novo.", codigo: undefined })); if (r.codigo) window.location.assign(`/chamada#${r.codigo}`); else { setErro(r.erro ?? "Não foi possível abrir."); setIndo(false); } }}><Video size={16} aria-hidden />{indo ? "Abrindo…" : "Entrar na chamada"}</button></p>{erro && <p className="aviso erro" role="alert">{erro}</p>}</>;
}
