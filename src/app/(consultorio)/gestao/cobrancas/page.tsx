import { notFound } from "next/navigation";
import { ListaCobrancas, cobrancasDe } from "@/componentes/ListaCobrancas";
import { ANTECEDENCIA, REPETIR } from "@/nucleo/cobranca";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Cobranças" };
export default async function Cobrancas() {
  if ((await acesso()).funcao === "estagiaria") notFound();
  const lista = await dados(cobrancasDe);
  return <section className="bloco"><h2>Para cobrar agora</h2><p className="suave">Entra aqui quem vence em até {ANTECEDENCIA} dias ou já atrasou. Depois de marcar como enviada, sai da lista. Se continuar em aberto, volta quando atrasar e, daí em diante, a cada {REPETIR} dias.</p>
    {lista.length ? <ListaCobrancas lista={lista} /> : <p className="vazio">Nenhuma cobrança para enviar hoje.</p>}</section>;
}
