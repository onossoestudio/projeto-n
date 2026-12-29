import { Check, Lock, Send, ShieldCheck } from "lucide-react";
import { dataBR, diaCurto, diaLongo, hora, maiuscula } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { LIGA, descrever, type Ato } from "@/nucleo/atividade";
import { SIGILO } from "@/nucleo/sigilo";
import { cancelarConvite, convidar, encerrarAcesso } from "@/servidor/acoes";
import { restringir } from "@/servidor/acoes-gestao";
import { NOME_FUNCAO, dados, type Funcao } from "@/servidor/contexto";
export const metadata = { title: "Equipe" };
type Membro = { membro_id: string; nome: string; email: string | null; funcao: Funcao; termino: string | null; restricoes: string[]; inicio: Date; termo_em: Date | null; ultima: Date | null };
type Feito = Ato & { id: string; nome: string; paciente: string | null; quando: Date };
const AREAS: Record<string, [string, string][]> = {
  secretaria: [["recebimentos", "Ver e marcar pagamentos"]],
  estagiaria: [["anamnese", "Anamnese"], ["prontuario", "Prontuário"], ["avaliacoes", "Avaliações"], ["exames", "Exames"], ["planos", "Planos"], ["contato", "Contato com o paciente"]],
};
const ACESSO: { nome: string; pode: [string, string][]; nao: string[] }[] = [
  { nome: "O que a secretária acessa", pode: [["Agenda", "Marca, remarca, confirma e cancela consultas."], ["Cadastro de pacientes", "Cria fichas e atualiza contato e termos."], ["Pré-consulta", "Envia o link, sem ver as respostas."], ["Cobranças", "Vê e marca pagamentos. Você pode desligar."]],
    nao: ["Prontuário e anamnese", "Respostas da pré-consulta", "Plano alimentar", "Exames, medidas e fotos", "Diário do paciente", "Assistente e lixeira"] },
  { nome: "O que a estagiária acessa", pode: [["Ficha clínica", "Lê anamnese e prontuário. Você escolhe quais partes."], ["Medidas, exames e planos", "Prepara rascunhos. Quem aprova é você."], ["Biblioteca", "Usa e cadastra alimentos e receitas."]],
    nao: ["Pacientes que recusaram estagiária", "Cobranças e valores", "Suas notas", "Documentos assinados", "Assistente e lixeira"] },
];
type Convite = { id: string; nome: string | null; email: string; funcao: Funcao; expira_em: Date };
export default async function Equipe() {
  const { equipe, convites, funcao, feitos } = await dados(async (tx, quem) => {
    const dona = quem.funcao === "nutricionista";
    return {
      funcao: quem.funcao,
      equipe: (await tx.query<Membro>(`select e.membro_id, e.nome, e.email, e.funcao, e.termino::text, coalesce(m.restricoes, '{}') restricoes, m.inicio, m.termo_em,
        (select max(a.quando) from app.auditoria a where a.consultorio_id = m.consultorio_id and a.usuario_id = m.usuario_id) ultima from app.equipe() e left join app.membro m on m.id = e.membro_id`)).rows,
      convites: dona ? (await tx.query<Convite>("select id, nome, email, funcao, expira_em from app.convite where usado_em is null and cancelado_em is null and expira_em > now() order by criado_em desc")).rows : [],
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
      {dona && m.funcao !== "nutricionista" && <p className="suave pequeno">Na equipe desde {diaCurto(m.inicio)}{m.termino && `, até ${dataBR(m.termino)}`}. {m.ultima ? `Última atividade em ${diaCurto(m.ultima)}, ${hora(m.ultima)}.` : "Ainda sem atividade."}</p>}</div>
      {dona && m.funcao !== "nutricionista" && <span className="acoes">{AREAS[m.funcao] && <BotaoJanela botao="Permissões" classe="botao discreto" sobre={m.nome} titulo="Permissões"><Formulario acao={restringir} botao="Salvar permissões" className="campos"><input type="hidden" name="membro" value={m.membro_id} />
        <fieldset className="limpo opcoes"><legend>O que esta pessoa acessa</legend>{AREAS[m.funcao]!.map(([v, n]) => <label key={v} className="opcao"><input type="hidden" name="mostradas" value={v} /><input type="checkbox" name="pode" value={v} defaultChecked={!m.restricoes.includes(v)} />{n}</label>)}</fieldset></Formulario></BotaoJanela>}
        <Formulario acao={encerrarAcesso} botao="Encerrar acesso" tipo="discreto" confirmar="Encerrar agora"><input type="hidden" name="id" value={m.membro_id} /></Formulario></span>}</li>))}</ul>;
  if (!dona) return <><Cabeca sobre="Conta" titulo="Equipe" nota="Cada pessoa entra com a própria conta e vê só o que a função permite." /><section className="cartela"><Pessoas l={equipe} /></section></>;
  return <><Cabeca sobre="Conta" titulo="Equipe" nota="Cada pessoa entra com a própria conta e vê só o que a função permite." />
    <div className="com-direita"><div className="pilha">
      <section className="cartela"><h2>Convidar para a equipe</h2><p className="suave">A pessoa cria o próprio acesso e aceita o termo de sigilo antes de entrar.</p>
        <Formulario acao={convidar} botao="Enviar convite" icone={<Send size={16} aria-hidden />} limpar className="campos convite">
          <div className="par"><label className="campo">Nome<input name="nome" required minLength={2} maxLength={120} autoComplete="off" /></label><label className="campo">E-mail<input name="email" type="email" required maxLength={254} autoComplete="off" /></label></div>
          <div className="par"><label className="campo">Função<select name="funcao"><option value="secretaria">Secretária</option><option value="estagiaria">Estagiária</option></select></label><label className="campo so-estagio">Fim do estágio<input name="termino" type="date" /></label></div>
          <p className="suave pequeno">O convite chega por e-mail e vale 7 dias.</p></Formulario></section>
      {convites.length > 0 && <section className="cartela"><h2>Convites enviados</h2><ul className="lista">{convites.map((c) => (
        <li key={c.id} className="linha"><div><span className="nome">{c.nome ?? c.email}</span> <span className="situacao">Aguardando</span><p className="suave">{c.nome && <>{c.email}<br /></>}{NOME_FUNCAO[c.funcao]}, vence em {diaCurto(c.expira_em)}</p></div>
          <Formulario acao={cancelarConvite} botao="Cancelar convite" tipo="discreto"><input type="hidden" name="id" value={c.id} /></Formulario></li>))}</ul></section>}
      <section className="cartela"><h2>Quem está na equipe</h2>{outros.length ? <Pessoas l={outros} /> : <p className="vazio">Só você, por enquanto.</p>}</section>
      <section className="cartela"><h2>Atividade da equipe</h2>{feitos.length ? dias.map((d) => <section key={d} className="dia-feito"><h3 className="sobre">{d}</h3><ul className="limpo">{feitos.filter((f) => maiuscula(diaLongo(f.quando)) === d).map((f) => <li key={f.id}><p><b>{f.nome.split(" ")[0]}</b> {descrever(f)}{f.paciente && <> {LIGA(f)} <span className="reservado">{f.paciente}</span></>}</p><time dateTime={f.quando.toISOString()}>{hora(f.quando)}</time></li>)}</ul></section>)
        : <p className="vazio">O que a equipe fizer no app aparece aqui, com data e hora.</p>}</section></div>
      <aside className="cartela acesso">{ACESSO.map((a, i) => <details key={a.nome} open={i === 0} name="acesso"><summary>{a.nome}</summary><h3 className="sobre">Pode</h3><ul className="limpo">{a.pode.map(([n, t]) => <li key={n}><Check size={16} aria-hidden /><div><b>{n}</b><p className="suave pequeno">{t}</p></div></li>)}</ul>
        <h3 className="sobre">Não acessa</h3><ul className="limpo">{a.nao.map((n) => <li key={n}><Lock size={16} aria-hidden />{n}</li>)}</ul></details>)}
        <details name="acesso"><summary>Termo de sigilo</summary><ul className="limpo">{SIGILO.map((t) => <li key={t}><Check size={16} aria-hidden />{t}</li>)}</ul></details>
        <p className="suave pequeno nota-acesso"><ShieldCheck size={16} aria-hidden /><span>Os dados continuam sob a sua responsabilidade. Oriente quem entra e encerre o acesso de quem sai.</span></p></aside></div></>;
}
