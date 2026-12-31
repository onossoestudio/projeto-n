import Link from "next/link";
import { notFound } from "next/navigation";
import { dataBR, dataISO, reais, somarDias } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { FaltaFinalizar } from "@/componentes/FaltaFinalizar";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { FormContratar } from "@/componentes/Servicos";
import { Comprovante, EscolherPaciente, FORMA, Receber } from "@/componentes/Gestao";
import { desligarFamilia, encerrarPrograma, ligarFamilia } from "@/servidor/acoes-gestao";
import { SQL_SERVICOS, type Servico } from "@/nucleo/servicos";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Serviços e pagamentos" };
type G = { id: string; programa_id: string; modalidade: string | null; pago: string; parcelas: number; pagas: number; abertas: number; atrasadas: number; nome: string; inicio: string; fim: string; consultas: number; saldo: number; valor: string; falta_desconta: boolean; encerrado_em: Date | null };
type L = { id: string; descricao: string; valor: string; vencimento: string; pago_em: string | null; forma: string | null; cobrado_em: string | null; comprovante_id: string | null };
type V = { id: string; outro: string; nome: string; parentesco: string; paga: boolean; responsavel: boolean };
export default async function Programa({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p, nutri, pode, le } = await ficha(id);
  const cobra = pode("recebimentos"), familia = pode("cadastro");
  if (!cobra && !familia) notFound();
  const hoje = dataISO(new Date());
  const d = await dados(async (tx) => ({
    programas: (await tx.query<G>("select g.id, g.programa_id, g.modalidade, g.nome, x.*, g.inicio::text, g.fim::text, g.consultas, g.valor, g.falta_desconta, g.encerrado_em, g.consultas - (select count(*) from app.programa_uso u where u.programa_paciente_id = g.id)::int saldo from app.programa_paciente g cross join lateral (select count(*)::int parcelas, count(l.pago_em)::int pagas, count(*) filter (where l.pago_em is null)::int abertas, count(*) filter (where l.pago_em is null and l.vencimento < $2::date)::int atrasadas, coalesce(sum(l.valor) filter (where l.pago_em is not null), 0) pago from app.lancamento l where l.programa_paciente_id = g.id and l.cancelado_em is null) x where g.paciente_id = $1 order by g.inicio desc", [id, hoje])).rows,
    ofertas: nutri ? (await tx.query<Servico>(SQL_SERVICOS)).rows : [],
    contas: pode("recebimentos") ? (await tx.query<L>("select id, descricao, valor, vencimento::text, pago_em::text, forma, cobrado_em::text, comprovante_id from app.lancamento where paciente_id = $1 and cancelado_em is null order by pago_em is not null, case when pago_em is null then vencimento end, vencimento desc limit 100", [id])).rows : [],
    familia: (await tx.query<V>("select v.id, p.id outro, p.nome, v.parentesco, v.paga, v.dependente_id = $1 responsavel from app.vinculo_familiar v join app.paciente p on p.id = case when v.responsavel_id = $1 then v.dependente_id else v.responsavel_id end where $1 in (v.responsavel_id, v.dependente_id) order by p.nome", [id])).rows,
    pacientes: (await tx.query<{ id: string; nome: string }>("select id, nome from app.paciente where arquivado_em is null and id <> $1 order by lower(nome)", [id])).rows,
  }));
  return (<><Cabeca sobre={cobra ? "Serviços e pagamentos" : "Família"} titulo={p.nome} voltar={le ? undefined : [`/pacientes/${id}`, "Voltar para a ficha"]} /><div className="pilha">
    {cobra && <section className="cartela"><h2>Serviços contratados</h2>{d.programas.length ? <ul className="lista">{d.programas.map((g) => { const ativo = !g.encerrado_em && g.fim >= hoje; return <li key={g.id} className="linha"><div><span className="nome">{g.nome}</span><p className="suave">{dataBR(g.inicio)} a {dataBR(g.fim)}{g.modalidade && `, só ${g.modalidade}`}. {g.consultas > 0 && (g.falta_desconta ? "Falta desconta do saldo." : "Falta não desconta do saldo.")}</p>
        {pode("recebimentos") && <p className="suave">{g.parcelas ? `Pago ${reais(g.pago)} de ${reais(g.valor)}, ${g.pagas} de ${g.parcelas} ${g.parcelas === 1 ? "parcela" : "parcelas"}.` : "Sem cobrança."}</p>}
        <span className={`situacao ${ativo ? "confirmada" : "realizada"}`}>{ativo ? "Ativo" : "Encerrado"}</span>{pode("recebimentos") && g.atrasadas > 0 && <> <span className="situacao faltou">{g.atrasadas === 1 ? "1 parcela atrasada" : `${g.atrasadas} parcelas atrasadas`}</span></>}</div>
      <div className="acoes"><strong className="numero">{g.consultas ? `${g.saldo} de ${g.consultas} ${g.consultas === 1 ? "consulta" : "consultas"}` : "Sem consultas"}</strong>
        {nutri && d.ofertas.some((o) => o.id === g.programa_id) && <BotaoJanela botao="Renovar" classe="botao discreto" sobre="Serviços" titulo="Renovar serviço"><FormContratar paciente={id} servicos={d.ofertas} inicial={g.programa_id} inicio={ativo ? somarDias(g.fim, 1) : hoje} /></BotaoJanela>}
        {ativo && nutri && <BotaoJanela botao="Encerrar" classe="botao discreto" sobre={g.nome} titulo="Encerrar serviço"><Formulario acao={encerrarPrograma} botao="Encerrar serviço" className="campos"><input type="hidden" name="id" value={g.id} /><p>O saldo de consultas deixa de valer. O que já foi entregue ao paciente continua disponível.</p>
          {g.abertas > g.atrasadas && <label className="marcar"><input name="parcelas" type="checkbox" />Cancelar também as parcelas a vencer</label>}{g.atrasadas > 0 && <p className="suave">Parcela atrasada continua em aberto. Se quiser, cancele em Gestão.</p>}</Formulario></BotaoJanela>}</div></li>; })}</ul> : <p className="vazio">Nenhum serviço contratado.</p>}
      {nutri && (d.ofertas.length ? <BotaoJanela botao="Contratar serviço" classe="botao discreto" sobre="Serviços" titulo="Contratar serviço"><FormContratar paciente={id} servicos={d.ofertas} inicio={hoje} /></BotaoJanela> : <p className="suave"><Link href="/gestao/programas">Cadastre um serviço</Link> para poder contratar aqui.</p>)}</section>}
    {pode("recebimentos") && <section className="cartela"><h2>Pagamentos</h2>{d.contas.length ? <ul className="lista">{d.contas.map((l) => <li key={l.id} className="linha"><div><span className="nome">{l.descricao}</span><p className="suave">{l.pago_em ? `Pago em ${dataBR(l.pago_em)}, ${FORMA[l.forma ?? "outro"]}` : `Vence em ${dataBR(l.vencimento)}`}</p>{!l.pago_em && l.vencimento < hoje && <span className="situacao faltou">Atrasado</span>}{!l.pago_em && <Receber id={l.id} paciente={id} cobrado={l.cobrado_em} />}{(l.pago_em || l.comprovante_id) && <div className="acoes"><Comprovante id={l.id} paciente={id} arquivo={l.comprovante_id} /></div>}</div><strong className="numero">{reais(l.valor)}</strong></li>)}</ul> : <p className="vazio">Nenhum pagamento registrado.</p>}
      <FaltaFinalizar>Link para pagar com cartão. Por enquanto, use o Pix ou registre o que recebeu na maquininha.</FaltaFinalizar></section>}
    {familia && <section className="cartela"><h2>Família</h2>{d.familia.length ? <ul className="lista">{d.familia.map((v) => <li key={v.id} className="linha"><div><Link className="nome" href={`/pacientes/${v.outro}`}>{v.nome}</Link><p className="suave">{v.responsavel ? "Responsável" : "Dependente"}, {v.parentesco}{v.paga && ". O responsável paga as consultas"}</p></div>
      {pode("cadastro") && <Formulario acao={desligarFamilia} botao="Remover" tipo="discreto" confirmar="Remover vínculo"><input type="hidden" name="id" value={v.id} /></Formulario>}</li>)}</ul> : <p className="vazio">Nenhum vínculo. Quem está ligado aqui divide a mesma lista de compras.</p>}
      {pode("cadastro") && <BotaoJanela botao="Ligar a outra pessoa" classe="botao discreto" sobre="Família" titulo="Ligar a outra pessoa"><Formulario acao={ligarFamilia} botao="Criar vínculo" limpar className="campos"><input type="hidden" name="paciente" value={id} />
        <label className="campo">Pessoa<EscolherPaciente nome="outro" lista={d.pacientes} /></label><div className="par"><label className="campo">Papel deste paciente<select name="papel"><option value="dependente">Responsável pela outra pessoa</option><option value="responsavel">Dependente da outra pessoa</option></select></label><label className="campo">Parentesco<input name="parentesco" required maxLength={40} placeholder="mãe" /></label></div>
        <label className="marcar"><input name="paga" type="checkbox" />O responsável paga as consultas</label></Formulario></BotaoJanela>}</section>}</div>
  </>);
}
