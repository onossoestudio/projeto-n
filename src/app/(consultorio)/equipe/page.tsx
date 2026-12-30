import { dataBR, diaCurto, diaLongo, hora, maiuscula } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { Chaves, Convidar } from "@/componentes/Convidar";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { LIGA, descrever, type Ato } from "@/nucleo/atividade";
import { desligadas, ligadas, type DaEquipe } from "@/nucleo/equipe";
import { cancelarConvite, encerrarAcesso } from "@/servidor/acoes";
import { restringir } from "@/servidor/acoes-gestao";
import { NOME_FUNCAO, dados, type Funcao } from "@/servidor/contexto";
export const metadata = { title: "Equipe" };
type Membro = { membro_id: string; nome: string; email: string | null; funcao: Funcao; termino: string | null; restricoes: string[]; liberacoes: string[]; inicio: Date; termo_em: Date | null; ultima: Date | null };
type Feito = Ato & { id: string; nome: string; paciente: string | null; quando: Date };
type Convite = { id: string; nome: string | null; email: string; funcao: DaEquipe; restricoes: string[]; liberacoes: string[]; expira_em: Date };
const Permissoes = ({ id, nome, funcao, restricoes, liberacoes }: { id: string; nome: string; funcao: DaEquipe; restricoes: string[]; liberacoes: string[] }) => <BotaoJanela botao="Permissões" classe="botao discreto" sobre={nome} titulo="Permissões"><Formulario acao={restringir} botao="Salvar permissões" className="campos"><input type="hidden" name="membro" value={id} /><input type="hidden" name="funcao" value={funcao} /><Chaves funcao={funcao} restricoes={restricoes} liberacoes={liberacoes} /></Formulario></BotaoJanela>;
const Mudado = ({ funcao, restricoes, liberacoes }: { funcao: Funcao; restricoes: string[]; liberacoes: string[] }) => { const fora = desligadas(funcao, restricoes), mais = ligadas(funcao, liberacoes); return <>{mais && <p className="suave pequeno">Ligado por você: {mais}.</p>}{fora && <p className="suave pequeno">Desligado: {fora}.</p>}</>; };
export default async function Equipe() {
  const { equipe, convites, funcao, feitos } = await dados(async (tx, quem) => {
    const dona = quem.funcao === "nutricionista";
    return {
      funcao: quem.funcao,
      equipe: (await tx.query<Membro>(`select e.membro_id, e.nome, e.email, e.funcao, e.termino::text, coalesce(m.restricoes, '{}') restricoes, coalesce(m.liberacoes, '{}') liberacoes, m.inicio, m.termo_em,
        (select max(a.quando) from app.auditoria a where a.consultorio_id = m.consultorio_id and a.usuario_id = m.usuario_id) ultima from app.equipe() e left join app.membro m on m.id = e.membro_id`)).rows,
      convites: dona ? (await tx.query<Convite>("select id, nome, email, funcao, restricoes, liberacoes, expira_em from app.convite where usado_em is null and cancelado_em is null and expira_em > now() order by criado_em desc")).rows : [],
      feitos: dona ? (await tx.query<Feito>(`select a.id::text, a.acao, a.alvo, a.campos, a.quando, n.nome, p.nome paciente, c.situacao
        from (select x.* from app.auditoria x where x.consultorio_id = $1 and x.usuario_id in (select m.usuario_id from app.membro m where m.funcao <> 'nutricionista') order by x.quando desc limit 40) a
        join app.nomes_do_historico() n on n.usuario_id = a.usuario_id
        left join app.consulta c on c.id = case when a.alvo = 'consulta' then a.alvo_id::uuid end
        left join app.paciente p on p.id = case when a.alvo = 'paciente' then a.alvo_id::uuid else c.paciente_id end order by a.quando desc`, [quem.consultorioId])).rows : [],
    };
  });
  const dona = funcao === "nutricionista", outros = equipe.filter((m) => m.funcao !== "nutricionista"), dias = [...new Set(feitos.map((f) => maiuscula(diaLongo(f.quando))))];
  const Pessoas = ({ l }: { l: Membro[] }) => <ul className="lista">{l.map((m) => (
    <li key={m.membro_id} className="linha"><div><span className="nome">{m.nome}</span> <span className="situacao realizada">{NOME_FUNCAO[m.funcao]}</span>{dona && m.funcao !== "nutricionista" && <span className={m.termo_em ? "situacao realizada" : "situacao"}>{m.termo_em ? "Termo aceito" : "Sem termo de sigilo"}</span>}
      {m.email && <p className="suave">{m.email}</p>}
      {dona && m.funcao !== "nutricionista" && <p className="suave pequeno">Na equipe desde {diaCurto(m.inicio)}{m.termino && `, até ${dataBR(m.termino)}`}. {m.ultima ? `Última atividade em ${diaCurto(m.ultima)}, ${hora(m.ultima)}.` : "Ainda sem atividade."}</p>}{dona && <Mudado {...m} />}</div>
      {dona && m.funcao !== "nutricionista" && <span className="acoes"><Permissoes id={m.membro_id} nome={m.nome} funcao={m.funcao} restricoes={m.restricoes} liberacoes={m.liberacoes} />
        <Formulario acao={encerrarAcesso} botao="Encerrar acesso" tipo="discreto" confirmar="Encerrar agora"><input type="hidden" name="id" value={m.membro_id} /></Formulario></span>}</li>))}</ul>;
  if (!dona) return <><Cabeca sobre="Conta" titulo="Equipe" nota="Cada pessoa entra com a própria conta e vê só o que a função permite." /><section className="cartela"><Pessoas l={equipe} /></section></>;
  return <><Cabeca sobre="Conta" titulo="Equipe" nota="Cada pessoa entra com a própria conta e vê só o que a função permite." />
    <Convidar>
      {convites.length > 0 && <section className="cartela"><h2>Convites enviados</h2><ul className="lista">{convites.map((c) => (
        <li key={c.id} className="linha"><div><span className="nome">{c.nome ?? c.email}</span> <span className="situacao">Aguardando</span><p className="suave">{c.nome && <>{c.email}<br /></>}{NOME_FUNCAO[c.funcao]}, vence em {diaCurto(c.expira_em)}</p><Mudado {...c} /></div>
          <span className="acoes"><Permissoes id={c.id} nome={c.nome ?? c.email} funcao={c.funcao} restricoes={c.restricoes} liberacoes={c.liberacoes} /><Formulario acao={cancelarConvite} botao="Cancelar convite" tipo="discreto"><input type="hidden" name="id" value={c.id} /></Formulario></span></li>))}</ul></section>}
      <section className="cartela"><h2>Quem está na equipe</h2>{outros.length ? <Pessoas l={outros} /> : <p className="vazio">Só você, por enquanto.</p>}</section>
      <section className="cartela"><h2>Atividade da equipe</h2>{feitos.length ? dias.map((d) => <section key={d} className="dia-feito"><h3 className="sobre">{d}</h3><ul className="limpo">{feitos.filter((f) => maiuscula(diaLongo(f.quando)) === d).map((f) => <li key={f.id}><p><b>{f.nome.split(" ")[0]}</b> {descrever(f)}{f.paciente && <> {LIGA(f)} <span className="reservado">{f.paciente}</span></>}</p><time dateTime={f.quando.toISOString()}>{hora(f.quando)}</time></li>)}</ul></section>)
        : <p className="vazio">O que a equipe fizer no app aparece aqui, com data e hora.</p>}</section></Convidar></>;
}
