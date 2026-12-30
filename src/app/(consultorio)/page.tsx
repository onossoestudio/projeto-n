import { FUSO, dataISO, diaCurto } from "@/comum";
import Link from "next/link";
import { Agenda } from "@/componentes/Agenda";
import { Carteira, type NaCarteira, type PreConsulta } from "@/componentes/Carteira";
import { NovaTarefa, SQL_TAREFAS, Tarefas, type LinhaTarefa } from "@/componentes/Tarefas";
import { ListaCobrancas, cobrancasDe } from "@/componentes/ListaCobrancas";
import { CartaoGuia } from "@/componentes/Guia";
import { guiaDe } from "@/servidor/guia";
import { Resumo } from "@/componentes/Resumo";
import { resumoDe } from "@/servidor/resumo";
import { feed } from "@/servidor/espaco";
import { abrirPelo, agendaDe } from "@/servidor/agenda";
import { dados, type Funcao } from "@/servidor/contexto";
import { permite } from "@/nucleo/equipe";
export const metadata = { title: "Início" };

export default async function Inicio({ searchParams }: { searchParams: Promise<{ dia?: string; ver?: string; novo?: string }> }) {
  const p = await searchParams;
  const { funcao: f, cadastra, diario, agenda, resumo, guia, lista, pre, cobrancas, tarefas, equipe } = await dados(async (tx, quem) => ({
    funcao: quem.funcao, cadastra: permite(quem, "cadastro"), diario: !permite(quem, "diario") ? [] : await feed(tx, { limite: 6 }),
    agenda: await agendaDe(tx, quem, p), resumo: await resumoDe(tx, quem), guia: quem.funcao === "nutricionista" ? await guiaDe(tx) : null,
    lista: (await tx.query<NaCarteira>(`select * from (select p.id, p.nome, extract(year from age(p.nascimento))::int idade, p.tags, p.arquivado_em is not null arquivado,
        (select max((c.inicio at time zone $1)::date)::text from app.consulta c where c.paciente_id = p.id and c.situacao = 'realizada') ultima,
        (select min((c.inicio at time zone $1)::date)::text from app.consulta c where c.paciente_id = p.id and c.situacao in ('agendada','confirmada') and c.inicio > now()) proxima,
        row_number() over (partition by p.arquivado_em is not null order by lower(p.nome)) n from app.paciente p) x where n <= 300 order by lower(nome)`, [FUSO])).rows,
    pre: !permite(quem, "agenda") ? [] : [
      ...(await tx.query<{ id: string; nome: string; criado_em: Date }>("select id, nome, criado_em from app.pedido_horario where situacao = 'novo' and inicio > now() order by criado_em")).rows.map((x): PreConsulta => ({ chave: x.id, nome: x.nome, nota: `Pediu horário em ${diaCurto(x.criado_em)}`, href: "/agenda/pedidos" })),
      // Respostas são dado clínico: sem a chave, a secretária não recebe nem a lista.
      ...(!permite(quem, "anamnese") ? [] : (await tx.query<{ id: string; paciente_id: string; nome: string; criado_em: Date }>("select f.id, f.paciente_id, p.nome, f.criado_em from app.formulario f join app.paciente p on p.id = f.paciente_id where f.tipo = 'pre_consulta' and f.arquivado_em is null and p.arquivado_em is null and f.criado_em > now() - interval '30 days' order by f.criado_em desc")).rows.map((x): PreConsulta => ({ chave: x.id, nome: x.nome, nota: `Respondeu em ${diaCurto(x.criado_em)}`, href: `/pacientes/${x.paciente_id}/questionarios/${x.id}` }))),
    ],
    cobrancas: !permite(quem, "recebimentos") ? [] : await cobrancasDe(tx),
    tarefas: (await tx.query<LinhaTarefa>(`${SQL_TAREFAS} order by t.prazo nulls last, t.criado_em limit 100`)).rows,
    equipe: (await tx.query<{ funcao: Funcao }>("select distinct funcao from app.equipe()")).rows.map((l) => l.funcao),
  }));
  // Quem não tem secretária ou estagiária recebe também a fila delas.
  const minhas = tarefas.filter((t) => t.destinada_a === f || (f === "nutricionista" && !equipe.includes(t.destinada_a))), daEquipe = tarefas.filter((t) => !minhas.includes(t));
  return (
    <div className="inicio"><h1 className="armadilha">Início, {diaCurto(new Date(`${dataISO(new Date())}T15:00:00Z`))}</h1>
      <div className="pilha">
        <Resumo r={resumo} cobrancas={cobrancas.length} />
        {guia && !guia.fechado && <CartaoGuia passos={guia.passos} />}
        <Carteira lista={lista} pre={pre} podeCadastrar={cadastra} verPre={agenda.pode} configurar={f === "nutricionista"} />
        <section className="cartela" id="tarefas"><div className="linha titulo"><h2>Tarefas</h2><NovaTarefa funcoes={equipe} /></div>
          <Tarefas lista={minhas} vazio="Nenhuma tarefa aberta." />
          {f === "nutricionista" && daEquipe.length > 0 && <><p className="sobre">Com a equipe</p><Tarefas lista={daEquipe} vazio="" mostrarFuncao /></>}</section>
        {cobrancas.length > 0 && <section className="cartela" id="cobrancas"><div className="linha titulo"><h2>Cobranças</h2><Link href="/gestao/cobrancas">Ver tudo</Link></div><ListaCobrancas lista={cobrancas.slice(0, 5)} /></section>}
        {diario.length > 0 && <section className="cartela"><div className="linha titulo"><h2>Diário</h2><Link href="/diario">Ver tudo</Link></div><ul className="mosaico">{diario.map((r) => <li key={r.id}><Link href={`/pacientes/${r.paciente_id}/diario`} title={r.nome}>{r.arquivo_id ? <img src={`/api/arquivos/${r.arquivo_id}`} alt={`Registro de ${r.nome}`} loading="lazy" /> : <span className="sem-foto">{r.comentario}</span>}</Link></li>)}</ul></section>}
      </div>
      <Agenda a={agenda} base="/" abrir={agenda.pode ? abrirPelo(p) : null} />
    </div>
  );
}
