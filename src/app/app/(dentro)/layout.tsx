import { Rascunhos } from "@/componentes/Rascunhos";
import { chaveDoRascunho } from "@/nucleo/segredo";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { AberturaDoDia } from "@/componentes/Abertura";
import { Avisos } from "@/componentes/Janela";
import { BarraPaciente } from "@/componentes/paciente/Barra";
import { Registrador } from "@/componentes/paciente/Registrar";
import { SemInternet } from "@/componentes/paciente/SemInternet";
import { abreHoje, espacoDe } from "@/nucleo/abertura";
import { doPaciente, entregues, identidade, inicio, paciente, planosDe, planosDoDiario } from "@/servidor/paciente";
export default async function Dentro({ children }: { children: ReactNode }) {
  const [i, m, p, l, d] = await Promise.all([inicio(), identidade(), paciente(), doPaciente(async (tx) => ({ ...(await planosDe(tx)), trocas: (await entregues(tx, ["substituicao"]))[0]?.id })), planosDoDiario()]);
  // Qualquer mudança no que o plano mostra troca a versão, e o aparelho busca de novo.
  const versao = [p.acessoId, m.fonte, m.logo, i.calorias, i.sem_peso, l.trocas, ...l.atuais.map((x) => `${x.id}${x.criado_em.getTime()}`)].join("|");
  return <div className="pac" data-fonte={m.fonte}><BarraPaciente consultorio={i.consultorio} logo={m.logo} nome={i.tratamento} novos={Number(i.novos)} recados={Number(i.recados)} pendentes={Number(i.pendentes)} /><SemInternet versao={versao} planos={l.atuais.map((x) => x.id)} /><Rascunhos {...chaveDoRascunho(process.env.BETTER_AUTH_SECRET ?? "", `paciente:${p.acessoId}`)} /><main>{children}</main><Registrador key={p.acessoId} dono={p.acessoId} planos={d} /><Avisos />
    <AberturaDoDia vence={abreHoje(new Date(), (await cookies()).get(espacoDe("paciente").biscoito)?.value)} funcao="paciente" consultorio={i.consultorio} logo={m.logo} fonte={m.fonte} /></div>;
}
