import Link from "next/link";
import { notFound } from "next/navigation";
import { Cabeca } from "@/componentes/Cabeca";
import { Conversa, type Recado } from "@/componentes/Conversa";
import { lerRecadosDe, mandarRecadoPara } from "@/servidor/acoes-app";
import { dados } from "@/servidor/contexto";
import { SQL_ACESSO, type AcessoApp } from "@/servidor/espaco";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Chat" };
const POR = 80;
export default async function P({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ antes?: string }> }) {
  const { id } = await params, { antes: a } = await searchParams, antes = a && !Number.isNaN(Date.parse(a)) ? a : null, { p, nutri } = await ficha(id);
  if (!nutri) notFound();
  const d = await dados(async (tx) => ({
    l: (await tx.query<Recado>("select id, da_equipe equipe, texto, criado_em em, lido_em is not null lido from app.recado where paciente_id = $1 and ($2::timestamptz is null or criado_em < $2) order by criado_em desc limit $3", [id, antes, POR + 1])).rows,
    a: (await tx.query<AcessoApp>(`${SQL_ACESSO} and a.paciente_id = $1`, [id])).rows[0], aberta: (await tx.query<{ c: boolean }>("select conversa c from app.ajuste_app where paciente_id = $1", [id])).rows[0]?.c ?? true,
  }));
  const lista = d.l.slice(0, POR).reverse(), usa = d.a?.situacao === "ativo";
  return <><Cabeca sobre="Chat" titulo={p.nome} />
    {!d.aberta && <p className="aviso">O chat está desligado: a pessoa lê o que você mandar, mas não escreve. <Link href={`/pacientes/${id}/aplicativo`}>Mudar em Acesso e entregas</Link></p>}
    <div className="cartela">{d.l.length > POR && <p><Link className="botao discreto" href={`?antes=${encodeURIComponent(lista[0]!.em.toISOString())}`}>Ver mais antigas</Link></p>}
      <Conversa lista={lista} eu="equipe" enviar={mandarRecadoPara.bind(null, id)} ler={lerRecadosDe.bind(null, id)} fechada={usa ? undefined : "Este paciente não usa o aplicativo agora. Envie o convite em Acesso e entregas."} /></div></>;
}
