import type { ReactNode } from "react";
/** Função que já tem lugar no app, mas ainda depende de algo de fora. */
export function FaltaFinalizar({ children }: { children: ReactNode }) {
  return <p className="aviso falta"><b>Aguardando finalização</b>{children}</p>;
}
