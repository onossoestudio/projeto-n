import { notFound } from "next/navigation";
import { Cabeca } from "@/componentes/Cabeca";
import { Monitoramentos, NovoMonitoramento } from "@/componentes/Monitoramentos";
import { dados } from "@/servidor/contexto";
import { permite } from "@/nucleo/equipe";
import { envios, modelosDePergunta, monitores } from "@/servidor/espaco";
export const metadata = { title: "Monitoramentos" };
export default async function P() {
  const d = await dados(async (tx, q) => {
    if (!permite(q, "diario")) return null;
    await tx.query("select app.gerar_envios_daqui()");
    return { nutri: q.funcao === "nutricionista", ms: await monitores(tx), es: await envios(tx), modelos: await modelosDePergunta(tx), pessoas: (await tx.query<{ id: string; nome: string }>("select id, nome from app.paciente where arquivado_em is null order by lower(nome)")).rows };
  });
  if (!d) notFound();
  const novo = d.nutri && <NovoMonitoramento pacientes={d.pessoas} modelos={d.modelos} />;
  return <><Cabeca titulo="Monitoramentos" nota="Perguntas programadas entre as consultas.">{(d.ms.length > 0 || d.es.length > 0) && novo}</Cabeca><Monitoramentos {...d} comNome novo={novo} /></>;
}
