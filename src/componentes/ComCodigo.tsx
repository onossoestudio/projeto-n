"use client";
import { CofreDoLink } from "./Rascunhos";
import { useEffect, useState, type ReactNode } from "react";
/** O código vem depois do #, parte do endereço que o navegador não envia ao servidor. */
export function ComCodigo<T>({ abrir, children }: { abrir: (codigo: string) => Promise<T | null>; children: (dados: T, codigo: string) => ReactNode }) {
  const [v, setV] = useState<{ d: T | null; c: string } | null>(null);
  useEffect(() => { const c = window.location.hash.slice(1); abrir(c).then((d) => setV({ d, c }), () => setV({ d: null, c })); }, [abrir]);
  if (!v) return <p className="suave">Abrindo…</p>;
  if (!v.d) return <div><h1>Este link não vale mais</h1><p className="suave">Ele pode ter vencido ou sido trocado por outro. Peça um novo ao consultório.</p></div>;
  return <><CofreDoLink codigo={v.c} />{children(v.d, v.c)}</>;
}
export const Assinatura = ({ d }: { d: { consultorio: string; profissional: string; registro: string } }) => <p className="suave pequeno">{d.profissional}, {d.registro}{d.consultorio !== d.profissional && `. ${d.consultorio}`}</p>;
