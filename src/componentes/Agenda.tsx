"use client";
import { useGuardado } from "./campos-guardados";
import { PontoDeVolta, useRetomar } from "./Rascunhos";
import { feriado } from "@/nucleo/feriados";
import { Ban, CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Columns3, Copy, Grid3x3, Link2, Pause, Play, Plus, Printer, RectangleVertical, Search, Settings } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MODALIDADE, SITUACAO, TIPO, dataISO, diaLongo, hora, maiuscula, somarDias, type Funcao } from "@/comum";
import { bloquearHorario, editarConsulta, liberarHorario, marcarConsulta } from "@/servidor/acoes";
import { pausarPedidos } from "@/servidor/acoes-conexoes";
import type { Avulso } from "@/nucleo/servicos";
import { AcoesConsulta, type LinhaConsulta } from "./Consulta";
import { Formulario } from "./Formulario";
import { Janela, Suspenso, avisar } from "./Janela";

export type Visao = "dia" | "semana" | "mes";
export type Bloqueio = { id: string; inicio: Date; fim: Date; motivo: string | null };
export type Pessoa = { id: string; nome: string };
export type PaginaPublica = { url: string; publicada: boolean; aceita: boolean } | null;
export type DadosAgenda = { dia: string; hoje: string; visao: Visao; dias: string[]; consultas: LinhaConsulta[]; bloqueios: Bloqueio[]; pessoas: Pessoa[]; avulsos: Avulso[]; funcao: Funcao; pode: boolean; pagina: PaginaPublica; pedidos: number };
export type Abrir = { dia?: string; de?: string; paciente?: string; aba?: "consulta" | "bloquear" } | null;

const quarto = (d: Date) => { const [h, m] = hora(d).split(":").map(Number) as [number, number]; return h * 4 + Math.floor(m / 15); };
const somarMin = (h: string, n: number) => { const t = Math.min(23 * 60 + 55, Number(h.slice(0, 2)) * 60 + Number(h.slice(3)) + n); return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; };
const curto = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", ...o }).format(new Date(`${d}T12:00:00Z`)).replace(".", "");
const semanaTexto = (d: string) => curto(d, { weekday: "short" });
const vizinho = (dia: string, v: Visao, n: number) => { if (v !== "mes") return somarDias(dia, v === "dia" ? n : 7 * n); const [a, m] = dia.split("-").map(Number) as [number, number]; return new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 10); };
const titulo = (a: DadosAgenda) => a.visao === "dia" ? maiuscula(diaLongo(new Date(`${a.dia}T15:00:00Z`))) : a.visao === "mes" ? maiuscula(curto(a.dia, { month: "long", year: "numeric" })) : `${curto(a.dias[0]!, { day: "numeric", month: "short" })} a ${curto(a.dias.at(-1)!, { day: "numeric", month: "short" })}`;

/** O mesmo quadro serve ao Início (compacto) e à tela Agenda (com calendário e status à esquerda). */
export function Agenda({ a, base, completa, abrir = null }: { a: DadosAgenda; base: string; completa?: boolean; abrir?: Abrir }) {
  const [novo, setNovo] = useState<Abrir>(abrir), [aberta, setAberta] = useState<string | null>(null), [bloqueio, setBloqueio] = useState<Bloqueio | null>(null), [filtro, setFiltro] = useState("todos"), [termo, setTermo] = useState(""), [buscando, setBuscando] = useState(false);
  const rotas = useRouter(), pode = a.pode, consulta = a.consultas.find((c) => c.id === aberta);
  const ir = (dia: string, ver: Visao = a.visao) => `${base}?dia=${dia}&ver=${ver}`;
  useRetomar("agendar", (e) => setNovo(e as Abrir)); useRetomar("consulta", (e) => setAberta(e as string));
  const fecharNovo = () => { setNovo(null); if (abrir) rotas.replace(ir(a.dia), { scroll: false }); };
  // Cancelada libera o horário, então só aparece quando alguém filtra por ela.
  const visiveis = a.consultas.filter((c) => (filtro === "todos" ? c.situacao !== "cancelada" : c.situacao === filtro) && (!termo || c.nome.toLowerCase().includes(termo.toLowerCase())));
  const visoes = (["dia", "semana", "mes"] as const).map((v) => [v, { dia: "Dia", semana: "Semana", mes: "Mês" }[v], { dia: RectangleVertical, semana: Columns3, mes: Grid3x3 }[v]] as const);
  const setas = <span className="setas"><Link className="icone" scroll={false} aria-label="Anterior" href={ir(vizinho(a.dia, a.visao, -1))}><ChevronLeft size={16} aria-hidden /></Link><Link className="botao discreto" scroll={false} href={ir(a.hoje)}>Hoje</Link><Link className="icone" scroll={false} aria-label="Próximo" href={ir(vizinho(a.dia, a.visao, 1))}><ChevronRight size={16} aria-hidden /></Link></span>;
  const alternar = <span className="alternar" role="group" aria-label="Visão">{visoes.map(([v, n, Icone]) => <Link key={v} scroll={false} href={ir(a.dia, v)} aria-current={v === a.visao ? "true" : undefined} title={n} aria-label={n}>{completa ? <Icone size={16} aria-hidden /> : n}</Link>)}</span>;
  const quadro = <section className="cartela agenda" aria-label="Agenda">
    <div className="ferramentas">
      {completa ? <>{setas}<h2>{titulo(a)}</h2></> : <>{alternar}{setas}</>}
      <span className="empurra" />
      {completa && (buscando ? <input type="search" autoFocus className="curta" placeholder="Buscar paciente" aria-label="Buscar paciente na agenda" value={termo} onChange={(e) => setTermo(e.target.value)} onBlur={() => !termo && setBuscando(false)} /> : <button type="button" className="icone" aria-label="Buscar na agenda" title="Buscar" onClick={() => setBuscando(true)}><Search size={16} aria-hidden /></button>)}
      {completa && <button type="button" className="icone" aria-label="Imprimir" title="Imprimir" onClick={() => window.print()}><Printer size={16} aria-hidden /></button>}
      {completa && a.funcao === "nutricionista" && <Link className="icone" href="/ajustes/agenda" aria-label="Google Agenda" title="Google Agenda"><CalendarDays size={16} aria-hidden /></Link>}
      {pode && <MenuLink pagina={a.pagina} nutri={a.funcao === "nutricionista"} />}
      {completa && alternar}
      {pode && <button type="button" className="botao" onClick={() => setNovo({ dia: a.dia })}><Plus size={16} aria-hidden />{completa ? "Novo agendamento" : "Agendar"}</button>}
    </div>
    {!completa && <p className="periodo suave">{titulo(a)}</p>}
    {a.pedidos > 0 && <p className="aviso"><Link href="/agenda/pedidos">{a.pedidos === 1 ? "1 pedido de horário esperando resposta" : `${a.pedidos} pedidos de horário esperando resposta`}</Link></p>}
    {a.visao === "mes" ? <Mes a={a} consultas={visiveis} ir={ir} abrir={setAberta} /> : <Grade a={a} consultas={visiveis} ir={ir} abrir={setAberta} abrirBloqueio={setBloqueio} marcar={pode ? (dia, de) => setNovo({ dia, de }) : undefined} />}
  </section>;
  return <>
    {completa ? <div className="com-lado"><aside className="lado"><Calendario dia={a.dia} hoje={a.hoje} ir={ir} /><Situacoes consultas={a.consultas} filtro={filtro} mudar={setFiltro} visao={a.visao} /></aside>{quadro}</div> : quadro}
    {novo && pode && <NovoAtendimento pessoas={a.pessoas} avulsos={a.avulsos} hoje={a.hoje} inicio={novo} fechar={fecharNovo} />}
    {consulta && <Detalhe c={consulta} avulsos={a.avulsos} funcao={a.funcao} pode={pode} fechar={() => setAberta(null)} />}
    {bloqueio && <Janela titulo={bloqueio.motivo || "Horário bloqueado"} sobre="Bloqueio" icone={<Ban size={20} />} fechar={() => setBloqueio(null)}><p>{maiuscula(diaLongo(bloqueio.inicio))}, das {hora(bloqueio.inicio)} às {hora(bloqueio.fim)}.</p>{pode && <Formulario acao={liberarHorario} botao="Liberar horário"><input type="hidden" name="id" value={bloqueio.id} /></Formulario>}</Janela>}
  </>;
}

function Grade({ a, consultas, ir, abrir, abrirBloqueio, marcar }: { a: DadosAgenda; consultas: LinhaConsulta[]; ir: (d: string, v?: Visao) => string; abrir: (id: string) => void; abrirBloqueio: (b: Bloqueio) => void; marcar?: (dia: string, de: string) => void }) {
  // Das 7h às 22h. Compromisso fora disso estica o quadro.
  const pontos = [...consultas, ...a.bloqueios].flatMap((x) => dataISO(x.inicio) === dataISO(x.fim) ? [quarto(x.inicio), quarto(x.fim)] : [quarto(x.inicio)]);
  const de = Math.min(7, ...pontos.map((p) => Math.floor(p / 4))), ate = Math.max(22, ...pontos.map((p) => Math.ceil(p / 4))), n = ate - de;
  const agora = new Date(), qa = quarto(agora) - de * 4;
  const lugar = (ini: number, fim: number) => { const i = Math.max(0, ini - de * 4); return `q${i} t${Math.max(1, Math.min(n * 4, fim - de * 4) - i)}`; };
  const doDia = (dia: string, x: { inicio: Date; fim: Date }) => { const i = dataISO(x.inicio), f = dataISO(x.fim); return i > dia || f < dia ? null : lugar(i < dia ? 0 : quarto(x.inicio), f > dia ? 96 : Math.ceil((Number(hora(x.fim).slice(0, 2)) * 60 + Number(hora(x.fim).slice(3))) / 15)); };
  return <div className="rolagem quadro" ref={(e) => { if (e && de < 7 && !e.dataset.aberto) { e.dataset.aberto = "sim"; e.scrollTop = (7 - de) * 64; } }}><div className={`grade n${a.dias.length} h${n}`}>
    <div className="canto" />
    {a.dias.map((d) => <Link key={d} scroll={false} className="cab-dia" href={ir(d, "dia")} aria-current={d === a.hoje ? "date" : undefined} title={feriado(d)?.nome}><small>{semanaTexto(d)}</small><b>{d.slice(8)}</b>{feriado(d) && <small className="feriado">{feriado(d)!.nome}</small>}</Link>)}
    <div className="horas" aria-hidden>{Array.from({ length: n }, (_, i) => <span key={i}>{String(de + i).padStart(2, "0")}</span>)}</div>
    {a.dias.map((dia) => <div key={dia} className={dia === a.hoje ? "coluna-dia hoje" : "coluna-dia"} role="group" aria-label={diaLongo(new Date(`${dia}T15:00:00Z`))}>
      {/* Atalho de mouse: pelo teclado, o caminho é o botão Agendar. */}
      {Array.from({ length: n * 2 }, (_, i) => { const h = `${String(de + Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`; return <button type="button" key={i} tabIndex={-1} aria-hidden disabled={!marcar} className={`vaga q${i * 2} t2`} title={marcar && `Agendar às ${h}`} onClick={() => marcar?.(dia, h)} />; })}
      {a.bloqueios.map((b) => { const l = doDia(dia, b); return l && <button type="button" key={b.id} className={`bloqueio ${l}`} onClick={() => abrirBloqueio(b)}><span>{b.motivo || "Bloqueado"}</span></button>; })}
      {consultas.map((c) => { const l = doDia(dia, c); return l && <button type="button" key={c.id} className={`compromisso ${c.situacao} ${l}`} onClick={() => abrir(c.id)} title={`${hora(c.inicio)} a ${hora(c.fim)}, ${c.nome}, ${SITUACAO[c.situacao]!.toLowerCase()}`}><small className="numero-hora">{hora(c.inicio)}</small><b className="reservado">{c.nome}</b><small>{TIPO[c.tipo]}{c.modalidade === "online" && ", online"}</small></button>; })}
      {dia === a.hoje && qa >= 0 && qa < n * 4 && <i className={`agora-linha q${qa}`} aria-hidden suppressHydrationWarning />}
    </div>)}
  </div></div>;
}
function Mes({ a, consultas, ir, abrir }: { a: DadosAgenda; consultas: LinhaConsulta[]; ir: (d: string, v?: Visao) => string; abrir: (id: string) => void }) {
  const mes = a.dia.slice(0, 7);
  return <div className="rolagem"><div className="mes">{a.dias.slice(0, 7).map((d) => <small key={d} className="cab-mes">{semanaTexto(d)}</small>)}
    {a.dias.map((d) => { const l = consultas.filter((c) => dataISO(c.inicio) === d); return <div key={d} className={d.slice(0, 7) === mes ? "" : "fora"} aria-current={d === a.hoje ? "date" : undefined}><Link scroll={false} href={ir(d, "dia")} aria-label={diaLongo(new Date(`${d}T15:00:00Z`))}>{Number(d.slice(8))}</Link>{feriado(d) && <small className="feriado">{feriado(d)!.nome}</small>}
      {l.slice(0, 3).map((c) => <button type="button" key={c.id} className={`mini ${c.situacao}`} onClick={() => abrir(c.id)}><span className="numero-hora">{hora(c.inicio)}</span> <span className="reservado">{c.nome}</span></button>)}{l.length > 3 && <Link scroll={false} className="suave pequeno" href={ir(d, "dia")}>e mais {l.length - 3}</Link>}</div>; })}</div></div>;
}
function Calendario({ dia, hoje, ir }: { dia: string; hoje: string; ir: (d: string, v?: Visao) => string }) {
  const [mes, setMes] = useState(dia.slice(0, 7)), [visto, setVisto] = useState(dia);
  if (visto !== dia) { setVisto(dia); setMes(dia.slice(0, 7)); }
  const um = `${mes}-01`, comeco = somarDias(um, -((new Date(`${um}T12:00:00Z`).getUTCDay() + 6) % 7)), dias = Array.from({ length: 42 }, (_, i) => somarDias(comeco, i));
  const muda = (n: number) => setMes(vizinho(um, "mes", n).slice(0, 7));
  return <section className="cartela calendario"><header><button type="button" className="icone" aria-label="Mês anterior" onClick={() => muda(-1)}><ChevronLeft size={16} aria-hidden /></button><b aria-live="polite">{maiuscula(curto(um, { month: "long", year: "numeric" }))}</b><button type="button" className="icone" aria-label="Próximo mês" onClick={() => muda(1)}><ChevronRight size={16} aria-hidden /></button></header>
    <div>{dias.slice(0, 7).map((d) => <small key={d}>{semanaTexto(d).slice(0, 1).toUpperCase()}</small>)}{dias.map((d) => <Link key={d} scroll={false} href={ir(d)} className={[d.slice(0, 7) !== mes && "fora", d === hoje && "hoje"].filter(Boolean).join(" ") || undefined} aria-current={d === dia ? "date" : undefined} aria-label={diaLongo(new Date(`${d}T15:00:00Z`))}>{Number(d.slice(8))}</Link>)}</div></section>;
}
function Situacoes({ consultas, filtro, mudar, visao }: { consultas: LinhaConsulta[]; filtro: string; mudar: (s: string) => void; visao: Visao }) {
  return <section className="cartela"><p className="sobre">{{ dia: "Status do dia", semana: "Status da semana", mes: "Status do mês" }[visao]}</p><div className="menu filtro">{[["todos", "Todos"], ...Object.entries(SITUACAO)].map(([k, n]) => <button type="button" key={k} aria-pressed={filtro === k} onClick={() => mudar(k!)}><span className={k === "todos" ? undefined : `situacao ${k}`}>{n}</span><b>{k === "todos" ? consultas.length : consultas.filter((c) => c.situacao === k).length}</b></button>)}</div></section>;
}
function MenuLink({ pagina, nutri }: { pagina: PaginaPublica; nutri: boolean }) {
  const no_ar = pagina?.publicada && pagina.aceita;
  return <Suspenso rotulo="Link de agendamento" classe="botao discreto" botao={<><Link2 size={16} aria-hidden /><span className="so-largo">Link</span></>}>
    <p className="sobre">Link de agendamento</p><p className="suave pequeno">{no_ar ? "No ar. Cada pedido espera sua confirmação." : pagina ? "Pausado: ninguém consegue pedir horário." : "Ainda não configurado."}</p>
    <div className="menu">{pagina && <button type="button" data-fecha onClick={() => void navigator.clipboard.writeText(pagina.url).then(() => avisar("Link copiado."))}><Copy size={16} aria-hidden />Copiar link</button>}
      {nutri && pagina && <button type="button" data-fecha onClick={() => void pausarPedidos(!pagina.aceita).then((r) => avisar(r.erro ?? r.ok ?? ""))}>{pagina.aceita ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{pagina.aceita ? "Pausar pedidos" : "Voltar a receber"}</button>}
      {nutri && <Link href="/ajustes/pagina"><Settings size={16} aria-hidden />Configurar</Link>}</div></Suspenso>;
}

export function EscolherPessoa({ pessoas, inicial }: { pessoas: Pessoa[]; inicial?: string }) {
  const [id, setId] = useGuardado("pessoa", inicial && pessoas.some((p) => p.id === inicial) ? inicial : ""), [termo, setTermo] = useState(""), escolhida = pessoas.find((p) => p.id === id);
  const limpo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), achadas = pessoas.filter((p) => limpo(p.nome).includes(limpo(termo))).slice(0, 6);
  if (escolhida) return <div className="campo"><span>Paciente</span><div className="escolhida"><input type="hidden" data-livre name="paciente" value={id} /><b>{escolhida.nome}</b><button type="button" className="texto" onClick={() => setId("")}>Trocar</button></div></div>;
  return <div className="campo"><label htmlFor="quem-busca">Paciente</label><input id="quem-busca" type="search" autoFocus autoComplete="off" placeholder="Buscar por nome" value={termo} onChange={(e) => setTermo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (achadas[0]) setId(achadas[0].id); } }} />
    <ul className="sugestoes">{achadas.map((p) => <li key={p.id}><button type="button" onClick={() => setId(p.id)}>{p.nome}</button></li>)}{!achadas.length && <li className="suave pequeno">Ninguém com esse nome.</li>}<li><Link href="/pacientes/novo">Cadastrar novo paciente</Link></li></ul></div>;
}
function Quando({ dia, de, ate, duracoes = true }: { dia: string; de: string; ate: string; duracoes?: boolean }) {
  const [quando, setQuando] = useState(dia), festa = feriado(quando), [i, setI] = useGuardado("inicio", de), [f, setF] = useGuardado("fim", ate), dura = (Number(f.slice(0, 2)) - Number(i.slice(0, 2))) * 60 + Number(f.slice(3)) - Number(i.slice(3));
  return <><div className="par tres"><label className="campo">Data<input name="dia" type="date" required defaultValue={dia} onChange={(e) => setQuando(e.target.value)} /></label><label className="campo">Início<input name="de" type="time" required step={300} value={i} onChange={(e) => { const v = e.target.value; if (v && i && dura > 0) setF(somarMin(v, dura)); setI(v); }} /></label><label className="campo">Fim<input name="ate" type="time" required step={300} value={f} onChange={(e) => setF(e.target.value)} /></label></div>
    {festa && <p className="aviso" role="status">{festa.lei ? "Feriado" : "Dia sem banco"}: {festa.nome}. Dá para marcar mesmo assim.</p>}
    {duracoes && <div className="dias" role="group" aria-label="Duração">{[[30, "30 min"], [45, "45 min"], [60, "1 h"], [90, "1 h 30"]].map(([m, n]) => <button type="button" key={m} aria-pressed={dura === m} disabled={!i} onClick={() => setF(somarMin(i, Number(m)))}>{n}</button>)}</div>}</>;
}
function Modalidade({ inicial, link }: { inicial: string; link?: string | null }) {
  const [m, setM] = useGuardado("modalidade", inicial);
  return <><fieldset className="limpo"><legend className="rotulo">Atendimento</legend><div className="dias"><input type="hidden" name="modalidade" value={m} />{Object.entries(MODALIDADE).map(([v, n]) => <button type="button" key={v} aria-pressed={m === v} onClick={() => setM(v)}>{n}</button>)}</div></fieldset>
    {m === "online" && <label className="campo">Link da videochamada<input name="link" type="url" placeholder="https://" maxLength={500} defaultValue={link ?? ""} /><small>Em branco, a chamada acontece aqui no app. O botão aparece depois do termo de teleconsulta.</small></label>}</>;
}
const Tipo = ({ inicial }: { inicial: string }) => <label className="campo">Tipo<select name="tipo" defaultValue={inicial}>{Object.entries(TIPO).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>;
/** Sem escolha, o app desconta do que a pessoa contratou ou usa o preço por tipo. */
function Cobranca({ avulsos, id, nome }: { avulsos: Avulso[]; id?: string | null; nome?: string | null }) {
  const lista = id && !avulsos.some((s) => s.id === id) ? [...avulsos, { id, nome: nome ?? "Serviço arquivado" }] : avulsos;
  return lista.length ? <label className="campo">Serviço<select name="servico" defaultValue={id ?? ""}><option value="">O que a pessoa contratou</option>{lista.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select><small>Ao encerrar, a consulta avulsa entra em Pagamentos. Se já estiver paga, desconta do saldo.</small></label> : null;
}
const Observacao = ({ inicial }: { inicial?: string | null }) => <label className="campo">Observação<textarea name="observacao" rows={2} maxLength={500} defaultValue={inicial ?? ""} /><small>Toda a equipe lê. Não escreva dado de saúde.</small></label>;

export function NovoAtendimento({ pessoas, avulsos, hoje, inicio, fechar }: { pessoas: Pessoa[]; avulsos: Avulso[]; hoje: string; inicio: NonNullable<Abrir>; fechar: () => void }) {
  const [aba, setAba] = useState(inicio.aba ?? "consulta"), dia = inicio.dia ?? hoje, de = inicio.de ?? "09:00";
  return <PontoDeVolta chave="agendar" estado={{ ...inicio, aba }}><Janela titulo={aba === "consulta" ? "Novo atendimento" : "Bloquear horário"} sobre="Agenda" icone={aba === "consulta" ? <CalendarPlus size={20} /> : <Ban size={20} />} fechar={fechar}>
    <div className="alternar largo" role="group" aria-label="O que marcar">{(["consulta", "bloquear"] as const).map((x) => <button type="button" key={x} aria-pressed={aba === x} onClick={() => setAba(x)}>{x === "consulta" ? "Consulta" : "Bloquear horário"}</button>)}</div>
    {aba === "consulta" ? <Formulario key="c" acao={marcarConsulta} botao="Agendar" className="campos"><EscolherPessoa pessoas={pessoas} inicial={inicio.paciente} /><Tipo inicial="retorno" /><Cobranca avulsos={avulsos} /><Quando dia={dia} de={de} ate={somarMin(de, 60)} /><Modalidade inicial="presencial" /><Observacao /></Formulario>
      : <Formulario key="b" acao={bloquearHorario} botao="Bloquear" className="campos"><Quando dia={dia} de={de} ate={somarMin(de, 60)} /><label className="campo">Motivo<input name="motivo" maxLength={120} /><small>Opcional. A equipe consegue ver.</small></label></Formulario>}
  </Janela></PontoDeVolta>;
}
export function Detalhe({ c, avulsos, funcao, pode, fechar }: { c: LinhaConsulta; avulsos: Avulso[]; funcao: Funcao; pode: boolean; fechar: () => void }) {
  const aberta = c.situacao === "agendada" || c.situacao === "confirmada", muda = aberta && pode;
  return <PontoDeVolta chave="consulta" estado={c.id}><Janela titulo={c.nome} sobre="Agendamento" icone={<CalendarDays size={20} />} fechar={fechar}>
    <div className="linha"><span className={`situacao ${c.situacao}`}>{SITUACAO[c.situacao]}</span><Link href={`/pacientes/${c.paciente_id}`}>Abrir ficha</Link></div>
    <AcoesConsulta c={c} funcao={funcao} pode={pode} />
    {muda ? <Formulario acao={editarConsulta} botao="Salvar" className="campos"><input type="hidden" name="id" value={c.id} /><Tipo inicial={c.tipo} /><Cobranca avulsos={avulsos} id={c.servico_id} nome={c.servico} /><Quando dia={dataISO(c.inicio)} de={hora(c.inicio)} ate={hora(c.fim)} /><Modalidade inicial={c.modalidade} link={c.link_chamada} /><Observacao inicial={c.observacao} /></Formulario>
      : <dl><div><dt>Quando</dt><dd>{maiuscula(diaLongo(c.inicio))}, {hora(c.inicio)} a {hora(c.fim)}</dd></div><div><dt>Tipo</dt><dd>{TIPO[c.tipo]}, {MODALIDADE[c.modalidade]!.toLowerCase()}</dd></div>{c.servico && <div><dt>Serviço</dt><dd>{c.servico}</dd></div>}{c.observacao && <div><dt>Observação</dt><dd>{c.observacao}</dd></div>}</dl>}
  </Janela></PontoDeVolta>;
}
/** Botão que abre o agendamento já com a pessoa escolhida. */
export function BotaoAgendar({ pessoa, avulsos, hoje, botao = "Marcar consulta", classe = "botao" }: { pessoa: Pessoa; avulsos: Avulso[]; hoje: string; botao?: string; classe?: string }) {
  const [aberto, setAberto] = useState(false);
  return <><button type="button" className={classe} onClick={() => setAberto(true)}><CalendarPlus size={16} aria-hidden />{botao}</button>{aberto && <NovoAtendimento pessoas={[pessoa]} avulsos={avulsos} hoje={hoje} inicio={{ paciente: pessoa.id }} fechar={() => setAberto(false)} />}</>;
}
export function EditarConsulta({ c, avulsos, funcao, pode, botao = "Editar" }: { c: LinhaConsulta; avulsos: Avulso[]; funcao: Funcao; pode: boolean; botao?: string }) {
  const [aberto, setAberto] = useState(false);
  return <><button type="button" className="botao discreto" onClick={() => setAberto(true)}>{botao}</button>{aberto && <Detalhe c={c} avulsos={avulsos} funcao={funcao} pode={pode} fechar={() => setAberto(false)} />}</>;
}
