import Link from "next/link";
import { dataBR, dataISO, primeiroNome, somarDias, zap } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { MensagemPronta } from "@/componentes/MensagemPronta";
import { chamarRetorno, primeiraSemana } from "@/nucleo/voz";
import { concluirTarefa } from "@/servidor/acoes";
import { vozDe } from "@/servidor/cuidados";
import { adiarRetorno } from "@/servidor/acoes-gestao";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Retornos" };
type R = { id: string; nome: string; como_chamar: string | null; telefone: string | null; aceita_whatsapp: boolean; ultima: string | null; faltou: string | null; saldo: number | null; consultas: number | null; fim: string | null; intervalo: number };
export default async function Retornos() {
  const hoje = dataISO(new Date());
  // Entra na fila quem não tem consulta marcada e passou do prazo, faltou ou está com programa acabando.
  const lista = await dados(async (tx) => (await tx.query<R>(`select * from (
    select p.id, p.nome, p.como_chamar, p.telefone, p.aceita_whatsapp, g.saldo, g.consultas, g.fim::text,
      (select max((c.inicio at time zone 'America/Sao_Paulo')::date)::text from app.consulta c where c.paciente_id = p.id and c.situacao = 'realizada') ultima,
      (select max((c.inicio at time zone 'America/Sao_Paulo')::date)::text from app.consulta c where c.paciente_id = p.id and c.situacao = 'faltou') faltou,
      coalesce(g.intervalo_dias, (select (regras ->> 'retorno_dias')::int from app.consultorio), 30) intervalo
    from app.paciente p left join lateral (select x.fim, x.intervalo_dias, x.consultas, x.consultas - (select count(*) from app.programa_uso u where u.programa_paciente_id = x.id)::int saldo
      from app.programa_paciente x where x.paciente_id = p.id and x.encerrado_em is null and x.fim >= $1::date order by x.fim limit 1) g on true
    where p.arquivado_em is null and not p.demonstracao
      and not exists (select 1 from app.consulta c where c.paciente_id = p.id and c.situacao in ('agendada', 'confirmada') and c.inicio > now())
      and not exists (select 1 from app.retorno_adiado a where a.paciente_id = p.id and a.ate > $1::date)) x
    where x.ultima::date + x.intervalo <= $1::date or x.faltou > coalesce(x.ultima, '') or (x.saldo > 0 or x.consultas = 0) and x.fim::date - 15 <= $1::date
    order by coalesce(x.ultima, x.faltou) limit 200`, [hoje])).rows);
  // Quem recebeu o plano há 5 dias ou mais e ainda não foi perguntado. Some quando a tarefa é concluída.
  const { novos, voz } = await dados(async (tx) => ({ voz: await vozDe(tx), novos: (await tx.query<{ tarefa: string; id: string; nome: string; como_chamar: string | null; telefone: string | null; aceita_whatsapp: boolean; dias: number; observar: string | null }>(`
    select t.id tarefa, p.id, p.nome, p.como_chamar, p.telefone, p.aceita_whatsapp, ($1::date - (t.criado_em at time zone 'America/Sao_Paulo')::date)::int dias, (select c.observar from app.cuidado c where c.paciente_id = p.id) observar
      from app.tarefa t join app.paciente p on p.id = t.paciente_id
     where t.titulo = 'Perguntar como foi a primeira semana' and t.concluida_em is null and p.arquivado_em is null and not p.demonstracao
       and (t.criado_em at time zone 'America/Sao_Paulo')::date <= $1::date - 5 order by t.criado_em limit 100`, [hoje])).rows }));
  return (<>
    {novos.length > 0 && <section className="bloco"><h2>Primeira semana com o plano</h2><p className="suave">Os primeiros dias pedem atenção. Pergunte como foi, sem cobrar.</p>
      <ul className="lista">{novos.map((r) => <li key={r.tarefa}><Link className="nome" href={`/pacientes/${r.id}`}>{r.nome}</Link><p className="suave">Recebeu o plano há {r.dias} dias.{r.observar && ` Combinado observar: ${r.observar}.`}{r.telefone && !r.aceita_whatsapp && " Não autorizou contato por WhatsApp."}</p>
        <BotaoJanela botao="Ver mensagem" classe="botao discreto" titulo="Ver mensagem"><MensagemPronta texto={primeiraSemana(primeiroNome(r), voz)} telefone={r.aceita_whatsapp ? r.telefone : null} evitar={voz.evitar} /></BotaoJanela>
        <Formulario acao={concluirTarefa} botao="Já perguntei" tipo="discreto"><input type="hidden" name="id" value={r.tarefa} /></Formulario></li>)}</ul></section>}
    <section className="bloco"><h2>Quem chamar</h2><p className="suave">Pessoas sem consulta marcada que já deveriam ter voltado. Você decide se envia.</p>
      {lista.length ? <ul className="lista">{lista.map((r) => {
        const motivos = [r.faltou && r.faltou > (r.ultima ?? "") && `Faltou em ${dataBR(r.faltou)}.`, r.ultima && somarDias(r.ultima, r.intervalo) <= hoje && `Retorno previsto para ${dataBR(somarDias(r.ultima, r.intervalo))}.`,
          (r.saldo || r.consultas === 0) && r.fim && somarDias(r.fim, -15) <= hoje && `Serviço termina em ${dataBR(r.fim)}${r.saldo ? ` com ${r.saldo} ${r.saldo === 1 ? "consulta" : "consultas"} no saldo` : ""}.`].filter(Boolean);
        return <li key={r.id} className="linha"><div><Link className="nome" href={`/pacientes/${r.id}`}>{r.nome}</Link><p className="suave">{motivos.join(" ")}</p>{r.telefone && !r.aceita_whatsapp && <p className="suave">Não autorizou contato por WhatsApp.</p>}</div>
          <div className="acoes">{r.telefone && r.aceita_whatsapp && <a className="botao discreto" target="_blank" rel="noopener noreferrer" href={zap(r.telefone, chamarRetorno(primeiroNome(r), voz))}>Abrir mensagem</a>}
            <Link className="botao discreto" href={`/agenda/nova?paciente=${r.id}`}>Marcar</Link>
            <Formulario acao={adiarRetorno} botao="Já chamei, lembrar em 7 dias" tipo="discreto"><input type="hidden" name="paciente" value={r.id} /><input type="hidden" name="dias" value="7" /></Formulario></div></li>; })}</ul>
        : <p className="vazio">Ninguém atrasado para voltar.</p>}</section></>
  );
}
