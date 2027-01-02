import { ListChecks, Plus } from "lucide-react";
import Link from "next/link";
import { dataBR, dataISO, diaCurto, hora } from "@/comum";
import { faixaDaNota, linhasDe, notaGeral, sinaisDe } from "@/nucleo/checkin";
import { respostaEmTexto } from "@/nucleo/formulario";
import { FREQUENCIA } from "@/nucleo/paciente";
import { mudarMonitoramento, verEnvios } from "@/servidor/acoes-app";
import type { Envio, Monitor, modelosDePergunta } from "@/servidor/espaco";
import { Vazia } from "./Cabeca";
import { EditorMonitoramento } from "./EditorMonitoramento";
import { EvolucaoRespostas } from "./EvolucaoRespostas";
import { Formulario } from "./Formulario";
import { BotaoJanela } from "./Janela";
type Modelos = Awaited<ReturnType<typeof modelosDePergunta>>;
const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const quando = (m: Monitor) => (m.frequencia === "datas" ? `${m.datas!.length} ${m.datas!.length === 1 ? "data" : "datas"}, às ${m.hora}. Última em ${dataBR(m.datas!.at(-1)!)}` : `${m.frequencia === "dias" ? `Toda semana: ${m.dias!.map((d) => SEMANA[d]).join(", ")}` : FREQUENCIA[m.frequencia]}, às ${m.hora}, desde ${dataBR(m.inicio)}${m.termino ? ` até ${dataBR(m.termino)}` : ""}`);
const Nota = ({ e }: { e: Envio }) => { const n = e.respostas && notaGeral(e.perguntas, e.respostas); return typeof n === "number" ? <span className="selo-estado">Nota {n}, {faixaDaNota(n).toLowerCase()}</span> : null; };
export function NovoMonitoramento({ paciente, pacientes, modelos }: { paciente?: string; pacientes?: { id: string; nome: string }[]; modelos: Modelos }) {
  return <BotaoJanela larga botao={<><Plus size={16} aria-hidden />Novo monitoramento</>} titulo="Novo monitoramento"><EditorMonitoramento paciente={paciente} pacientes={pacientes} modelos={modelos} hoje={dataISO(new Date())} /></BotaoJanela>;
}
export function Monitoramentos({ ms, es, nutri, comNome, modelos, novo }: { ms: Monitor[]; es: Envio[]; nutri: boolean; comNome?: boolean; modelos: Modelos; novo?: React.ReactNode }) {
  const agora = Date.now(), abertos = es.filter((e) => !e.respondido_em && e.vence_em.getTime() > agora), feitos = es.filter((e) => e.respondido_em), novos = feitos.filter((e) => !e.visto_em);
  const enviados = ms.reduce((s, m) => s + m.enviados, 0), respondidos = ms.reduce((s, m) => s + m.respondidos, 0);
  if (!ms.length && !es.length) return <section className="cartela"><Vazia icone={<ListChecks size={24} />} titulo="Nenhum monitoramento" acoes={novo}>Perguntas curtas que chegam ao paciente no dia e na hora que você escolher.</Vazia></section>;
  const pessoas = new Map<string, Envio[]>(); for (const e of es) pessoas.set(e.paciente_id, [...(pessoas.get(e.paciente_id) ?? []), e]);
  const ativos = new Set(ms.filter((m) => !m.pausado).map((m) => m.id)), atencao = [...pessoas.values()].map((l) => ({ id: l[0]!.paciente_id, nome: l[0]!.nome, sinais: sinaisDe(l.filter((e) => ativos.has(e.monitoramento_id)), agora) })).filter((x) => x.sinais.length), linhas = comNome ? [] : linhasDe(es);
  return <div className="pilha">
    <dl className="resumo cartela sem-margem"><div><dt>Ativos</dt><dd>{ms.filter((m) => !m.pausado).length}</dd></div><div><dt>Esperando resposta</dt><dd>{abertos.length}</dd></div><div><dt>Respostas novas</dt><dd>{novos.length}</dd></div><div><dt>Taxa de resposta</dt><dd>{enviados ? `${Math.round((respondidos / enviados) * 100)}%` : "Sem dados"}</dd></div></dl>
    {atencao.length > 0 && <section className="cartela"><h2>Vale um contato</h2><ul className="lista">{atencao.map((x) => <li key={x.id}>{comNome && <Link className="nome" href={`/pacientes/${x.id}/monitoramento`}>{x.nome}</Link>}{x.sinais.map((s) => <p key={s} className={comNome ? "suave" : undefined}>{s}</p>)}</li>)}</ul></section>}
    {linhas.length > 0 && <section className="cartela"><h2>Evolução das respostas</h2><EvolucaoRespostas linhas={linhas} /></section>}
    <section className="cartela"><h2>Programados</h2>{ms.length ? <ul className="lista">{ms.map((m) => <li key={m.id} className="linha"><div><span className="forte">{m.titulo}</span>{m.pausado && <> <span className="selo-estado">Pausado</span></>}{comNome && <p><Link className="nome" href={`/pacientes/${m.paciente_id}/monitoramento`}>{m.nome}</Link></p>}
      <p className="suave">{quando(m)}. {m.por_email && "Com aviso por e-mail. "}{m.respondidos} de {m.enviados} respondidos.</p></div>
      {nutri && <div className="acoes"><BotaoJanela larga botao="Editar" classe="botao discreto" titulo="Editar monitoramento"><EditorMonitoramento m={m} modelos={modelos} hoje={dataISO(new Date())} /></BotaoJanela>
        <Formulario key={String(m.pausado)} acao={mudarMonitoramento} botao={m.pausado ? "Retomar" : "Pausar"} tipo="discreto"><input type="hidden" name="id" value={m.id} /><input type="hidden" name="que" value={m.pausado ? "retomar" : "pausar"} /></Formulario>
        <Formulario acao={mudarMonitoramento} botao="Encerrar" tipo="discreto" confirmar="Encerrar agora"><input type="hidden" name="id" value={m.id} /><input type="hidden" name="que" value="arquivar" /></Formulario></div>}</li>)}</ul> : <p className="vazio">Nenhum programado.</p>}</section>
    {abertos.length > 0 && <section className="cartela"><h2>Esperando resposta</h2><ul className="lista">{abertos.map((e) => <li key={e.id}><span className="forte">{e.titulo}</span>{comNome && <>, <Link className="nome" href={`/pacientes/${e.paciente_id}/monitoramento`}>{e.nome}</Link></>}<p className="suave">Vence em {diaCurto(e.vence_em)}, às {hora(e.vence_em)}</p></li>)}</ul></section>}
    <section className="cartela"><div className="linha titulo"><h2>Respostas</h2>{nutri && novos.length > 0 && <Formulario acao={verEnvios} botao="Marcar como lidas" tipo="discreto"><input type="hidden" name="ids" value={JSON.stringify(novos.map((e) => e.id))} /></Formulario>}</div>
      {feitos.length ? feitos.map((e) => <details key={e.id} className="recolhe interno"><summary><span>{e.titulo}{comNome && <>, <b className="reservado">{e.nome}</b></>}{" "}<Nota e={e} />{!e.visto_em && <> <span className="selo-estado cheio">Nova</span></>}</span><span className="suave">{diaCurto(e.respondido_em!)}</span></summary><dl>{e.perguntas.filter((p) => p.tipo !== "titulo").map((p) => <div key={p.id}><dt>{p.texto}</dt><dd className="quebra">{respostaEmTexto(p, e.respostas)}</dd></div>)}</dl></details>) : <p className="vazio">Nenhuma resposta ainda.</p>}</section></div>;
}
