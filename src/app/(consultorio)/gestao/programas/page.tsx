import Link from "next/link";
import { dataBR, reais } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { FormServico } from "@/componentes/Servicos";
import { SQL_SERVICOS, resumoServico, type Servico } from "@/nucleo/servicos";
import { arquivarPrograma } from "@/servidor/acoes-gestao";
import { dados, exigir } from "@/servidor/contexto";
export const metadata = { title: "Serviços e programas" };
export default async function Programas() {
  await exigir("recebimentos");
  const d = await dados(async (tx, q) => { const nutri = q.funcao === "nutricionista"; return { nutri,
    lista: (await tx.query<Servico>(SQL_SERVICOS)).rows,
    // Soma o que veio de contratação e o que veio de consulta avulsa marcada na agenda.
    recebido: new Map(nutri ? (await tx.query<{ id: string; total: string }>(`select coalesce(g.programa_id, c.servico_id) id, sum(l.valor) total from app.lancamento l left join app.programa_paciente g on g.id = l.programa_paciente_id
      left join app.consulta c on c.id = l.consulta_id where l.pago_em is not null and l.cancelado_em is null and coalesce(g.programa_id, c.servico_id) is not null group by 1`)).rows.map((l) => [l.id, l.total]) : []),
    ativos: (await tx.query<{ id: string; programa_id: string; paciente_id: string; paciente: string; nome: string; fim: string; saldo: number; consultas: number }>(`select g.id, g.programa_id, g.paciente_id, p.nome paciente, g.nome, g.fim::text, g.consultas, g.consultas - (select count(*) from app.programa_uso u where u.programa_paciente_id = g.id)::int saldo
      from app.programa_paciente g join app.paciente p on p.id = g.paciente_id where g.encerrado_em is null and g.fim >= (now() at time zone 'America/Sao_Paulo')::date order by g.fim`)).rows }; });
  const situacao = (id: string) => { const n = d.ativos.filter((g) => g.programa_id === id).length, r = d.recebido.get(id); return [n ? `${n} ${n === 1 ? "contratação ativa" : "contratações ativas"}` : "Nenhuma contratação ativa", r && `${reais(r)} recebidos`].filter(Boolean).join(", "); };
  return (<>
    <section className="bloco"><div className="linha"><h2>Seus serviços</h2>{d.nutri && <BotaoJanela botao="Novo serviço" sobre="Serviços" titulo="Novo serviço"><FormServico /></BotaoJanela>}</div>
      {d.lista.length ? <ul className="lista">{d.lista.map((g) => <li key={g.id} className="linha"><div><span className="nome">{g.nome}</span><p className="suave">{resumoServico(g)}{g.falta_desconta && " Falta sem aviso desconta do saldo."}</p>{g.descricao && <p className="quebra">{g.descricao}</p>}<p className="suave">{situacao(g.id)}.</p></div>
        <div className="acoes"><strong className="numero">{reais(g.valor)}{g.parcelas > 1 && <small className="suave"> em {g.parcelas} parcelas</small>}</strong>{d.nutri && <><BotaoJanela botao="Editar" classe="botao discreto" sobre="Serviços" titulo="Editar serviço"><FormServico s={g} /></BotaoJanela><Formulario acao={arquivarPrograma} botao="Arquivar" tipo="discreto" confirmar="Arquivar serviço"><input type="hidden" name="id" value={g.id} /></Formulario></>}</div></li>)}</ul>
        : <p className="vazio">{d.nutri ? "Nenhum serviço cadastrado. Comece por consulta avulsa, consultoria on-line, 3 meses, 6 meses ou 1 ano, com o nome que você usa." : "Nenhum serviço cadastrado."}</p>}</section>
    <section className="bloco"><h2>Contratações ativas</h2>{d.ativos.length ? <ul className="lista">{d.ativos.map((g) => <li key={g.id} className="linha"><div><Link className="nome" href={`/pacientes/${g.paciente_id}/programa`}>{g.paciente}</Link><p className="suave">{g.nome}, até {dataBR(g.fim)}</p></div><span className="numero">{g.consultas ? `${g.saldo} de ${g.consultas} ${g.consultas === 1 ? "consulta" : "consultas"}` : "Sem consultas"}</span></li>)}</ul>
      : <p className="vazio">Ninguém com serviço ativo agora. A contratação é feita na ficha do paciente, em Serviços e pagamentos.</p>}</section>
  </>);
}
