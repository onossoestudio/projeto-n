import Link from "next/link";
import { notFound } from "next/navigation";
import { dataBR, dataISO, reais } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { FaltaFinalizar } from "@/componentes/FaltaFinalizar";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { EscolherPaciente, FORMA, Receber } from "@/componentes/Gestao";
import { contratar, desligarFamilia, encerrarPrograma, ligarFamilia } from "@/servidor/acoes-gestao";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Programa e pagamentos" };
type G = { id: string; nome: string; inicio: string; fim: string; consultas: number; saldo: number; valor: string; falta_desconta: boolean; encerrado_em: Date | null };
type L = { id: string; descricao: string; valor: string; vencimento: string; pago_em: string | null; forma: string | null };
type V = { id: string; outro: string; nome: string; parentesco: string; paga: boolean; responsavel: boolean };
export default async function Programa({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p, funcao, nutri, pode, clinica } = await ficha(id);
  if (funcao === "estagiaria") notFound();
  const hoje = dataISO(new Date());
  const d = await dados(async (tx) => ({
    programas: (await tx.query<G>("select g.id, g.nome, g.inicio::text, g.fim::text, g.consultas, g.valor, g.falta_desconta, g.encerrado_em, g.consultas - (select count(*) from app.programa_uso u where u.programa_paciente_id = g.id)::int saldo from app.programa_paciente g where g.paciente_id = $1 order by g.inicio desc", [id])).rows,
    ofertas: nutri ? (await tx.query<{ id: string; nome: string; valor: string }>("select id, nome, valor from app.programa where arquivado_em is null order by lower(nome)")).rows : [],
    contas: pode("recebimentos") ? (await tx.query<L>("select id, descricao, valor, vencimento::text, pago_em::text, forma from app.lancamento where paciente_id = $1 and cancelado_em is null order by pago_em is not null, vencimento desc limit 100", [id])).rows : [],
    familia: (await tx.query<V>("select v.id, p.id outro, p.nome, v.parentesco, v.paga, v.dependente_id = $1 responsavel from app.vinculo_familiar v join app.paciente p on p.id = case when v.responsavel_id = $1 then v.dependente_id else v.responsavel_id end where $1 in (v.responsavel_id, v.dependente_id) order by p.nome", [id])).rows,
    pacientes: (await tx.query<{ id: string; nome: string }>("select id, nome from app.paciente where arquivado_em is null and id <> $1 order by lower(nome)", [id])).rows,
  }));
  return (<><Cabeca sobre="Programa e pagamentos" titulo={p.nome} voltar={clinica ? undefined : [`/pacientes/${id}`, "Voltar para a ficha"]} /><div className="pilha">
    <section className="cartela"><h2>Programa</h2>{d.programas.length ? <ul className="lista">{d.programas.map((g) => { const ativo = !g.encerrado_em && g.fim >= hoje; return <li key={g.id} className="linha"><div><span className="nome">{g.nome}</span><p className="suave">{dataBR(g.inicio)} a {dataBR(g.fim)}. {g.falta_desconta ? "Falta desconta do saldo." : "Falta não desconta do saldo."}</p><span className={`situacao ${ativo ? "confirmada" : "realizada"}`}>{ativo ? "Ativo" : "Encerrado"}</span></div>
      <div className="acoes"><strong className="numero">{g.saldo} de {g.consultas} consultas</strong>{ativo && nutri && <Formulario acao={encerrarPrograma} botao="Encerrar" tipo="discreto" confirmar="Encerrar programa"><input type="hidden" name="id" value={g.id} /></Formulario>}</div></li>; })}</ul> : <p className="vazio">Sem programa contratado.</p>}
      {nutri && (d.ofertas.length ? <BotaoJanela botao="Iniciar programa" classe="botao discreto" sobre="Programa" titulo="Iniciar programa"><Formulario acao={contratar} botao="Iniciar programa" className="campos"><input type="hidden" name="paciente" value={id} />
        <label className="campo">Programa<select name="programa" required>{d.ofertas.map((o) => <option key={o.id} value={o.id}>{o.nome}, {reais(o.valor)}</option>)}</select></label>
        <div className="par"><label className="campo">Início<input name="inicio" type="date" required defaultValue={hoje} /></label><label className="campo">Parcelas<input name="parcelas" type="number" min={1} max={24} required defaultValue={1} /></label></div></Formulario></BotaoJanela> : <p className="suave"><Link href="/gestao/programas">Crie um programa</Link> para poder iniciar aqui.</p>)}</section>
    {pode("recebimentos") && <section className="cartela"><h2>Pagamentos</h2>{d.contas.length ? <ul className="lista">{d.contas.map((l) => <li key={l.id} className="linha"><div><span className="nome">{l.descricao}</span><p className="suave">{l.pago_em ? `Pago em ${dataBR(l.pago_em)}, ${FORMA[l.forma ?? "outro"]}` : `Vence em ${dataBR(l.vencimento)}`}</p>{!l.pago_em && l.vencimento < hoje && <span className="situacao faltou">Atrasado</span>}{!l.pago_em && <Receber id={l.id} paciente={id} />}</div><strong className="numero">{reais(l.valor)}</strong></li>)}</ul> : <p className="vazio">Nenhum pagamento registrado.</p>}
      <FaltaFinalizar>Link para pagar com cartão. Por enquanto, use o Pix ou registre o que recebeu na maquininha.</FaltaFinalizar></section>}
    <section className="cartela"><h2>Família</h2>{d.familia.length ? <ul className="lista">{d.familia.map((v) => <li key={v.id} className="linha"><div><Link className="nome" href={`/pacientes/${v.outro}`}>{v.nome}</Link><p className="suave">{v.responsavel ? "Responsável" : "Dependente"}, {v.parentesco}{v.paga && ". O responsável paga as consultas"}</p></div>
      <Formulario acao={desligarFamilia} botao="Remover" tipo="discreto" confirmar="Remover vínculo"><input type="hidden" name="id" value={v.id} /></Formulario></li>)}</ul> : <p className="vazio">Nenhum vínculo. Quem está ligado aqui divide a mesma lista de compras.</p>}
      <BotaoJanela botao="Ligar a outra pessoa" classe="botao discreto" sobre="Família" titulo="Ligar a outra pessoa"><Formulario acao={ligarFamilia} botao="Criar vínculo" limpar className="campos"><input type="hidden" name="paciente" value={id} />
        <label className="campo">Pessoa<EscolherPaciente nome="outro" lista={d.pacientes} /></label><div className="par"><label className="campo">Papel deste paciente<select name="papel"><option value="dependente">Responsável pela outra pessoa</option><option value="responsavel">Dependente da outra pessoa</option></select></label><label className="campo">Parentesco<input name="parentesco" required maxLength={40} placeholder="mãe" /></label></div>
        <label className="marcar"><input name="paga" type="checkbox" />O responsável paga as consultas</label></Formulario></BotaoJanela></section></div>
  </>);
}
