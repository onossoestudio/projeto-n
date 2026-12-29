"use client";
import { Mic, Pause, Play, Square } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useState, type ReactNode } from "react";
import { guardarGravacao } from "@/servidor/acoes-ia";
import { enviarArquivo } from "./transporte";
import { Janela, avisar } from "./Janela";
import { SEM_SOM, relogio, useGravador } from "./useGravador";

type G = ReturnType<typeof useGravador>;
export type Dono = { id: string; nome: string };
type Contexto = { g: G; dono: Dono | null; aviso: string; guardando: boolean; comecar: (d: Dono) => Promise<boolean>; guardar: () => Promise<void>; descartar: () => void };
const Onde = createContext<Contexto | null>(null);
/** Manda o áudio para o depósito e liga à ficha. Sem termo aceito, o servidor recusa e apaga. */
export async function enviarFita(paciente: string, modalidade: "presencial" | "online", fita: NonNullable<G["fita"]>): Promise<{ id?: string; erro?: string }> {
  const r = await enviarArquivo(new File([fita.blob], `consulta.${fita.blob.type.includes("mp4") ? "m4a" : "webm"}`, { type: fita.blob.type }), { categoria: "audio", paciente });
  return r.id ? guardarGravacao(paciente, modalidade, r.id, fita.segundos) : { erro: `${r.erro ?? "Não foi possível guardar."} A gravação continua aqui.` };
}
/** Fica acima de todas as telas: trocar de página não interrompe a gravação. */
export function Gravacao({ children }: { children: ReactNode }) {
  const g = useGravador(), [dono, setDono] = useState<Dono | null>(null), [aviso, setAviso] = useState(""), [guardando, setGuardando] = useState(false);
  async function comecar(d: Dono) {
    if (g.estado !== "parado" || g.fita) { setAviso(`Termine antes a gravação de ${dono?.nome}.`); return false; }
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); setAviso(""); setDono(d); g.comecar(s, () => s.getTracks().forEach((t) => t.stop())); return true; }
    catch { setAviso("O navegador não liberou o microfone. Permita o acesso e tente de novo."); return false; }
  }
  async function guardar() {
    if (!g.fita || !dono) return;
    setGuardando(true); const r = await enviarFita(dono.id, "presencial", g.fita); setGuardando(false);
    if (r.erro) { setAviso(r.erro); return; }
    g.limpar(); setDono(null); setAviso(""); avisar("Gravação guardada na ficha.");
  }
  return <Onde.Provider value={{ g, dono, aviso, guardando, comecar, guardar, descartar: () => { g.limpar(); setDono(null); setAviso(""); } }}>{children}</Onde.Provider>;
}
export const useGravacao = () => useContext(Onde);
export function ControlesGravacao({ paciente, podeGravar }: { paciente: Dono; podeGravar: boolean }) {
  const c = useGravacao()!, { g } = c, [descartando, setDescartando] = useState(false);
  if (c.dono && c.dono.id !== paciente.id) return <p className="aviso">Há uma gravação de <Link href={`/pacientes/${c.dono.id}`}>{c.dono.nome}</Link> em aberto. Termine antes de gravar aqui.</p>;
  return <div className="controles">
    {g.estado === "parado" && !g.fita && (podeGravar ? <button type="button" className="botao" onClick={() => void c.comecar(paciente)}><Mic size={16} aria-hidden />Gravar consulta</button>
      : <p className="aviso">Falta o termo de gravação presencial. <Link href={`/pacientes/${paciente.id}/cadastro#termos`}>Registrar o termo</Link></p>)}
    {g.estado !== "parado" && <><p role="status"><strong>{g.estado === "gravando" ? "Gravando" : "Pausado"}</strong> <span className="cronometro">{relogio(g.segundos)}</span></p>
      <span className="acoes"><button type="button" className="botao discreto" onClick={g.estado === "gravando" ? g.pausar : g.seguir}>{g.estado === "gravando" ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{g.estado === "gravando" ? "Pausar" : "Continuar"}</button><button type="button" className="botao" onClick={g.parar}><Square size={16} aria-hidden />Parar</button></span></>}
    {g.fita && <><p>Gravação de {relogio(g.fita.segundos)}. Ela ainda não foi guardada.</p><span className="acoes"><button type="button" className="botao" disabled={c.guardando} onClick={() => void c.guardar()}>{c.guardando ? "Guardando…" : "Guardar gravação"}</button><button type="button" className="botao discreto" disabled={c.guardando} onClick={() => setDescartando(true)}>Descartar</button></span></>}
    {g.mudo && <p className="aviso" role="alert">{SEM_SOM}</p>}
    {c.aviso && <p className="aviso" role="alert">{c.aviso}</p>}
    {descartando && <Janela titulo="Descartar a gravação?" sobre="Gravação" fechar={() => setDescartando(false)}><p>O áudio não foi guardado e não tem como recuperar depois.</p><span className="acoes pe"><button type="button" className="botao discreto" onClick={() => setDescartando(false)}>Voltar</button><button type="button" className="botao" onClick={() => { c.descartar(); setDescartando(false); }}>Descartar de vez</button></span></Janela>}
  </div>;
}
/** Na barra do topo, para ninguém esquecer o microfone ligado. */
export function SeloGravacao() {
  const c = useGravacao();
  if (!c?.dono) return null;
  return <Link className="selo-gravando" href={`/pacientes/${c.dono.id}`}><i aria-hidden className={c.g.estado === "gravando" ? "vivo" : ""} />{c.g.fita ? "Gravação por guardar" : c.g.mudo ? "Sem som" : <span className="numero">{relogio(c.g.segundos)}</span>}</Link>;
}
