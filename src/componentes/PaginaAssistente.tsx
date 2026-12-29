import { MessageSquarePlus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { diaCurto } from "@/comum";
import { arquivarConversa, type Mensagem } from "@/servidor/acoes-ia";
import { dados } from "@/servidor/contexto";
import { MOTORES } from "@/nucleo/motores";
import { nomeDoMotor } from "@/servidor/ia";
import { Assistente } from "./Assistente";
import { Cabeca } from "./Cabeca";
import { Formulario } from "./Formulario";
export async function PaginaAssistente({ paciente, conversa }: { paciente: string | null; conversa?: string }) {
  if (conversa && !z.uuid().safeParse(conversa).success) notFound();
  const d = await dados(async (tx, q) => q.funcao !== "nutricionista" ? null : {
    motor: await nomeDoMotor(tx),
    nome: paciente ? (await tx.query<{ nome: string }>("select nome from app.paciente where id = $1", [paciente])).rows[0]?.nome : null,
    aberta: conversa ? (await tx.query<{ id: string; mensagens: Mensagem[]; paciente_id: string | null; nome: string | null }>("select c.id, c.mensagens, c.paciente_id, p.nome from app.conversa c left join app.paciente p on p.id = c.paciente_id where c.id = $1 and ($2::uuid is null or c.paciente_id = $2::uuid)", [conversa, paciente])).rows[0] : null,
    lista: (await tx.query<{ id: string; titulo: string; nome: string | null; atualizado_em: Date }>("select c.id, c.titulo, p.nome, c.atualizado_em from app.conversa c left join app.paciente p on p.id = c.paciente_id where ($1::uuid is null or c.paciente_id = $1::uuid) and c.arquivado_em is null order by c.atualizado_em desc limit 30", [paciente])).rows,
    pode: !paciente || (await tx.query<{ ok: boolean }>("select app.consentiu($1, 'uso_de_ia') ok", [paciente])).rows[0]!.ok });
  if (!d || (conversa && !d.aberta)) notFound();
  const base = paciente ? `/pacientes/${paciente}/assistente` : "/assistente";
  return <><Cabeca sobre={paciente ? "Assistente" : "Inteligência artificial"} titulo={d.nome ?? "Assistente"} />
    <div className="com-lado"><aside className="cartela lado conversas"><Link className="botao" href={base}><MessageSquarePlus size={16} aria-hidden />Nova conversa</Link>
        {d.lista.length ? <ul>{d.lista.map((c) => <li key={c.id} aria-current={c.id === d.aberta?.id ? "true" : undefined}><Link href={`${base}?conversa=${c.id}`}><b className="reservado">{c.titulo}</b><small>{!paciente && c.nome && <><span className="reservado">{c.nome}</span>, </>}{diaCurto(c.atualizado_em)}</small></Link><Formulario acao={arquivarConversa} botao="Arquivar" tipo="discreto"><input type="hidden" name="id" value={c.id} /></Formulario></li>)}</ul> : <p className="suave pequeno">As conversas ficam guardadas aqui.</p>}</aside>
      <section className="cartela chat"><p className="suave pequeno">{paciente ? "Lê esta ficha, sem nome nem contato. Não muda nada sozinho." : "Lê a ficha de quem você citar, uma por vez, sem nome nem contato. Não muda nada sozinho."} Pode errar: confira antes de usar.</p>
        {d.motor && MOTORES[d.motor].soDemo && <p className="aviso">Pelo {d.motor}: só pacientes de demonstração. <Link href="/ajustes/ia">Trocar a IA</Link></p>}
        {!d.motor && <p className="aviso">Sem chave de IA. As respostas são de teste. <Link href="/ajustes/ia">Colocar a chave</Link></p>}
        {d.pode ? <Assistente key={d.aberta?.id ?? "nova"} paciente={paciente ?? d.aberta?.paciente_id ?? null} nome={d.nome ?? d.aberta?.nome ?? ""} fixa={!!paciente} conversa={d.aberta?.id ?? null} inicial={d.aberta?.mensagens ?? []} />
          : <p className="aviso">Este paciente ainda não autorizou o uso de inteligência artificial. <Link href={`/pacientes/${paciente}/cadastro#termos`}>Registrar o termo</Link></p>}</section></div></>;
}
