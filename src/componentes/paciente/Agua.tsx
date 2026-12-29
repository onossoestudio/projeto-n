"use client";
import { GlassWater, Undo2 } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { num } from "@/comum";
import { beberAgua, desfazerAgua } from "@/servidor/acoes-paciente";
import { avisar } from "../Janela";
const COPOS = [200, 300, 500];
export function Agua({ hoje, meta }: { hoje: number; meta: number | null }) {
  const [ml, soma] = useOptimistic(hoje, (a, n: number) => a + n), [indo, ir] = useTransition(), [erro, setErro] = useState("");
  const beber = (n: number) => ir(async () => { soma(n); const r = await beberAgua(n); setErro(r.erro ?? ""); });
  return <section className="cartela"><div className="linha titulo"><div><h2>Água</h2><p className="suave">{meta ? (ml >= meta ? `Meta de ${num(meta, 0)} ml alcançada` : `Faltam ${num(meta - ml, 0)} ml de ${num(meta, 0)} ml`) : "O que você bebeu hoje"}</p></div><strong className="numerao numero" aria-live="polite">{num(ml, 0)} ml</strong></div>
    {meta && <progress max={meta} value={Math.min(ml, meta)} aria-label="Água de hoje" />}
    <div className="copos">{COPOS.map((c) => <button type="button" key={c} className="botao discreto" disabled={indo} onClick={() => beber(c)}><GlassWater size={16} aria-hidden />{c} ml</button>)}
      <button type="button" className="icone" aria-label="Desfazer o último copo" title="Desfazer o último copo" disabled={indo || !hoje} onClick={() => ir(async () => { const r = await desfazerAgua(); setErro(r.erro ?? ""); if (r.ok) avisar(r.ok); })}><Undo2 size={16} aria-hidden /></button></div>
    {erro && <p className="aviso erro" role="alert">{erro}</p>}</section>;
}
