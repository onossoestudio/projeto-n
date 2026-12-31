import { Plus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { FUSO, diaCurto } from "@/comum";
import { arquivarConversa, type Mensagem } from "@/servidor/acoes-ia";
import { dados } from "@/servidor/contexto";
import { permite } from "@/nucleo/equipe";
import { MOTORES } from "@/nucleo/motores";
import { nomeDoMotor } from "@/servidor/ia";
import { transcricaoLigada } from "@/servidor/transcricao";
import { Assistente, type Conectavel } from "./Assistente";
import { Cabeca } from "./Cabeca";
import { Formulario } from "./Formulario";
type Ver = "geral" | "pacientes" | "";
const saudar = (nome: string) => { const h = Number(new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "numeric", hourCycle: "h23" }).format(new Date())); return `${h < 5 || h >= 18 ? "Boa noite" : h < 12 ? "Bom dia" : "Boa tarde"}, ${nome.split(" ")[0]}`; };
export async function PaginaAssistente({ paciente, conversa, ver: pedido }: { paciente: string | null; conversa?: string; ver?: string }) {
  if (conversa && !z.uuid().safeParse(conversa).success) notFound();
  const ver: Ver = !paciente && (pedido === "geral" || pedido === "pacientes") ? pedido : "";
  const d = await dados(async (tx, q) => !permite(q, "assistente") ? null : {
    eu: q.nome, funcao: q.funcao, cadastra: permite(q, "cadastro"), anexa: permite(q, "prontuario"), motor: await nomeDoMotor(tx),
    nome: paciente ? (await tx.query<{ nome: string }>("select nome from app.paciente where id = $1", [paciente])).rows[0]?.nome : null,
    aberta: conversa ? (await tx.query<{ id: string; mensagens: Mensagem[]; paciente_id: string | null; nome: string | null }>("select c.id, c.mensagens, c.paciente_id, p.nome from app.conversa c left join app.paciente p on p.id = c.paciente_id where c.id = $1 and ($2::uuid is null or c.paciente_id = $2::uuid)", [conversa, paciente])).rows[0] : null,
    lista: (await tx.query<{ id: string; titulo: string; nome: string | null; atualizado_em: Date }>("select c.id, c.titulo, p.nome, c.atualizado_em from app.conversa c left join app.paciente p on p.id = c.paciente_id where ($1::uuid is null or c.paciente_id = $1::uuid) and ($2 = '' or (c.paciente_id is null) = ($2 = 'geral')) and c.arquivado_em is null order by c.atualizado_em desc limit 30", [paciente, ver])).rows,
    pessoas: paciente ? [] : (await tx.query<{ id: string; nome: string; demonstracao: boolean; ok: boolean }>("select id, nome, demonstracao, app.consentiu(id, 'uso_de_ia') ok from app.paciente where arquivado_em is null order by lower(nome)")).rows,
    pode: !paciente || (await tx.query<{ ok: boolean }>("select app.consentiu($1, 'uso_de_ia') ok", [paciente])).rows[0]!.ok });
  if (!d || (conversa && !d.aberta)) notFound();
  const base = paciente ? `/pacientes/${paciente}/assistente` : "/assistente", nutri = d.funcao === "nutricionista", soDemo = !!d.motor && MOTORES[d.motor].soDemo;
  const pessoas = d.pessoas.map((p): Conectavel => ({ id: p.id, nome: p.nome, ...(!p.ok ? { trava: "termo" } : soDemo && !p.demonstracao ? { trava: "demo" } : {}) }));
  const sufixo = ver ? `&ver=${ver}` : "";
  return <><Cabeca sobre={paciente ? "Assistente" : "Inteligência artificial"} titulo={d.nome ?? "Assistente"} />
    <div className="com-lado"><aside className="cartela lado conversas"><div className="linha titulo"><h2>Conversas</h2><Link className="icone" href={ver ? `${base}?ver=${ver}` : base} aria-label="Nova conversa" title="Nova conversa"><Plus size={20} aria-hidden /></Link></div>
        {!paciente && <nav className="alternar largo" aria-label="Quais conversas">{([["", "Todas"], ["geral", "Gerais"], ["pacientes", "Pacientes"]] as const).map(([v, n]) => <Link key={v} href={v ? `${base}?ver=${v}` : base} aria-current={v === ver ? "true" : undefined}>{n}</Link>)}</nav>}
        {d.lista.length ? <ul>{d.lista.map((c) => <li key={c.id} aria-current={c.id === d.aberta?.id ? "true" : undefined}><Link href={`${base}?conversa=${c.id}${sufixo}`}><b className="reservado">{c.titulo}</b><small>{!paciente && c.nome && <><span className="reservado">{c.nome}</span>, </>}{diaCurto(c.atualizado_em)}</small></Link><Formulario acao={arquivarConversa} botao="Excluir" tipo="discreto"><input type="hidden" name="id" value={c.id} /></Formulario></li>)}</ul> : <p className="suave pequeno">Nenhuma conversa ainda. Elas ficam guardadas aqui.</p>}</aside>
      <section className="cartela chat">
        {d.pode ? <Assistente nutri={nutri} cadastra={d.cadastra} anexa={d.anexa} key={`${d.aberta?.id ?? "nova"}`} voz={!!transcricaoLigada()} saudacao={saudar(d.eu)} pessoas={paciente ? undefined : pessoas} paciente={paciente ?? d.aberta?.paciente_id ?? null} nome={d.nome ?? d.aberta?.nome ?? ""} fixa={!!paciente} conversa={d.aberta?.id ?? null} inicial={d.aberta?.mensagens ?? []} />
          : <p className="aviso">Este paciente ainda não autorizou o uso de inteligência artificial. {d.cadastra && <Link href={`/pacientes/${paciente}/cadastro#termos`}>Registrar o termo</Link>}</p>}
        <p className="chat-pe">{d.motor ? <>Pelo {d.motor}{soDemo && ", só com pacientes de demonstração"}. {nutri && <><Link href="/ajustes/ia">Trocar a IA</Link>. </>}</> : <>Sem chave de IA: as respostas são de teste. {nutri && <><Link href="/ajustes/ia">Colocar a chave</Link>. </>}</>}{nutri ? "Lê a ficha" : "Lê só o que você já pode ver"}, sem nome nem contato, e não muda nada sozinha. Pode errar: confira antes de usar.</p></section></div></>;
}
