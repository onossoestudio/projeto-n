import { CalendarDays, ListChecks, MessageCircle } from "lucide-react";
import Link from "next/link";
import { MODALIDADE, TIPO, diaLongo, hora, maiuscula } from "@/comum";
import { Agua } from "@/componentes/paciente/Agua";
import { LembrarIcone } from "@/componentes/paciente/Aparelho";
import { FolhaNaTela } from "@/componentes/paciente/FolhaNaTela";
import { BotaoRegistrar } from "@/componentes/paciente/Registrar";
import { resumoDasPorcoes, semRepetir, type Porcao } from "@/nucleo/diario";
import { CATEGORIA, partesDoPlano, proxima, type Categoria } from "@/nucleo/paciente";
import { agora, doPaciente, entregue, inicio, planosDe } from "@/servidor/paciente";
export const metadata = { title: "Início" };
type C = { id: string; inicio: Date; tipo: string; modalidade: string; situacao: string; link: string | null };
type R = { id: string; categoria: Categoria; refeicao: string | null; arquivo: string | null; quando: Date; comentario: string | null; porcoes: Porcao[] };
export default async function P() {
  const i = await inicio(), t = agora();
  const d = await doPaciente(async (tx) => {
    const { hoje } = await planosDe(tx);
    return { plano: hoje && (await entregue(tx, hoje.id)), agua: (await tx.query<{ n: number }>("select app.pac_agua($1::date) n", [t.dia])).rows[0]!.n,
      consulta: (await tx.query<C>("select * from app.pac_consultas() where inicio > now() and situacao in ('agendada', 'confirmada') order by inicio limit 1")).rows[0],
      diario: (await tx.query<R>("select * from app.pac_diario(null, null, 6)")).rows };
  });
  const p = d.plano?.folha ? partesDoPlano(d.plano.folha.blocos, d.plano.refeicoes, i.calorias) : null, r = p && proxima(semRepetir(p.refeicoes), t.hora), meta = i.meta_agua ?? (d.plano?.agua || null), n = Number(i.pendentes);
  return <><header className="pac-ola"><h1>Olá, {i.tratamento}</h1><p className="suave">{maiuscula(diaLongo(new Date()))}</p></header>
    <LembrarIcone />
    {n > 0 && <Link href="/app/monitoramento" className="cartela faixa"><ListChecks size={20} aria-hidden /><span><b>{n === 1 ? "Há perguntas para responder" : `Há ${n} questionários para responder`}</b><span className="suave">{i.profissional} usa as respostas para acompanhar você.</span></span></Link>}
    <section className="cartela">{r ? <><div className="linha titulo"><div><p className="sobre">Próxima refeição</p><h2>{r.nome}</h2></div><strong className="numerao numero">{r.hora}</strong></div><FolhaNaTela blocos={r.blocos} /><p className="acoes"><BotaoRegistrar refeicao={r.nome} rotulo="Registrar refeição" /><Link className="botao discreto" href="/app/plano">Ver plano</Link></p></>
      : p ? <><h2>{p.refeicoes.some((x) => x.hora) ? "As refeições de hoje terminaram" : "Seu plano de hoje"}</h2><p className="suave">{p.refeicoes.length === 1 ? "1 refeição" : `${p.refeicoes.length} refeições`} no plano.</p><p className="acoes"><Link className="botao" href="/app/plano">Ver plano</Link><BotaoRegistrar classe="botao discreto" /></p></>
      : <><h2>Seu plano ainda não chegou</h2><p className="suave">Ele aparece aqui quando {i.profissional} liberar.</p></>}</section>
    {Number(i.recados) > 0 && <Link href="/app/conversa" className="cartela faixa"><MessageCircle size={20} aria-hidden /><span><b>{Number(i.recados) === 1 ? "1 mensagem nova" : `${i.recados} mensagens novas`}</b><span className="suave">{i.profissional} escreveu para você no chat.</span></span></Link>}
    <Agua hoje={Number(d.agua)} meta={meta} />
    {d.consulta && <Link href="/app/consultas" className="cartela faixa"><CalendarDays size={20} aria-hidden /><span><b>{maiuscula(diaLongo(d.consulta.inicio))}, às {hora(d.consulta.inicio)}</b><span className="suave">{TIPO[d.consulta.tipo]}, {MODALIDADE[d.consulta.modalidade]!.toLowerCase()}</span></span></Link>}
    <section className="cartela"><div className="linha titulo"><h2>Diário</h2>{d.diario.length > 0 && <Link href="/app/diario">Ver tudo</Link>}</div>
      {d.diario.length ? <ul className="mosaico">{d.diario.map((x) => <li key={x.id}><Link href="/app/diario">{x.arquivo ? <img src={`/api/app/arquivo/${x.arquivo}`} alt={x.refeicao ?? CATEGORIA[x.categoria]} loading="lazy" /> : <span className="sem-foto">{resumoDasPorcoes(x.porcoes) || x.comentario || (x.refeicao ?? CATEGORIA[x.categoria])}</span>}</Link></li>)}</ul>
        : <><p className="suave">Fotografe uma refeição ou anote como foi o dia. {i.profissional} acompanha por aqui.</p><p className="acoes"><BotaoRegistrar classe="botao discreto" rotulo="Primeiro registro" /></p></>}</section></>;
}
