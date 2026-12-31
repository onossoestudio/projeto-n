"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

type Campo = { ler: () => unknown; por: (v: unknown) => void };
export type Registro = { entrar: (nome: string, c: Campo) => () => void; mexeu: () => void };
export const CamposDoFormulario = createContext<Registro | null>(null);
/** Como useState, para o campo que não é um input comum: botões de escolha, listas, preço. Volta junto com o rascunho do Formulario. */
export function useGuardado<T>(nome: string | null, inicial: T | (() => T)) {
  const [v, setV] = useState(inicial), atual = useRef(v), r = useContext(CamposDoFormulario);
  atual.current = v;
  useEffect(() => (nome && r ? r.entrar(nome, { ler: () => atual.current, por: (x) => setV(x as T) }) : undefined), [nome, r]);
  const mudar = useCallback((x: T | ((a: T) => T)) => { setV(x); r?.mexeu(); }, [r]);
  return [v, mudar] as const;
}
/** Retrato do que está preenchido. Senha, código, arquivo e campo escondido nunca entram. */
export type Foto = { campos: Record<string, string | boolean>; estado: Record<string, unknown> };
type El = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const FORA = ["hidden", "password", "file", "submit", "button", "reset", "image"];
export const guardavel = (e: Element): e is El => (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement || e instanceof HTMLSelectElement) && !!e.name && !FORA.includes(e.type) && !/one-time-code|password/.test(e.autocomplete) && !("readOnly" in e && e.readOnly) && !e.closest(".armadilha, [data-sem-rascunho]");
const marcavel = (e: El): e is HTMLInputElement => e.type === "checkbox" || e.type === "radio";
function nomeados(f: HTMLFormElement) {
  const n = new Map<string, number>();
  return [...f.elements].filter(guardavel).map((e) => { if (marcavel(e)) return [`${e.name}=${e.value}`, e] as const; const i = n.get(e.name) ?? 0; n.set(e.name, i + 1); return [`${e.name}#${i}`, e] as const; });
}
export const fotografar = (f: HTMLFormElement, campos: Map<string, Campo>): Foto => ({
  campos: Object.fromEntries(nomeados(f).map(([k, e]) => [k, marcavel(e) ? e.checked : e.value])), estado: Object.fromEntries([...campos].map(([k, c]) => [k, c.ler()])),
});
export function porValor(e: El, v: string) {
  const dono = e instanceof HTMLTextAreaElement ? HTMLTextAreaElement : e instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(dono.prototype, "value")!.set!.call(e, v);
  e.dispatchEvent(new Event(e instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}
/** Põe o retrato de volta como se a pessoa tivesse digitado, para os campos ligados entre si acompanharem. */
export async function aplicar(f: HTMLFormElement, foto: Foto, campos: Map<string, Campo>) {
  const estado = () => flushSync(() => { for (const [k, v] of Object.entries(foto.estado)) { const c = campos.get(k); if (c && JSON.stringify(c.ler()) !== JSON.stringify(v)) c.por(v); } });
  const soltos = () => { for (const [k, e] of nomeados(f)) { const v = foto.campos[k]; if (v === undefined) continue;
    if (marcavel(e)) { if (e.checked !== v && (e.type === "checkbox" || v)) e.click(); } else if (e.value !== v) porValor(e, String(v)); else continue;
    const d = e.closest("details"); if (d) d.open = true; } };
  // A segunda volta pega os campos que só aparecem depois da primeira.
  for (let i = 0; i < 2; i++) { estado(); soltos(); await new Promise((ok) => setTimeout(ok, 30)); }
  estado();
}
