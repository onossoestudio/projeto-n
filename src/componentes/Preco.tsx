"use client";
import { useGuardado } from "./campos-guardados";
import { useEffect, useLayoutEffect, useRef, type ChangeEvent, type ReactNode } from "react";
import { digitarPreco, fecharPreco, precoNumero, precoTexto } from "@/nucleo/preco";

type Props = { rotulo: string; nome?: string; inicial?: number | string | null; valor?: string; mudar?: (t: string) => void; obrigatorio?: boolean; vazio?: string; leitura?: string; children?: ReactNode };
/** Campo de preço. Mostra R$ na frente e só aceita números. O formulário recebe o número limpo, em um campo escondido. */
export function Preco({ rotulo, nome, inicial, valor, mudar, obrigatorio, vazio, leitura, children }: Props) {
  const [solto, setSolto] = useGuardado(valor === undefined ? `preco:${nome ?? rotulo}` : null, () => precoTexto(inicial)), texto = valor ?? solto;
  const campo = useRef<HTMLInputElement>(null), direita = useRef<number | null>(null);
  const trocar = (t: string) => { if (valor === undefined) setSolto(t); mudar?.(t); };
  // Os pontos entram sozinhos: o cursor fica à mesma distância do fim.
  useLayoutEffect(() => {
    const c = campo.current;
    if (c && direita.current !== null && document.activeElement === c) { const p = Math.max(0, c.value.length - direita.current); c.setSelectionRange(p, p); }
    direita.current = null;
  });
  // "Limpar depois de guardar" esvazia o formulário, e este campo guarda o texto por conta própria.
  useEffect(() => {
    const f = campo.current?.form, voltar = () => setSolto(precoTexto(inicial));
    f?.addEventListener("reset", voltar);
    return () => f?.removeEventListener("reset", voltar);
  }, [inicial]);
  function digitar(e: ChangeEvent<HTMLInputElement>) {
    let t = e.target.value; const fim = e.target.selectionEnd ?? t.length;
    direita.current = t.length - fim;
    // Apagar um ponto de milhar apaga o número antes dele.
    if ((e.nativeEvent as InputEvent).inputType === "deleteContentBackward" && t.length === texto.length - 1 && digitarPreco(texto, t) === texto && texto[fim] === ".") t = t.slice(0, fim - 1) + t.slice(fim);
    trocar(digitarPreco(texto, t));
  }
  const n = precoNumero(texto);
  return <label className="campo">{rotulo}
    <span className="preco"><span aria-hidden>R$</span><input ref={campo} inputMode="decimal" autoComplete="off" required={obrigatorio} aria-label={leitura ?? `${rotulo}, em reais`} placeholder={vazio ?? "0,00"} value={texto} onChange={digitar} onBlur={() => { const t = fecharPreco(texto); if (t !== texto) trocar(t); }} /></span>
    {nome && <input type="hidden" name={nome} value={Number.isNaN(n) ? "" : n} />}{children}</label>;
}
