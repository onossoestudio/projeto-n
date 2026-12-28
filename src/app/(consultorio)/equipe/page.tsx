import { dataBR, diaCurto } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { cancelarConvite, convidar, encerrarAcesso } from "@/servidor/acoes";
import { restringir } from "@/servidor/acoes-gestao";
import { NOME_FUNCAO, dados, type Funcao } from "@/servidor/contexto";
export const metadata = { title: "Equipe" };
type Membro = { membro_id: string; nome: string; email: string | null; funcao: Funcao; termino: string | null; restricoes: string[] };
const AREAS: Record<string, [string, string][]> = {
  secretaria: [["recebimentos", "Ver e marcar pagamentos"]],
  estagiaria: [["anamnese", "Anamnese"], ["prontuario", "Prontuário"], ["avaliacoes", "Avaliações"], ["exames", "Exames"], ["planos", "Planos"], ["contato", "Contato com o paciente"]],
};
type Convite = { id: string; email: string; funcao: Funcao; expira_em: Date };
export default async function Equipe() {
  const { equipe, convites, funcao } = await dados(async (tx, quem) => ({
    funcao: quem.funcao,
    equipe: (await tx.query<Membro>("select e.membro_id, e.nome, e.email, e.funcao, e.termino::text, coalesce(m.restricoes, '{}') restricoes from app.equipe() e left join app.membro m on m.id = e.membro_id")).rows,
    convites: (await tx.query<Convite>("select id, email, funcao, expira_em from app.convite where usado_em is null and cancelado_em is null and expira_em > now() order by criado_em desc")).rows,
  }));
  const dona = funcao === "nutricionista";
  return (
    <>
      <Cabeca sobre="Conta" titulo="Equipe" nota="Cada pessoa entra com a própria conta e vê só o que a função permite.">{dona && <BotaoJanela botao="Convidar pessoa" sobre="Equipe" titulo="Convidar pessoa"><Formulario acao={convidar} botao="Criar convite" limpar className="campos">
            <label className="campo">E-mail<input name="email" type="email" required maxLength={254} /></label>
            <div className="par">
              <label className="campo">Função<select name="funcao"><option value="secretaria">Secretária</option><option value="estagiaria">Estagiária</option></select></label>
              <label className="campo">Fim do estágio<input name="termino" type="date" /><small>Obrigatório para estagiária.</small></label>
            </div>
          </Formulario></BotaoJanela>}</Cabeca>
      <section className="bloco">
        <ul className="lista">{equipe.map((m) => (
          <li key={m.membro_id} className="linha"><div><span className="nome">{m.nome}</span><p className="suave">{NOME_FUNCAO[m.funcao]}{m.termino && `, até ${dataBR(m.termino)}`}{m.email && <><br />{m.email}</>}</p>
            {dona && AREAS[m.funcao] && <BotaoJanela botao="Permissões" classe="botao discreto" titulo="Permissões"><Formulario acao={restringir} botao="Salvar permissões" className="campos"><input type="hidden" name="membro" value={m.membro_id} />
              <fieldset className="limpo opcoes"><legend>O que esta pessoa acessa</legend>{AREAS[m.funcao]!.map(([v, n]) => <label key={v} className="opcao"><input type="hidden" name="mostradas" value={v} /><input type="checkbox" name="pode" value={v} defaultChecked={!m.restricoes.includes(v)} />{n}</label>)}</fieldset></Formulario></BotaoJanela>}</div>
            {dona && m.funcao !== "nutricionista" && <Formulario acao={encerrarAcesso} botao="Encerrar acesso" tipo="discreto" confirmar="Encerrar agora"><input type="hidden" name="id" value={m.membro_id} /></Formulario>}</li>
        ))}</ul>
      </section>
      {dona && convites.length > 0 && (
        <section className="bloco"><h2>Convites em aberto</h2><ul className="lista">{convites.map((c) => (
          <li key={c.id} className="linha"><div><span className="nome">{c.email}</span><p className="suave">{NOME_FUNCAO[c.funcao]}, vence em {diaCurto(c.expira_em)}</p></div>
            <Formulario acao={cancelarConvite} botao="Cancelar convite" tipo="discreto"><input type="hidden" name="id" value={c.id} /></Formulario></li>
        ))}</ul></section>
      )}
    </>
  );
}
