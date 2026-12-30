import type { ReactNode } from "react";
import { Avisos } from "@/componentes/Janela";
import { BarraPaciente } from "@/componentes/paciente/Barra";
import { SemInternet } from "@/componentes/paciente/SemInternet";
import { doPaciente, identidade, inicio, paciente, planosDe } from "@/servidor/paciente";
export default async function Dentro({ children }: { children: ReactNode }) {
  const [i, m, p, l] = await Promise.all([inicio(), identidade(), paciente(), doPaciente(planosDe)]);
  // Qualquer mudança no que o plano mostra troca a versão, e o aparelho busca de novo.
  const versao = [p.acessoId, m.fonte, m.logo, i.calorias, i.sem_peso, ...l.atuais.map((x) => `${x.id}${x.criado_em.getTime()}`)].join("|");
  return <div className="pac" data-fonte={m.fonte}><BarraPaciente consultorio={i.consultorio} logo={m.logo} nome={i.tratamento} novos={Number(i.novos)} /><SemInternet versao={versao} planos={l.atuais.map((x) => x.id)} /><main>{children}</main><Avisos /></div>;
}
