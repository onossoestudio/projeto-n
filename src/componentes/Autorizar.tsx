"use client";
import { useGuardado } from "./campos-guardados";
import { AUTORIZACOES, type Autorizacao } from "@/nucleo/termos";

/** As autorizações do termo em uma lista só. Nada vem marcado por conta própria: a escolha é da pessoa. */
export function Autorizar({ tipos, marcadas, mudar }: { tipos: readonly Autorizacao[]; marcadas: Autorizacao[]; mudar: (l: Autorizacao[]) => void }) {
  const todas = tipos.every((t) => marcadas.includes(t));
  return <fieldset className="limpo autorizar"><legend className="rotulo">O que é autorizado</legend>
    {tipos.map((t) => <label key={t} className="marcar"><input type="checkbox" name="tipo" value={t} checked={marcadas.includes(t)} onChange={(e) => mudar(e.target.checked ? [...marcadas, t] : marcadas.filter((x) => x !== t))} /><span>{AUTORIZACOES[t][0]}<small>{AUTORIZACOES[t][1]}</small></span></label>)}
    <button type="button" className="texto" onClick={() => mudar(todas ? [] : [...tipos])}>{todas ? "Desmarcar todas" : "Marcar todas"}</button></fieldset>;
}
/** Para dentro de um formulário comum: guarda a própria escolha. */
export function AutorizarFicha({ tipos, inicial }: { tipos: readonly Autorizacao[]; inicial: Autorizacao[] }) {
  const [l, setL] = useGuardado("autorizacoes", inicial);
  return <Autorizar tipos={tipos} marcadas={l} mudar={setL} />;
}
