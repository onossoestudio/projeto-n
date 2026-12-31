import Link from "next/link";
import { notFound } from "next/navigation";
import { FUSO, TIPO, dataBR, dataISO, diaLongo, hora, idadeTexto, maiuscula, num } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { orientacoesDe } from "@/nucleo/interacoes";
import { posicao, type Resultado } from "@/nucleo/exames";
import { montarQuadro, parear, type Avaliada } from "@/nucleo/evolucao";
import { CAMPOS } from "@/nucleo/medidas";
import { dados } from "@/servidor/contexto";
import { cuidadoDe } from "@/servidor/cuidados";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Preparo da consulta" };
const plural = (n: number, um: string, varios: string) => (n === 1 ? `1 ${um}` : `${n} ${varios}`);
/** O que mudou desde a última consulta, em uma tela. Cada parte só é lida por quem tem acesso a ela. */
export default async function Preparo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p, le, cuida, pode } = await ficha(id), hoje = dataISO(new Date());
  if (!le) notFound();
  const d = await dados(async (tx) => {
    const um = async <T extends Record<string, unknown>>(ok: boolean, sql: string, v: unknown[] = [id]) => (ok ? (await tx.query<T>(sql, v)).rows : []);
    const ultima = (await um<{ dia: string; tipo: string }>(true, "select (inicio at time zone $2)::date::text dia, tipo from app.consulta where paciente_id = $1 and situacao = 'realizada' and (inicio at time zone $2)::date < $3::date order by inicio desc limit 1", [id, FUSO, hoje]))[0];
    const proxima = (await um<{ inicio: Date; tipo: string; online: boolean }>(true, "select inicio, tipo, modalidade = 'online' online from app.consulta where paciente_id = $1 and situacao in ('agendada', 'confirmada') and fim > now() order by inicio limit 1"))[0];
    const desde = ultima?.dia ?? "1900-01-01", des = [id, desde];
    return { ultima, proxima, cuidado: cuida ? await cuidadoDe(tx, id) : null,
      registro: (await um<{ id: string; data: string; conduta: string; retomar: string }>(pode("prontuario"), "select id, data::text, conduta, retomar from app.registro_clinico where paciente_id = $1 and data < $2::date order by data desc, criado_em desc limit 1", [id, hoje]))[0],
      avaliacoes: await um<{ id: string; data: string; medidas: Record<string, number>; metodo: string; protocolo: string | null; gordura: string | null }>(pode("avaliacoes"), "select id, data::text, medidas, metodo, protocolo, gordura from app.avaliacao where paciente_id = $1 and arquivado_em is null and metodo <> 'foto' order by data desc, criado_em desc limit 2"),
      coletas: await um<{ id: string; data: string; laboratorio: string | null; resultados: Resultado[] }>(pode("exames"), "select id, data::text, laboratorio, resultados from app.coleta where paciente_id = $1 and arquivado_em is null and (criado_em at time zone 'America/Sao_Paulo')::date >= $2::date order by data desc limit 3", des),
      diario: (await um<{ total: number; dias: number; fotos: number; exercicios: number }>(pode("diario"), "select count(*) filter (where categoria <> 'agua')::int total, count(distinct (quando at time zone 'America/Sao_Paulo')::date)::int dias, count(*) filter (where com_foto)::int fotos, count(*) filter (where categoria = 'exercicio')::int exercicios from app.registro_diario where paciente_id = $1 and (quando at time zone 'America/Sao_Paulo')::date >= $2::date", des))[0],
      falas: await um<{ id: string; quando: Date; refeicao: string | null; comentario: string }>(pode("diario"), "select id, quando, refeicao, comentario from app.registro_diario where paciente_id = $1 and (quando at time zone 'America/Sao_Paulo')::date >= $2::date and length(btrim(coalesce(comentario, ''))) > 0 order by quando desc limit 4", des),
      envios: (await um<{ respondidos: number; total: number }>(pode("diario"), "select count(*) filter (where respondido_em is not null)::int respondidos, count(*)::int total from app.envio_monitoramento where paciente_id = $1 and dia >= $2::date", des))[0],
      respostas: await um<{ id: string; titulo: string; data: string; tipo: string }>(pode("anamnese"), "select id, titulo, data::text, tipo from app.formulario where paciente_id = $1 and arquivado_em is null and (criado_em at time zone 'America/Sao_Paulo')::date >= $2::date order by data desc limit 5", des),
      plano: (await um<{ id: string; nome: string; em: string }>(pode("planos"), "select id, nome, (liberado_em at time zone 'America/Sao_Paulo')::date::text em from app.plano where paciente_id = $1 and liberado_em is not null and arquivado_em is null order by liberado_em desc limit 1"))[0],
      tarefas: await um<{ id: string; titulo: string }>(true, "select id, titulo from app.tarefa where paciente_id = $1 and concluida_em is null order by prazo nulls last limit 6"),
      programa: (await um<{ nome: string; fim: string; saldo: number }>(pode("recebimentos"), "select x.nome, x.fim::text, x.consultas - (select count(*) from app.programa_uso u where u.programa_paciente_id = x.id)::int saldo from app.programa_paciente x where x.paciente_id = $1 and x.encerrado_em is null and x.fim >= $2::date order by x.fim limit 1", [id, hoje]))[0] };
  });
  const base = `/pacientes/${id}`, par = [...d.avaliacoes].reverse().map((a): Avaliada => ({ ...a, gordura: a.gordura === null ? null : Number(a.gordura) }));
  const mudou = par.length === 2 ? parear(montarQuadro(par, CAMPOS, []), 0, 1) : null, atual = d.avaliacoes[0], linhas = (mudou?.linhas ?? []).filter((l) => l.diferenca !== 0);
  const fora = (c: (typeof d.coletas)[number]) => c.resultados.filter((r) => { const x = posicao(r); return x && x !== "Dentro da faixa"; });
  const c = d.cuidado, remedios = c?.medicamentos ?? [], lembretes = orientacoesDe(remedios);
  return <><Cabeca sobre="Preparo da consulta" titulo={p.nome} nota={d.proxima ? `${maiuscula(diaLongo(d.proxima.inicio))}, ${hora(d.proxima.inicio)}. ${TIPO[d.proxima.tipo]}${d.proxima.online ? ", online" : ""}` : "Nenhuma consulta marcada"} />
    <p className="suave">{d.ultima ? `O que chegou desde ${dataBR(d.ultima.dia)}, data da última consulta.` : "Primeira consulta: aqui está tudo o que já chegou."} {idadeTexto(p)}.</p>
    <div className="preparo">
      {(d.registro?.retomar || d.registro?.conduta) && <section className="cartela toda"><div className="linha titulo"><h2>Combinados</h2><Link href={`${base}/prontuario/${d.registro.id}`}>Abrir registro de {dataBR(d.registro.data)}</Link></div>
        <div className="duas-colunas">{d.registro.retomar && <div><h3>Retomar agora</h3><p className="quebra">{d.registro.retomar}</p></div>}{d.registro.conduta && <div><h3>Conduta anterior</h3><p className="quebra">{d.registro.conduta}</p></div>}</div></section>}
      {pode("avaliacoes") && <section className="cartela"><div className="linha titulo"><h2>Medidas</h2><Link href={`${base}/avaliacoes`}>Ver tudo</Link></div>
        {c?.sem_peso && <p className="aviso">O combinado é não falar de peso com esta pessoa.</p>}
        {mudou ? <><p className="suave pequeno">De {dataBR(par[0]!.data)} a {dataBR(par[1]!.data)}</p>{linhas.length ? <dl className="mudancas">{linhas.slice(0, 7).map((l) => <div key={l.nome}><dt>{l.nome}</dt><dd className="numero"><span className="suave">{num(l.antes)}</span> <b>{num(l.depois)}</b> <span>{l.diferenca > 0 ? "+" : ""}{num(l.diferenca)}</span></dd></div>)}</dl> : <p className="vazio">Sem diferença entre as duas.</p>}
          {mudou.metodosDiferentes && <p className="suave pequeno">A gordura corporal ficou de fora porque o método mudou.</p>}</>
          : atual ? <p>Uma avaliação, em {dataBR(atual.data)}{atual.medidas.peso ? `: ${num(atual.medidas.peso)} kg` : ""}. A comparação aparece na segunda.</p> : <p className="vazio">Nenhuma medida ainda.</p>}</section>}
      {pode("diario") && <section className="cartela"><div className="linha titulo"><h2>Diário</h2><Link href={`${base}/diario`}>Ver tudo</Link></div>
        {d.diario?.total ? <><p>{plural(d.diario.total, "registro", "registros")} em {plural(d.diario.dias, "dia", "dias")}{d.diario.fotos > 0 && `, ${plural(d.diario.fotos, "com foto", "com foto")}`}{d.diario.exercicios > 0 && `, ${plural(d.diario.exercicios, "de exercício", "de exercício")}`}.</p>
          {d.falas.length > 0 && <ul className="limpo falas">{d.falas.map((f) => <li key={f.id}><p className="quebra">{f.comentario.length > 200 ? `${f.comentario.slice(0, 200)}…` : f.comentario}</p><small className="suave">{[f.refeicao, dataBR(dataISO(f.quando))].filter(Boolean).join(", ")}</small></li>)}</ul>}</> : <p className="vazio">Nada registrado no período.</p>}
        {!!d.envios?.total && <p className="suave">Monitoramento: {d.envios.respondidos} de {d.envios.total} respondidos.</p>}</section>}
      {pode("exames") && <section className="cartela"><div className="linha titulo"><h2>Exames</h2><Link href={`${base}/exames`}>Ver tudo</Link></div>
        {d.coletas.length ? <ul className="lista">{d.coletas.map((x) => { const f = fora(x); return <li key={x.id}><Link className="nome" href={`${base}/exames?coleta=${x.id}`}>{x.laboratorio ?? "Coleta"}, {dataBR(x.data)}</Link><p className="suave">{f.length ? `Fora da faixa do laudo: ${f.slice(0, 6).map((r) => `${r.nome} ${r.valor !== null ? num(r.valor, 2) : r.texto} ${r.unidade}`.trim()).join("; ")}${f.length > 6 ? ` e mais ${f.length - 6}` : ""}.` : "Tudo dentro da faixa do laudo."}</p></li>; })}</ul> : <p className="vazio">Nenhum exame novo.</p>}</section>}
      {cuida && <section className="cartela"><div className="linha titulo"><h2>Atenção</h2><Link href={`${base}#cuidados`}>Abrir cuidados</Link></div>
        <dl className="mudancas"><div><dt>Alergias</dt><dd>{c?.alergias.length ? c.alergias.map((a) => a.nome).join(", ") : c?.sem_alergia ? "Nenhuma conhecida" : "Não informadas"}</dd></div>
          <div><dt>Remédios em uso</dt><dd>{remedios.length ? remedios.map((m) => m.nome).join(", ") : c?.sem_medicamento ? "Nenhum" : "Não informados"}</dd></div>{c?.observar && <div><dt>Observar</dt><dd>{c.observar}</dd></div>}</dl>
        {lembretes.length > 0 && <ul className="itens suave">{lembretes.map((l) => <li key={l.remedio + l.texto}><b>{l.remedio}:</b> {l.texto}</li>)}</ul>}</section>}
      {(d.plano || d.programa || d.respostas.length > 0 || d.tarefas.length > 0) && <section className="cartela"><h2>Acompanhamento</h2><ul className="lista">
        {d.plano && <li><Link className="nome" href={`${base}/planos/${d.plano.id}`}>{d.plano.nome}</Link><p className="suave">Plano liberado em {dataBR(d.plano.em)}</p></li>}
        {d.programa && <li><Link className="nome" href={`${base}/programa`}>{d.programa.nome}</Link><p className="suave">Vai até {dataBR(d.programa.fim)}, {plural(Math.max(0, d.programa.saldo), "consulta no saldo", "consultas no saldo")}</p></li>}
        {d.respostas.map((r) => <li key={r.id}><Link className="nome" href={`${base}/${r.tipo === "anamnese" ? "anamnese" : "questionarios"}/${r.id}`}>{r.titulo}</Link><p className="suave">Respondido em {dataBR(r.data)}</p></li>)}
        {d.tarefas.map((t) => <li key={t.id}>{t.titulo}<p className="suave">Tarefa aberta</p></li>)}</ul></section>}
    </div></>;
}
