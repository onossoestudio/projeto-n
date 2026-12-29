import type { ReactNode } from "react";
import { Andamento } from "@/componentes/Andamento";
import { Avisos } from "@/componentes/Janela";
import { BarraPaciente } from "@/componentes/paciente/Barra";
import { inicio } from "@/servidor/paciente";
export default async function Dentro({ children }: { children: ReactNode }) {
  const i = await inicio();
  return <div className="pac"><BarraPaciente consultorio={i.consultorio} nome={i.tratamento} novos={Number(i.novos)} /><main>{children}</main><Andamento /><Avisos /></div>;
}
