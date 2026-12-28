import { MessageSquarePlus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { diaCurto } from "@/comum";
import { arquivarConversa, type Mensagem } from "@/servidor/acoes-ia";
import { dados } from "@/servidor/contexto";
import { iaLigada } from "@/servidor/ia";
import { Assistente } from "./Assistente";
import { Cabeca } from "./Cabeca";
import { Formulario } from "./Formulario";
export async function PaginaAssistente({ paciente, conversa }: { paciente: string | null; conversa?: string }) {
  if (conversa && !z.uuid().safeParse(conversa).success) notFound();
  const d = await dados(async (tx, q) => q.funcao !== "nutricionista" ? null : {
    nome: paciente ? (await tx.query<{ nome: string }>("select nome from app.paciente where id = $1", [paciente])).rows[0]?.nome : null,
    aberta: conversa ? (await tx.query<{ id: string; mensagens: Mensagem[] }>("select id, mensagens from app.conversa where id = $1 and paciente_id is not distinct from $2::uuid", [conversa, paciente])).rows[0] : null,
    lista: (await tx.query<{ id: string; titulo: string; atualizado_em: Date }>("select id, titulo, atualizado_em from app.conversa where paciente_id is not distinct from $1::uuid and arquivado_em is null order by atualizado_em desc limit 30", [paciente])).rows,
    pode: !paciente || (await tx.query<{ ok: boolean }>("select app.consentiu($1, 'uso_de_ia') ok", [paciente])).rows[0]!.ok });
  if (!d || (conversa && !d.aberta)) notFound();
  const base = paciente ? `/pacientes/${paciente}/assistente` : "/assistente";
  return <><Cabeca sobre={paciente ? "Assistente" : "Inteligência artificial"} titulo={d.nome ?? "Assistente"} />
    <div className="com-lado"><aside className="cartela lado conversas"><Link className="botao" href={base}><MessageSquarePlus size={16} aria-hidden />Nova conversa</Link>
        {d.lista.length ? <ul>{d.lista.map((c) => <li key={c.id} aria-current={c.id === d.aberta?.id ? "true" : undefined}><Link href={`${base}?conversa=${c.id}`}><b className="reservado">{c.titulo}</b><small>{diaCurto(c.atualizado_em)}</small></Link><Formulario acao={arquivarConversa} botao="Arquivar" tipo="discreto"><input type="hidden" name="id" value={c.id} /></Formulario></li>)}</ul> : <p className="suave pequeno">As conversas ficam guardadas aqui.</p>}</aside>
      <section className="cartela chat"><p className="suave pequeno">{paciente ? "Lê só esta ficha, sem nome nem contato. Não muda nada sozinho." : "Não lê nenhuma ficha."} Pode errar: confira antes de usar.</p>
        {iaLigada() === "Gemini" && <p className="aviso">Piloto com o Gemini: use só dados fictícios. O Google pode ler o que é enviado.</p>}
        {!iaLigada() && <p className="aviso">Sem chave de IA configurada. As respostas são de teste.</p>}
        {d.pode ? <Assistente key={d.aberta?.id ?? "nova"} paciente={paciente} conversa={d.aberta?.id ?? null} inicial={d.aberta?.mensagens ?? []} />
          : <p className="aviso">Este paciente ainda não autorizou o uso de inteligência artificial. <Link href={`/pacientes/${paciente}/cadastro#termos`}>Registrar o termo</Link></p>}</section></div></>;
}
