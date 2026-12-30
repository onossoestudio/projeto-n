import { Cake } from "lucide-react";
import Link from "next/link";
import { dataBR, dataISO, primeiroNome, somarDias } from "@/comum";
import { Vazia } from "@/componentes/Cabeca";
import { BotaoJanela } from "@/componentes/Janela";
import { MensagemPronta } from "@/componentes/MensagemPronta";
import { feriado } from "@/nucleo/feriados";
import { parabens } from "@/nucleo/voz";
import { aniversarios, type Aniversario } from "@/servidor/atencao";
import { dados, semEstagiaria } from "@/servidor/contexto";
import { vozDe } from "@/servidor/cuidados";
export const metadata = { title: "Aniversários" };
export default async function P() {
  await semEstagiaria();
  const hoje = dataISO(new Date()), { l, voz } = await dados(async (tx) => ({ l: await aniversarios(tx, hoje, 30), voz: await vozDe(tx) }));
  const feriados = Array.from({ length: 91 }, (_, i) => somarDias(hoje, i)).flatMap((d) => { const f = feriado(d); return f ? [{ d, ...f }] : []; });
  const linha = (a: Aniversario) => <li key={a.id + a.dia} className="linha"><div><Link className="nome" href={`/pacientes/${a.id}`}>{a.nome}</Link><p className="suave">{a.dia === hoje ? "Hoje" : dataBR(a.dia).slice(0, 5)}, faz {a.faz} {a.faz === 1 ? "ano" : "anos"}.{a.telefone && !a.aceita_whatsapp && " Não autorizou contato por WhatsApp."}</p></div>
    <BotaoJanela botao="Ver mensagem" classe="botao discreto" sobre="Aniversário" titulo={a.nome}><MensagemPronta texto={parabens(primeiroNome(a), voz)} telefone={a.aceita_whatsapp ? a.telefone : null} evitar={voz.evitar} /></BotaoJanela></li>;
  const agora = l.filter((a) => a.dia === hoje), depois = l.filter((a) => a.dia !== hoje);
  return <>{agora.length > 0 && <section className="bloco"><h2>Hoje</h2><ul className="lista">{agora.map(linha)}</ul></section>}
    <section className="bloco"><h2>Próximos 30 dias</h2>{depois.length ? <ul className="lista">{depois.map(linha)}</ul> : <Vazia icone={<Cake size={24} />} titulo="Nenhum aniversário por perto">Entra aqui quem tem a data de nascimento no cadastro.</Vazia>}</section>
    <section className="bloco"><h2>Próximos feriados</h2><p className="suave">Nacionais e dias sem banco. Parcelas que cairiam neles passam para o dia útil seguinte. Feriado da sua cidade não entra: bloqueie o dia na Agenda.</p>
      {feriados.length ? <ul className="lista">{feriados.map((f) => <li key={f.d} className="linha"><div>{f.nome}<p className="suave">{dataBR(f.d)}{!f.lei && ", dia sem banco"}</p></div><Link className="botao discreto" href={`/agenda?dia=${f.d}&ver=dia`}>Ver agenda</Link></li>)}</ul> : <p className="vazio">Nenhum nos próximos três meses.</p>}</section></>;
}
