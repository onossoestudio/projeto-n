import Link from "next/link";
import { redirect } from "next/navigation";
import { dataBR, dataISO, reais } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { Preco } from "@/componentes/Preco";
import { BotaoJanela } from "@/componentes/Janela";
import { CampoCategoria, Categorizar, Comprovante, EscolherPaciente, FORMA, Formas, Receber } from "@/componentes/Gestao";
import { encerrarFixo, lancar, mudarLancamento, pagarFixo, salvarFixo } from "@/servidor/acoes-gestao";
import { permite } from "@/nucleo/equipe";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Gestão" };
type L = { id: string; tipo: "entrada" | "saida"; descricao: string; valor: string; vencimento: string; pago_em: string | null; forma: string | null; paciente_id: string | null; paciente: string | null; custo_fixo_id: string | null; cobrado_em: string | null; comprovante_id: string | null; categoria: string | null };
type F = { id: string; nome: string; valor: string; vencimento: string; fim: string | null; categoria: string | null };
const vizinho = (m: string, n: number) => { const [a, b] = m.split("-").map(Number) as [number, number]; return new Date(Date.UTC(a, b - 1 + n, 1)).toISOString().slice(0, 7); };
export default async function Mes({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const q = await acesso();
  if (!permite(q, "recebimentos")) redirect(permite(q, "agenda") ? "/gestao/retornos" : "/gestao/aniversarios");
  const hoje = dataISO(new Date()), pedido = (await searchParams).mes ?? "";
  const mes = /^20\d{2}-(0[1-9]|1[0-2])$/.test(pedido) ? pedido : hoje.slice(0, 7), dia1 = `${mes}-01`;
  const d = await dados(async (tx, quem) => {
    const nutri = quem.funcao === "nutricionista";
    // Pendência de mês anterior continua na lista até alguém resolver.
    const lista = (await tx.query<L>(`select l.id, l.tipo, l.descricao, l.valor, l.vencimento::text, l.pago_em::text, l.forma, l.paciente_id, p.nome paciente, l.custo_fixo_id, l.cobrado_em::text, l.comprovante_id, l.categoria
      from app.lancamento l left join app.paciente p on p.id = l.paciente_id where l.cancelado_em is null
        and (date_trunc('month', coalesce(l.pago_em, l.vencimento)) = $1::date or (l.pago_em is null and l.vencimento < $1::date and $1::date <= $2::date))
      order by l.pago_em is not null, l.vencimento, l.descricao limit 500`, [dia1, hoje])).rows;
    const fixos = nutri ? (await tx.query<F>(`select c.id, c.nome, c.valor, c.fim::text, c.categoria, least($1::date + c.dia - 1, ($1::date + interval '1 month - 1 day')::date)::text vencimento from app.custo_fixo c
      where c.arquivado_em is null and c.inicio < $1::date + interval '1 month' and (c.fim is null or c.fim >= $1::date)
        and not exists (select 1 from app.lancamento l where l.custo_fixo_id = c.id and l.mes = $1::date and l.cancelado_em is null) order by c.dia`, [dia1])).rows : [];
    const pacientes = nutri ? (await tx.query<{ id: string; nome: string }>("select id, nome from app.paciente where arquivado_em is null order by lower(nome)")).rows : [];
    const programas = nutri ? (await tx.query<{ n: string; previsto: string }>(`select count(distinct g.paciente_id) n, coalesce(sum(l.valor), 0) previsto from app.programa_paciente g
      left join app.lancamento l on l.programa_paciente_id = g.id and l.cancelado_em is null and date_trunc('month', l.vencimento) = $1::date
      where g.encerrado_em is null and g.inicio < $1::date + interval '1 month' and g.fim >= $1::date`, [dia1])).rows[0]! : null;
    const categorias = nutri ? (await tx.query<{ c: string }>("select distinct categoria c from (select categoria from app.lancamento where cancelado_em is null union all select categoria from app.custo_fixo where arquivado_em is null) x where categoria is not null order by 1")).rows.map((x) => x.c) : [];
    return { nutri, lista, fixos, pacientes, programas, categorias };
  });
  const soma = (f: (l: L) => boolean) => d.lista.filter(f).reduce((s, l) => s + Math.round(Number(l.valor) * 100), 0) / 100;
  const recebido = soma((l) => l.tipo === "entrada" && !!l.pago_em), receber = soma((l) => l.tipo === "entrada" && !l.pago_em);
  const pagas = soma((l) => l.tipo === "saida" && !!l.pago_em);
  const aPagar = soma((l) => l.tipo === "saida" && !l.pago_em) + d.fixos.reduce((s, f) => s + Number(f.valor), 0);
  const nomeMes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${dia1}T00:00Z`));
  const linha = (l: L) => (
    <li key={l.id} className="linha"><div><span className="nome">{l.descricao}</span>
      <p className="suave">{l.paciente && <><Link href={`/pacientes/${l.paciente_id}/programa`}>{l.paciente}</Link>. </>}{l.pago_em ? `Pago em ${dataBR(l.pago_em)}, ${FORMA[l.forma ?? "outro"]}` : `Vence em ${dataBR(l.vencimento)}`}{l.categoria && `. ${l.categoria}`}</p>
      {!l.pago_em && l.vencimento < hoje && <span className="situacao faltou">Atrasado</span>}
      {!l.pago_em && <Receber id={l.id} saida={l.tipo === "saida"} paciente={l.tipo === "entrada" ? l.paciente_id : null} cobrado={l.cobrado_em} />}
      <div className="acoes">{(l.pago_em || l.comprovante_id) && (d.nutri || l.tipo === "entrada") && <Comprovante id={l.id} paciente={l.paciente_id} arquivo={l.comprovante_id} />}{d.nutri && l.tipo === "saida" && <Categorizar id={l.id} alvo="lancamento" valor={l.categoria} usadas={d.categorias} />}</div></div>
      <div className="acoes"><strong className="numero">{l.tipo === "saida" ? "-" : ""}{reais(l.valor)}</strong>
        {d.nutri && (l.pago_em && !l.custo_fixo_id ? <Formulario acao={mudarLancamento} botao="Desfazer" tipo="discreto" confirmar="Desfazer pagamento"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="que" value="desfazer" /></Formulario>
          : <Formulario acao={mudarLancamento} botao="Cancelar" tipo="discreto" confirmar="Cancelar lançamento"><input type="hidden" name="id" value={l.id} /><input type="hidden" name="que" value="cancelar" /></Formulario>)}</div></li>
  );
  const pendentes = d.lista.filter((l) => !l.pago_em), feitos = d.lista.filter((l) => l.pago_em);
  return (
    <>
      <div className="linha"><h2>{nomeMes.replace(/^./, (l) => l.toUpperCase())}</h2><div className="acoes"><Link className="botao discreto" href={`/gestao?mes=${vizinho(mes, -1)}`}>Mês anterior</Link><Link className="botao discreto" href={`/gestao?mes=${vizinho(mes, 1)}`}>Próximo mês</Link></div></div>
      {d.nutri && <dl className="resumo">
        <div><dt>Recebido</dt><dd>{reais(recebido)}</dd></div><div><dt>A receber</dt><dd>{reais(receber)}</dd></div>
        <div><dt>Despesas pagas</dt><dd>{reais(pagas)}</dd></div><div><dt>A pagar</dt><dd>{reais(aPagar)}</dd></div>
        <div><dt>Saldo de hoje</dt><dd>{reais(recebido - pagas)}</dd></div></dl>}
      {d.programas && Number(d.programas.n) > 0 && <p className="suave">{d.programas.n} {Number(d.programas.n) === 1 ? "paciente em programa ativo" : "pacientes em programa ativo"}, com {reais(d.programas.previsto)} previstos no mês.</p>}
      <section className="bloco"><h2>Em aberto</h2>
        {pendentes.length || d.fixos.length ? <ul className="lista">{pendentes.map(linha)}{d.fixos.map((f) => (
          <li key={f.id} className="linha"><div><span className="nome">{f.nome}</span><p className="suave">Custo fixo, vence em {dataBR(f.vencimento)}{f.categoria && `. ${f.categoria}`}</p>
            <div className="acoes"><BotaoJanela botao="Marcar como paga" classe="botao discreto" titulo="Marcar como paga"><Formulario acao={pagarFixo} botao="Marcar pagamento" className="campos"><input type="hidden" name="id" value={f.id} /><input type="hidden" name="mes" value={mes} />
              <div className="par"><Preco rotulo="Valor pago" nome="valor" obrigatorio inicial={f.valor} /><label className="campo">Dia<input name="dia" type="date" required defaultValue={hoje} /></label><Formas /></div></Formulario></BotaoJanela><Categorizar id={f.id} alvo="fixo" valor={f.categoria} usadas={d.categorias} /></div></div>
            <div className="acoes"><strong className="numero">-{reais(f.valor)}</strong>{!f.fim && <Formulario acao={encerrarFixo} botao="Encerrar custo" tipo="discreto" confirmar="Encerrar neste mês"><input type="hidden" name="id" value={f.id} /></Formulario>}</div></li>))}</ul>
          : <p className="vazio">Nada em aberto neste mês.</p>}</section>
      <section className="bloco"><h2>Pagos no mês</h2>{feitos.length ? <ul className="lista">{feitos.map(linha)}</ul> : <p className="vazio">Nenhum pagamento neste mês.</p>}</section>
      {d.nutri && <section className="bloco"><h2>Acrescentar</h2>
        <BotaoJanela botao="Novo lançamento" classe="botao discreto" titulo="Novo lançamento"><Formulario acao={lancar} botao="Guardar lançamento" limpar className="campos">
          <div className="par"><label className="campo">Tipo<select name="tipo"><option value="entrada">Entrada</option><option value="saida">Saída</option></select></label><Preco rotulo="Valor" nome="valor" obrigatorio /><label className="campo">Data<input name="vencimento" type="date" required defaultValue={hoje} /></label></div>
          <label className="campo">Descrição<input name="descricao" required maxLength={160} /><small>A secretária pode ler entradas de pacientes. Não escreva dado clínico aqui.</small></label>
          <div className="par"><label className="campo">Paciente<EscolherPaciente lista={d.pacientes} vazio="Nenhum" /></label><Formas /></div>
          <CampoCategoria usadas={d.categorias} dica="Só para saída. Escolha uma ou escreva a sua." />
          <label className="marcar"><input name="pago" type="checkbox" />Já foi pago</label></Formulario></BotaoJanela>
        <BotaoJanela botao="Novo custo fixo" classe="botao discreto" titulo="Novo custo fixo"><Formulario acao={salvarFixo} botao="Guardar custo fixo" limpar className="campos">
          <label className="campo">Nome<input name="nome" required maxLength={120} placeholder="Aluguel" /></label>
          <div className="par"><Preco rotulo="Valor" nome="valor" obrigatorio /><label className="campo">Dia do vencimento<input name="dia" type="number" min={1} max={31} required /></label><label className="campo">A partir de<input name="inicio" type="month" required defaultValue={mes} /></label></div><CampoCategoria usadas={d.categorias} /></Formulario></BotaoJanela></section>}
    </>
  );
}
