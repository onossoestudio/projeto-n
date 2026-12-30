"use client";
import { useState } from "react";
import { virarTema } from "../virar";
const TEMAS = [["claro", "Claro"], ["escuro", "Escuro"], ["", "Automático"]] as const;
export type Tema = (typeof TEMAS)[number][0];
/** Vale só neste aparelho. No automático, segue o claro ou escuro do celular. */
export function Aparencia({ inicial }: { inicial: Tema }) {
  const [t, setT] = useState<Tema>(inicial);
  function escolher(n: Tema) {
    const r = document.documentElement;
    virarTema(() => { if (n) r.dataset.tema = n; else delete r.dataset.tema; });
    document.cookie = `tema=${n}; path=/; max-age=${n ? 31536000 : 0}; samesite=lax`;
    setT(n);
  }
  return <section className="cartela"><h2>Aparência</h2><div className="alternar largo" role="group" aria-label="Aparência">{TEMAS.map(([k, nome]) => <button key={k} type="button" aria-pressed={t === k} onClick={() => escolher(k)}>{nome}</button>)}</div>
    <p className="suave pequeno">Vale neste aparelho. No automático, acompanha o tema do celular.</p></section>;
}
