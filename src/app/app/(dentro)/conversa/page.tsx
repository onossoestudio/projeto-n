import Link from "next/link";
import { Cabeca } from "@/componentes/Cabeca";
import { Conversa, type Recado } from "@/componentes/Conversa";
import { lerRecados, mandarRecado } from "@/servidor/acoes-paciente";
import { doPaciente, inicio } from "@/servidor/paciente";
export const metadata = { title: "Chat" };
const POR = 60;
export default async function P({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  const { antes: a } = await searchParams, antes = a && !Number.isNaN(Date.parse(a)) ? a : null, i = await inicio();
  const l = await doPaciente(async (tx) => (await tx.query<Recado>("select * from app.pac_recados($1, $2)", [antes, POR + 1])).rows), lista = l.slice(0, POR).reverse();
  return <><Cabeca titulo="Chat" nota={`Só ${i.profissional} lê e responde, quando estiver disponível.`} voltar={["/app/comunicacao", "Voltar para a comunicação"]} />
    {l.length > POR && <p><Link className="botao discreto" href={`/app/conversa?antes=${encodeURIComponent(lista[0]!.em.toISOString())}`}>Ver mais antigas</Link></p>}
    <Conversa lista={lista} eu="paciente" enviar={mandarRecado} ler={lerRecados} fechada={i.conversa ? undefined : `A conversa está fechada por aqui.${i.contato ? ` Contato do consultório: ${i.contato}.` : ""}`} />
    <p className="suave pequeno">O chat não é canal de urgência. Se estiver passando mal, ligue para o SAMU, 192, ou procure atendimento.</p></>;
}
