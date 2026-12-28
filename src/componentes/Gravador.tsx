"use client";
import { useState } from "react";
import { enviarFita } from "./Gravacao";
import { SEM_SOM, relogio, useGravador } from "./useGravador";
/** Gravação da chamada: "som" já junta as duas vozes. A presencial usa Gravacao, que atravessa as telas. */
export function Gravador({ paciente, som, aoMudar }: { paciente: string; som: () => MediaStream | null; aoMudar?: (gravando: boolean) => void }) {
  const g = useGravador(), [aviso, setAviso] = useState(""), [indo, setIndo] = useState(false);
  function comecar() {
    setAviso("");
    const s = som();
    if (!s) { setAviso("Espere o paciente entrar para gravar."); return; }
    g.comecar(s, () => aoMudar?.(false)); aoMudar?.(true);
  }
  async function guardar() {
    if (!g.fita) return;
    setIndo(true); setAviso("Guardando…");
    const r = await enviarFita(paciente, "online", g.fita);
    setIndo(false);
    if (r.erro) { setAviso(r.erro); return; }
    g.limpar(); setAviso("Gravação guardada.");
  }
  return <div className="gravador">
    {g.estado === "parado" && !g.fita && <button type="button" className="botao discreto" onClick={comecar}>Gravar consulta</button>}
    {g.estado !== "parado" && <><p role="status"><strong>{g.estado === "gravando" ? "Gravando" : "Pausado"}</strong> <span className="numero">{relogio(g.segundos)}</span></p>
      <span className="acoes"><button type="button" className="botao discreto" onClick={g.estado === "gravando" ? g.pausar : g.seguir}>{g.estado === "gravando" ? "Pausar" : "Continuar"}</button><button type="button" className="botao principal" onClick={g.parar}>Parar</button></span></>}
    {g.fita && <><p>Gravação de {relogio(g.fita.segundos)}. Ela ainda não foi guardada.</p><span className="acoes"><button type="button" className="botao principal" disabled={indo} onClick={() => void guardar()}>Guardar gravação</button><button type="button" className="botao discreto" disabled={indo} onClick={g.limpar}>Descartar</button></span></>}
    {g.mudo && <p className="aviso" role="alert">{SEM_SOM}</p>}
    {aviso && <p className="aviso" role="status">{aviso}</p>}</div>;
}
