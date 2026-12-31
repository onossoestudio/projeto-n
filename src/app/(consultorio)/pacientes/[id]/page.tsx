import { Mic, Stethoscope } from "lucide-react";
import Link from "next/link";
import { MODALIDADE, SITUACAO, TIPO, dataBR, dataISO, diaCurto, diaLongo, hora, idadeTexto, iniciaisDe, maiuscula, telefoneBR } from "@/comum";
import { BotaoAgendar, EditarConsulta } from "@/componentes/Agenda";
import { Cabeca, Cartao, Fila, Vazia } from "@/componentes/Cabeca";
import { SQL_AVULSOS, type Avulso } from "@/nucleo/servicos";
import { AcoesConsulta, Consulta, SQL_CONSULTAS, type LinhaConsulta } from "@/componentes/Consulta";
import { Cuidados, SEM_CUIDADO } from "@/componentes/Cuidados";
import { Duvidas, LinksPaciente, Notas } from "@/componentes/PainelFicha";
import { NovaTarefa, SQL_TAREFAS, Tarefas, type LinhaTarefa } from "@/componentes/Tarefas";
import { falaCom, foraDaFicha } from "@/nucleo/equipe";
import { dados, type Funcao } from "@/servidor/contexto";
import { cuidadoDe } from "@/servidor/cuidados";
import { ficha } from "@/servidor/ficha";

export const metadata = { title: "Consultas" };
type R = { id: string; titulo: string; data: string; estado: string; relatado: string; medido: string; hipotese: string; conduta: string; retomar: string };
const PARTES = [["relatado", "O que foi dito"], ["medido", "O que foi medido"], ["hipotese", "Hipóteses e avaliação"], ["conduta", "Conduta"], ["retomar", "Retomar na próxima"]] as const;

export default async function Consultas({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ consulta?: string }> }) {
  const { id } = await params, { consulta } = await searchParams;
  const { p, funcao, nutri, le, cuida, pode, liberacoes, restricoes } = await ficha(id), hoje = dataISO(new Date()), pessoa = { id, nome: p.nome }, eu = { funcao, restricoes, liberacoes };
  const d = await dados(async (tx) => ({
    avulsos: (await tx.query<Avulso>(SQL_AVULSOS)).rows,
    consultas: (await tx.query<LinhaConsulta>(`${SQL_CONSULTAS} where c.paciente_id = $1 order by c.inicio desc limit 60`, [id])).rows,
    tarefas: (await tx.query<LinhaTarefa>(`${SQL_TAREFAS} and t.paciente_id = $1 order by t.criado_em`, [id])).rows,
    equipe: (await tx.query<{ funcao: Funcao }>("select distinct funcao from app.equipe()")).rows.map((l) => l.funcao),
    cuidado: cuida ? await cuidadoDe(tx, id) : null,
    naAnamnese: pode("anamnese") ? (await tx.query<{ t: string | null }>("select respostas ->> 'alergias' t from app.formulario where paciente_id = $1 and arquivado_em is null and nullif(btrim(respostas ->> 'alergias'), '') is not null order by data desc, criado_em desc limit 1", [id])).rows[0]?.t ?? null : null,
    retomar: pode("prontuario") ? (await tx.query<{ id: string; retomar: string; data: string }>("select id, retomar, data::text from app.registro_clinico where paciente_id = $1 order by data desc, criado_em desc limit 1", [id])).rows[0] : undefined,
  }));
  const tarefas = <section className="cartela"><div className="linha titulo"><h2>Tarefas</h2><NovaTarefa paciente={id} funcoes={d.equipe} /></div><Tarefas lista={d.tarefas} vazio="Nenhuma tarefa aberta para esta pessoa." mostrarFuncao /></section>;
  if (!le) {
    const agora = new Date(), proximas = d.consultas.filter((c) => c.fim >= agora && c.situacao !== "cancelada").reverse(), antes = d.consultas.filter((c) => !proximas.includes(c));
    return <><Cabeca sobre="Pacientes" titulo={p.nome} voltar={["/pacientes", "Voltar para pacientes"]} nota={`${idadeTexto(p)}${p.arquivado_em ? ". Arquivado" : ""}`}>
        {pode("cadastro") && <Link className="botao discreto" href={`/pacientes/${id}/cadastro`}>Editar cadastro</Link>}{(pode("recebimentos") || pode("cadastro")) && <Link className="botao discreto" href={`/pacientes/${id}/programa`}>{pode("recebimentos") ? "Serviços e pagamentos" : "Família"}</Link>}{pode("agenda") && !p.arquivado_em && <BotaoAgendar avulsos={d.avulsos} pessoa={pessoa} hoje={hoje} />}</Cabeca>
      <div className="com-lado"><aside className="pilha"><section className="cartela contato"><span className="iniciais grande" aria-hidden>{iniciaisDe(p.nome)}</span><dl><div><dt>Telefone</dt><dd>{p.telefone ? telefoneBR(p.telefone) : "Não informado"}</dd></div><div><dt>E-mail</dt><dd>{p.email ?? "Não informado"}</dd></div><div><dt>WhatsApp</dt><dd>{p.aceita_whatsapp ? "Autorizado" : "Não autorizado"}</dd></div></dl>{p.anotacao_administrativa && <p className="quebra">{p.anotacao_administrativa}</p>}</section></aside>
        <div className="pilha"><section className="cartela"><h2>Próximos agendamentos</h2>{proximas.length ? <ul className="lista">{proximas.map((c) => <li key={c.id}><Consulta c={c} funcao={funcao} pode={pode("agenda")} /><EditarConsulta avulsos={d.avulsos} c={c} funcao={funcao} pode={pode("agenda")} botao={pode("agenda") ? "Remarcar ou editar" : "Ver agendamento"} /></li>)}</ul> : <p className="vazio">Nenhum horário marcado.</p>}
            {antes.length > 0 && <details><summary>Anteriores</summary><ul className="lista">{antes.map((c) => <li key={c.id}><Consulta c={c} funcao={funcao} pode={pode("agenda")} /></li>)}</ul></details>}</section>
          {!p.arquivado_em && falaCom(eu) && <LinksPaciente p={p} nutri={false} pre={pode("pre_consulta")} />}{tarefas}
          <section className="cartela"><h2>O que fica com a nutricionista</h2><p className="suave">{p.recusa_estagiaria && !pode("recusas") ? "Esta pessoa pediu que só a nutricionista cuide do atendimento." : `${foraDaFicha(eu)} não aparecem para você.`} Se precisar de algo de lá, peça por uma tarefa.</p></section></div></div></>;
  }
  const agora = new Date(), aberta = d.consultas.find((c) => c.id === consulta) ?? d.consultas.find((c) => c.situacao !== "cancelada" && c.inicio <= agora) ?? d.consultas.at(0);
  const registro = aberta && pode("prontuario") ? await dados(async (tx) => (await tx.query<R>("select id, titulo, data::text, estado, relatado, medido, hipotese, conduta, retomar from app.registro_clinico where paciente_id = $1 and (consulta_id = $2 or consulta_id is null and data = $3::date) order by consulta_id is null, criado_em desc limit 1", [id, aberta.id, dataISO(aberta.inicio)])).rows[0]) : undefined;
  const mesmoDia = aberta ? await dados(async (tx) => (await tx.query<{ que: string; rota: string }>(`select 'Avaliação física' que, 'avaliacoes/' || id rota from app.avaliacao where $3 and paciente_id = $1 and data = $2::date and arquivado_em is null
      union all select 'Exames', 'exames/' || id from app.coleta where $4 and paciente_id = $1 and data = $2::date and arquivado_em is null
      union all select titulo, 'anamnese/' || id from app.formulario where $5 and paciente_id = $1 and data = $2::date and tipo = 'anamnese' and arquivado_em is null`, [id, dataISO(aberta.inicio), pode("avaliacoes"), pode("exames"), pode("anamnese")])).rows) : [];
  const marcar = pode("agenda") && !p.arquivado_em;
  return (
    <>
      <Cabeca sobre="Consultas" titulo={p.nome}>{nutri && <Link className="botao discreto" href={`/pacientes/${id}/gravacoes`}><Mic size={16} aria-hidden />Gravações</Link>}</Cabeca>
      <div className="com-painel"><div className="pilha">
        {aberta ? <><Fila rola novo={marcar && <BotaoAgendar avulsos={d.avulsos} pessoa={pessoa} hoje={hoje} classe="" botao="Nova consulta" />}>{d.consultas.map((c) => <Cartao key={c.id} href={`/pacientes/${id}?consulta=${c.id}`} atual={c.id === aberta.id} sobre={TIPO[c.tipo]} titulo={diaCurto(c.inicio)}><span className={`situacao ${c.situacao}`}>{SITUACAO[c.situacao]}</span></Cartao>)}</Fila>
          <section className="cartela detalhe"><div className="linha titulo"><div><p className="sobre">{TIPO[aberta.tipo]}, {MODALIDADE[aberta.modalidade]!.toLowerCase()}{aberta.servico && `. ${aberta.servico}`}</p><h2>{maiuscula(diaLongo(aberta.inicio))}, {hora(aberta.inicio)}</h2><span className={`situacao ${aberta.situacao}`}>{SITUACAO[aberta.situacao]}</span></div><EditarConsulta avulsos={d.avulsos} c={aberta} funcao={funcao} pode={pode("agenda")} botao={pode("agenda") && (aberta.situacao === "agendada" || aberta.situacao === "confirmada") ? "Remarcar ou editar" : "Ver agendamento"} /></div>
            <AcoesConsulta c={aberta} funcao={funcao} pode={pode("agenda")} />{aberta.observacao && <p className="quebra">{aberta.observacao}</p>}
            {pode("prontuario") && (registro ? <><div className="linha titulo sep"><h3>Registro {registro.estado === "revisado" ? "revisado" : "em rascunho"}</h3><Link className="botao discreto" href={`/pacientes/${id}/prontuario/${registro.id}`}>{registro.estado === "rascunho" && nutri ? "Continuar" : "Abrir"}</Link></div>
              <div className="duas-colunas">{PARTES.filter(([k]) => registro[k].trim()).map(([k, t]) => <div key={k}><h3>{t}</h3><p className="quebra">{registro[k]}</p></div>)}</div>{!PARTES.some(([k]) => registro[k].trim()) && <p className="vazio">O registro ainda está em branco.</p>}</>
              : <p className="vazio">Nada registrado nesta consulta.{nutri && aberta.situacao !== "cancelada" && " Use Iniciar atendimento para abrir o registro dela."}</p>)}
            {mesmoDia.length > 0 && <p className="acoes">{mesmoDia.map((m) => <Link key={m.rota} className="botao discreto" href={`/pacientes/${id}/${m.rota}`}>{m.que}</Link>)}</p>}</section></>
          : <section className="cartela"><Vazia icone={<Stethoscope size={24} />} titulo="Nenhuma consulta ainda" acoes={marcar && <BotaoAgendar avulsos={d.avulsos} pessoa={pessoa} hoje={hoje} />}>{marcar ? nutri ? "Marque a primeira, ou use Iniciar atendimento para registrar uma agora." : "Marque a primeira." : "As consultas marcadas aparecem aqui."}</Vazia></section>}
        {tarefas}
      </div>
      <aside className="pilha">
        {d.retomar?.retomar && <section className="cartela"><h2>Retomar na próxima</h2><p className="quebra">{d.retomar.retomar}</p><p className="suave pequeno">Da consulta de {dataBR(d.retomar.data)}. <Link href={`/pacientes/${id}/prontuario/${d.retomar.id}`}>Abrir registro</Link></p></section>}
        {!nutri && !pode("cadastro") && falaCom(eu) && !p.arquivado_em && <LinksPaciente p={p} nutri={false} pre={pode("pre_consulta")} />}
        {cuida && <Cuidados paciente={id} c={d.cuidado ?? SEM_CUIDADO} nutri={nutri} naAnamnese={d.naAnamnese?.slice(0, 300) ?? null} />}
        {!nutri && pode("notas") && <Notas paciente={id} nutri={false} />}
        {pode("prontuario") && <Duvidas paciente={id} nutri={nutri} />}
      </aside></div>
    </>
  );
}
