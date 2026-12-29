import type { ReactNode } from "react";
import { Andamento } from "@/componentes/Andamento";
import { Avisos } from "@/componentes/Janela";
import { BarraPaciente } from "@/componentes/paciente/Barra";
import { identidade, inicio } from "@/servidor/paciente";
export default async function Dentro({ children }: { children: ReactNode }) {
  const [i, m] = await Promise.all([inicio(), identidade()]);
  return <div className="pac" data-fonte={m.fonte}><BarraPaciente consultorio={i.consultorio} logo={m.logo} nome={i.tratamento} novos={Number(i.novos)} /><main>{children}</main><Andamento /><Avisos /></div>;
}
