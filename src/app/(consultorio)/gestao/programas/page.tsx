import Link from "next/link";
import { dataBR, reais } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { arquivarPrograma, salvarPrograma } from "@/servidor/acoes-gestao";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Programas" };
export default async function Programas() {
  const d = await dados(async (tx, q) => ({ nutri: q.funcao === "nutricionista",
    lista: (await tx.query<{ id: string; nome: string; descricao: string; consultas: number; validade_dias: number; intervalo_dias: number; valor: string; falta_desconta: boolean }>("select id, nome, descricao, consultas, validade_dias, intervalo_dias, valor, falta_desconta from app.programa where arquivado_em is null order by lower(nome)")).rows,
    ativos: (await tx.query<{ id: string; paciente_id: string; paciente: string; nome: string; fim: string; saldo: number; consultas: number }>(`select g.id, g.paciente_id, p.nome paciente, g.nome, g.fim::text, g.consultas, g.consultas - (select count(*) from app.programa_uso u where u.programa_paciente_id = g.id)::int saldo
      from app.programa_paciente g join app.paciente p on p.id = g.paciente_id where g.encerrado_em is null and g.fim >= current_date order by g.fim`)).rows }));
  return (<>
    <section className="bloco"><h2>Pacientes em programa</h2>{d.ativos.length ? <ul className="lista">{d.ativos.map((g) => <li key={g.id} className="linha"><div><Link className="nome" href={`/pacientes/${g.paciente_id}/programa`}>{g.paciente}</Link><p className="suave">{g.nome}, até {dataBR(g.fim)}</p></div><span className="numero">{g.saldo} de {g.consultas} consultas</span></li>)}</ul>
      : <p className="vazio">Ninguém em programa agora. O programa começa na ficha do paciente.</p>}</section>
    <section className="bloco"><h2>Programas que você oferece</h2>{d.lista.length ? <ul className="lista">{d.lista.map((g) => <li key={g.id} className="linha"><div><span className="nome">{g.nome}</span>
      <p className="suave">{g.consultas} consultas em {g.validade_dias} dias, retorno a cada {g.intervalo_dias} dias. {g.falta_desconta ? "Falta desconta do saldo." : "Falta não desconta do saldo."}</p>{g.descricao && <p className="quebra">{g.descricao}</p>}</div>
      <div className="acoes"><strong className="numero">{reais(g.valor)}</strong>{d.nutri && <Formulario acao={arquivarPrograma} botao="Arquivar" tipo="discreto" confirmar="Arquivar programa"><input type="hidden" name="id" value={g.id} /></Formulario>}</div></li>)}</ul> : <p className="vazio">Nenhum programa criado.</p>}
      {d.nutri && <BotaoJanela botao="Novo programa" classe="botao discreto" titulo="Novo programa"><Formulario acao={salvarPrograma} botao="Guardar programa" limpar className="campos">
        <label className="campo">Nome<input name="nome" required maxLength={120} /></label>
        <div className="par"><label className="campo">Consultas<input name="consultas" type="number" min={1} max={60} required /></label><label className="campo">Validade em dias<input name="validade" type="number" min={7} max={730} required defaultValue={90} /></label><label className="campo">Dias entre consultas<input name="intervalo" type="number" min={1} max={365} required defaultValue={30} /></label><label className="campo">Valor em reais<input name="valor" inputMode="decimal" required /></label></div>
        <label className="campo">O que inclui<textarea name="descricao" maxLength={2000} /></label>
        <label className="marcar"><input name="falta" type="checkbox" />Falta sem aviso desconta do saldo</label><p className="suave">Combine essa regra por escrito, no contrato do paciente.</p></Formulario></BotaoJanela>}</section>
  </>);
}
