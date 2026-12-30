import { notFound } from "next/navigation";
import { Cabeca } from "@/componentes/Cabeca";
import { Dispensar, ListaGuia } from "@/componentes/Guia";
import { acesso, dados } from "@/servidor/contexto";
import { guiaDe } from "@/servidor/guia";
export const metadata = { title: "Primeiros passos" };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const { passos, fechado } = await dados((tx) => guiaDe(tx)), preciso = passos.filter((p) => !p.opcional), feitos = preciso.filter((p) => p.feito).length;
  return <><Cabeca titulo="Primeiros passos" nota={feitos === preciso.length ? "Tudo pronto para atender." : `${feitos} de ${preciso.length} essenciais prontos. Siga na ordem que quiser: cada passo se marca sozinho.`} />
    <section className="cartela"><progress max={preciso.length} value={feitos} aria-label="Primeiros passos concluídos" /><ListaGuia passos={passos} />{feitos < preciso.length && <Dispensar fechado={fechado} />}</section></>;
}
