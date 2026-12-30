import Link from "next/link";
import { MODALIDADE, TIPO, dataISO, dataValida, diaLongo, hora, primeiroNome, zap } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { EscolherPaciente } from "@/componentes/Gestao";
import { entrarNaEspera, oferecerVaga, responderOferta, sairDaEspera } from "@/servidor/acoes-gestao";
import { dados, exigir } from "@/servidor/contexto";
export const metadata = { title: "Lista de espera" };
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"], TURNO: Record<string, string> = { manha: "manhã", tarde: "tarde", noite: "noite" };
type E = { id: string; paciente_id: string; nome: string; tipo: string; modalidade: string | null; dias: number[]; turnos: string[]; observacao: string | null };
type O = { id: string; nome: string; como_chamar: string | null; telefone: string | null; aceita_whatsapp: boolean; modalidade: string; inicio: Date; expira_em: Date };
function Responder({ id, que, texto, confirmar }: { id: string; que: string; texto: string; confirmar?: string }) {
  return <Formulario acao={responderOferta} botao={texto} tipo="discreto" confirmar={confirmar}><input type="hidden" name="id" value={id} /><input type="hidden" name="que" value={que} /></Formulario>;
}
export default async function Espera({ searchParams }: { searchParams: Promise<{ dia?: string; hora?: string }> }) {
  await exigir("agenda");
  const s = await searchParams, dia = dataValida(s.dia) ? s.dia : dataISO(new Date()), h = /^\d{2}:\d{2}$/.test(s.hora ?? "") ? s.hora : undefined;
  const d = await dados(async (tx) => ({
    espera: (await tx.query<E>("select e.id, e.paciente_id, p.nome, e.tipo, e.modalidade, e.dias, e.turnos, e.observacao from app.lista_espera e join app.paciente p on p.id = e.paciente_id where e.saiu_em is null order by e.criado_em")).rows,
    ofertas: (await tx.query<O>("select o.id, p.nome, p.como_chamar, p.telefone, p.aceita_whatsapp, o.modalidade, o.inicio, o.expira_em from app.oferta_vaga o join app.paciente p on p.id = o.paciente_id where o.situacao = 'aberta' and o.expira_em > now() order by o.expira_em")).rows,
    pacientes: (await tx.query<{ id: string; nome: string }>("select id, nome from app.paciente p where arquivado_em is null and not exists (select 1 from app.lista_espera e where e.paciente_id = p.id and e.saiu_em is null) order by lower(nome)")).rows,
  }));
  // Quem pediu esse dia e turno aparece primeiro. A ordem de chegada decide o resto.
  const semana = new Date(`${dia}T12:00Z`).getUTCDay(), turno = !h ? null : Number(h.slice(0, 2)) < 12 ? "manha" : Number(h.slice(0, 2)) < 18 ? "tarde" : "noite";
  const serve = (e: E) => (!e.dias.length || e.dias.includes(semana)) && (!turno || !e.turnos.length || e.turnos.includes(turno));
  const ordem = [...d.espera].sort((a, b) => Number(serve(b)) - Number(serve(a)));
  return (<>
    {d.ofertas.length > 0 && <section className="bloco"><h2>Vagas oferecidas</h2><ul className="lista">{d.ofertas.map((o) => <li key={o.id} className="linha"><div><span className="nome">{o.nome}</span><p className="suave">{diaLongo(o.inicio)}, {hora(o.inicio)}, {MODALIDADE[o.modalidade]!.toLowerCase()}. Responde até {diaLongo(o.expira_em)}, {hora(o.expira_em)}.</p></div>
      <div className="acoes">{o.telefone && o.aceita_whatsapp && <a className="botao discreto" target="_blank" rel="noopener noreferrer" href={zap(o.telefone, `Olá, ${primeiroNome(o)}! Abriu um horário ${diaLongo(o.inicio)}, às ${hora(o.inicio)}. Quer ficar com ele? Guardo para você até ${hora(o.expira_em)}.`)}>Abrir mensagem</a>}
        <Responder id={o.id} que="aceitou" texto="Aceitou" /><Responder id={o.id} que="recusou" texto="Recusou" /><Responder id={o.id} que="cancelar" texto="Cancelar" confirmar="Cancelar oferta" /></div></li>)}</ul></section>}
    <section className="bloco"><h2>Esperando horário</h2>{d.espera.length ? <ul className="lista">{d.espera.map((e) => <li key={e.id} className="linha"><div><Link className="nome" href={`/pacientes/${e.paciente_id}`}>{e.nome}</Link>
      <p className="suave">{TIPO[e.tipo]}{e.modalidade && `, ${MODALIDADE[e.modalidade]!.toLowerCase()}`}. {e.dias.length ? e.dias.map((x) => DIAS[x]).join(", ") : "Qualquer dia"}, {e.turnos.length ? e.turnos.map((t) => TURNO[t]).join(" ou ") : "qualquer turno"}.</p>{e.observacao && <p className="quebra">{e.observacao}</p>}</div>
      <Formulario acao={sairDaEspera} botao="Tirar da lista" tipo="discreto" confirmar="Tirar da lista"><input type="hidden" name="id" value={e.id} /></Formulario></li>)}</ul> : <p className="vazio">Ninguém esperando horário.</p>}</section>
    {d.espera.length > 0 && <section className="bloco"><h2>Oferecer vaga</h2><p className="suave">O horário fica guardado para uma pessoa por vez, até o prazo.</p><Formulario acao={oferecerVaga} botao="Oferecer vaga" className="campos">
      <label className="campo">Para<select name="espera" required>{ordem.map((e) => <option key={e.id} value={e.id}>{e.nome}{serve(e) ? "" : " (pediu outro dia ou turno)"}</option>)}</select></label>
      <div className="par"><label className="campo">Dia<input name="dia" type="date" required defaultValue={dia} /></label><label className="campo">Início<input name="hora" type="time" step={300} required defaultValue={h} /></label><label className="campo">Duração<select name="duracao" defaultValue="60">{[20, 30, 40, 50, 60, 75, 90, 120].map((m) => <option key={m} value={m}>{m} minutos</option>)}</select></label></div>
      <div className="par"><label className="campo">Onde<select name="modalidade"><option value="presencial">Presencial</option><option value="online">Online</option></select></label><label className="campo">Prazo para responder<select name="prazo" defaultValue="120">{[[30, "30 minutos"], [60, "1 hora"], [120, "2 horas"], [240, "4 horas"], [1440, "1 dia"]].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label></div></Formulario></section>}
    <section className="bloco"><BotaoJanela botao="Colocar na lista" classe="botao discreto" titulo="Colocar na lista"><Formulario acao={entrarNaEspera} botao="Colocar na lista" limpar className="campos">
      <label className="campo">Paciente<EscolherPaciente lista={d.pacientes} /></label>
      <div className="par"><label className="campo">Tipo<select name="tipo" defaultValue="retorno">{Object.entries(TIPO).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label><label className="campo">Onde<select name="modalidade"><option value="">Tanto faz</option>{Object.entries(MODALIDADE).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label></div>
      <fieldset className="limpo opcoes"><legend>Dias que servem</legend>{DIAS.map((n, i) => <label key={n} className="opcao"><input type="checkbox" name="dias" value={i} />{n}</label>)}</fieldset>
      <fieldset className="limpo opcoes"><legend>Turnos que servem</legend>{Object.entries(TURNO).map(([v, n]) => <label key={v} className="opcao"><input type="checkbox" name="turnos" value={v} />{n}</label>)}</fieldset>
      <label className="campo">Observação<input name="observacao" maxLength={300} /><small>Só sobre horário. Não escreva dado clínico aqui.</small></label></Formulario></BotaoJanela></section>
  </>);
}
