"use client";
import type { FormEvent, InputHTMLAttributes } from "react";
import { digitarTelefone, erroTelefone, telefone } from "@/nucleo/telefone";

/** Arruma o texto do campo e deixa o cursor depois do mesmo número em que estava. */
export function arrumarTelefone(c: HTMLInputElement, tipo?: string) {
  const antes = c.value, fim = c.selectionEnd ?? antes.length, resta = antes.slice(fim).replace(/\D/g, "").length;
  // Colar e preencher sozinho trazem o número inteiro. Quem apaga no meio não ganha número novo.
  const novo = digitarTelefone(antes, !tipo || tipo === "insertFromPaste" || tipo === "insertReplacementText");
  if (novo === antes) return novo;
  c.value = novo;
  if (document.activeElement === c) {
    let p = novo.length;
    for (let falta = resta; falta > 0 && p > 0; p--) if (/\d/.test(novo[p - 1]!)) falta--;
    c.setSelectionRange(p, p);
  }
  return novo;
}

/** Campo de telefone com DDD. Celular ganha o 9 na frente; fixo fica com oito números. */
export function Telefone(p: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "onInput" | "inputMode">) {
  const conferir = (c: HTMLInputElement) => c.setCustomValidity(erroTelefone(telefone(c.value)));
  return <input autoComplete="off" placeholder="(51) 90000-0000" {...p} type="tel" inputMode="tel" onInput={(e: FormEvent<HTMLInputElement>) => { arrumarTelefone(e.currentTarget, (e.nativeEvent as InputEvent).inputType); conferir(e.currentTarget); }} />;
}
