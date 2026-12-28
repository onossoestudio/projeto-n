"use client";
import { useSyncExternalStore, type ReactNode } from "react";

const nada = () => () => {};
/** Só libera o envio com a página pronta. Antes disso, o navegador mandaria o formulário por conta própria. */
export function Enviar({ children, ocupado }: { children: ReactNode; ocupado?: boolean }) {
  const pronta = useSyncExternalStore(nada, () => true, () => false);
  return <button className="botao" disabled={!pronta || ocupado}>{children}</button>;
}
