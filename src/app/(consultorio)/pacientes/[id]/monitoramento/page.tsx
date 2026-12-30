import { notFound } from "next/navigation";
import { Cabeca } from "@/componentes/Cabeca";
import { Monitoramentos, NovoMonitoramento } from "@/componentes/Monitoramentos";
import { dados } from "@/servidor/contexto";
import { envios, modelosDePergunta, monitores } from "@/servidor/espaco";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Monitoramento" };
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p, nutri, pode } = await ficha(id);
  if (!pode("diario")) notFound();
  const d = await dados(async (tx) => { await tx.query("select app.gerar_envios_daqui()"); return { ms: await monitores(tx, id), es: await envios(tx, id), modelos: await modelosDePergunta(tx) }; }), novo = nutri && <NovoMonitoramento paciente={id} modelos={d.modelos} />;
  return <><Cabeca sobre="Monitoramento" titulo={p.nome}>{(d.ms.length > 0 || d.es.length > 0) && novo}</Cabeca><Monitoramentos {...d} nutri={nutri} novo={novo} /></>;
}
