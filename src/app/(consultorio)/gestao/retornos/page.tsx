import Link from "next/link";
import { dataISO, primeiroNome, zap } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { MensagemPronta } from "@/componentes/MensagemPronta";
import { chamarRetorno, primeiraSemana } from "@/nucleo/voz";
import { concluirTarefa } from "@/servidor/acoes";
import { motivosDe, naPrimeiraSemana, quemChamar } from "@/servidor/atencao";
import { vozDe } from "@/servidor/cuidados";
import { adiarRetorno } from "@/servidor/acoes-gestao";
import { dados, semEstagiaria } from "@/servidor/contexto";
export const metadata = { title: "Retornos" };
export default async function Retornos() {
  await semEstagiaria();
  const hoje = dataISO(new Date());
  const { lista, novos, voz } = await dados(async (tx) => ({ lista: await quemChamar(tx, hoje), voz: await vozDe(tx), novos: await naPrimeiraSemana(tx, hoje) }));
  return (<>
    {novos.length > 0 && <section className="bloco"><h2>Primeira semana com o plano</h2><p className="suave">Os primeiros dias pedem atenção. Pergunte como foi, sem cobrar.</p>
      <ul className="lista">{novos.map((r) => <li key={r.tarefa}><Link className="nome" href={`/pacientes/${r.id}`}>{r.nome}</Link><p className="suave">Recebeu o plano há {r.dias} dias.{r.observar && ` Combinado observar: ${r.observar}.`}{r.telefone && !r.aceita_whatsapp && " Não autorizou contato por WhatsApp."}</p>
        <BotaoJanela botao="Ver mensagem" classe="botao discreto" titulo="Ver mensagem"><MensagemPronta texto={primeiraSemana(primeiroNome(r), voz)} telefone={r.aceita_whatsapp ? r.telefone : null} evitar={voz.evitar} /></BotaoJanela>
        <Formulario acao={concluirTarefa} botao="Já perguntei" tipo="discreto"><input type="hidden" name="id" value={r.tarefa} /></Formulario></li>)}</ul></section>}
    <section className="bloco"><h2>Quem chamar</h2><p className="suave">Pessoas sem consulta marcada que já deveriam ter voltado. Você decide se envia.</p>
      {lista.length ? <ul className="lista">{lista.map((r) => {
        const motivos = motivosDe(r, hoje);
        return <li key={r.id} className="linha"><div><Link className="nome" href={`/pacientes/${r.id}`}>{r.nome}</Link><p className="suave">{motivos.join(" ")}</p>{r.telefone && !r.aceita_whatsapp && <p className="suave">Não autorizou contato por WhatsApp.</p>}</div>
          <div className="acoes">{r.telefone && r.aceita_whatsapp && <a className="botao discreto" target="_blank" rel="noopener noreferrer" href={zap(r.telefone, chamarRetorno(primeiroNome(r), voz))}>Abrir mensagem</a>}
            <Link className="botao discreto" href={`/agenda/nova?paciente=${r.id}`}>Marcar</Link>
            <Formulario acao={adiarRetorno} botao="Já chamei, lembrar em 7 dias" tipo="discreto"><input type="hidden" name="paciente" value={r.id} /><input type="hidden" name="dias" value="7" /></Formulario></div></li>; })}</ul>
        : <p className="vazio">Ninguém atrasado para voltar.</p>}</section></>
  );
}
