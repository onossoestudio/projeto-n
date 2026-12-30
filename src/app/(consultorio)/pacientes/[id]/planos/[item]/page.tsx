import { BookmarkPlus, FileText, Send, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { diaCurto, primeiroNome } from "@/comum";
import { EditorPlano } from "@/componentes/EditorPlano";
import { BotaoJanela } from "@/componentes/Janela";
import { Troca } from "@/componentes/Troca";
import { frase, trava } from "@/nucleo/alergia";
import { Fonte, LIMITE } from "@/componentes/Cuidados";
import { conferirAlergia, conferirRemedio } from "@/servidor/acoes-cuidado";
import { conflitosDe, vozDe } from "@/servidor/cuidados";
import { Formulario } from "@/componentes/Formulario";
import { TIPO_CONDUTA, emBranco, type Prescricao, type TipoConduta } from "@/nucleo/conduta";
import { referencia } from "@/nucleo/nutrientes";
import { Conteudo, type Meta, type Referencia, type Refeicao } from "@/nucleo/plano";
import { alternarConduta } from "@/servidor/acoes-ficha";
import { guardarModelo, moverPlano } from "@/servidor/acoes-plano";
import { despensaDe, refsDe } from "@/servidor/comidas";
import { dados, type Funcao } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
import { item } from "@/servidor/item";
export const metadata = { title: "Plano alimentar" };
export const maxDuration = 300;
type L = { nome: string; dias: number[]; conteudo: unknown; meta: Meta; estado: string; comentario: string | null; com_ia: boolean; liberado_em: Date | null };
const SEM_META: Meta = { kcal: null, ptn: null, cho: null, lip: null, peso: null };
const PASSO: Record<string, string> = { enviado: "Enviado para revisão", devolvido: "Devolvido", aprovado: "Aprovado", liberado: "Liberado", reaberto: "Alterado, voltou a rascunho" };
export default async function P({ params }: { params: Promise<{ id: string; item: string }> }) {
  const { id, item: i } = await params, { p, pode, nutri, funcao, clinica } = await ficha(id);
  if (!pode("planos")) notFound();
  const { versao, estado, comentario, com_ia, liberado_em, conteudo: bruto, ...l } = await item<L>("plano", id, i, "nome, dias, conteudo, meta, estado, comentario, com_ia, liberado_em"), conteudo = Conteudo.parse(bruto);
  const { al, voz } = await dados(async (tx) => ({ al: await conflitosDe(tx, i), voz: await vozDe(tx) })), presos = al.abertos.filter(trava);
  const d = await dados(async (tx) => {
    const grupos = (await tx.query<{ id: string; nome: string; itens: Referencia[] }>("select id, nome, itens from app.grupo_equivalente where arquivado_em is null order by nome")).rows;
    const refeicoes = (await tx.query<{ id: string; nome: string; conteudo: { refeicao: Refeicao } }>("select id, nome, conteudo from app.modelo where tipo = 'refeicao' and arquivado_em is null order by nome")).rows.map((m) => ({ id: m.id, nome: m.nome, refeicao: m.conteudo.refeicao }));
    const usados = refeicoes.flatMap((m) => m.refeicao.opcoes.flatMap((o) => o.itens.flatMap((x) => [x, ...x.subs])));
    return {
      grupos, refeicoes, despensa: await despensaDe(tx, [...refsDe(conteudo), ...grupos.flatMap((g) => g.itens), ...usados]),
      conduta: (await tx.query<{ conduta: string }>("select conduta from app.registro_clinico where paciente_id = $1 and conduta <> '' order by data desc, criado_em desc limit 1", [id])).rows[0]?.conduta ?? null,
      condutas: (await tx.query<{ id: string; tipo: TipoConduta; titulo: string; conteudo: Prescricao; incluir: boolean }>("select id, tipo, titulo, conteudo, incluir from app.conduta where paciente_id = $1 and arquivado_em is null order by tipo, criado_em", [id])).rows,
      conferencias: (await tx.query<{ id: string; descricao: string; motivo: string; criado_em: Date; quem: string | null }>("select c.id, c.descricao, c.motivo, c.criado_em, (select n.nome from app.nomes_do_historico() n where n.usuario_id = c.criado_por limit 1) quem from app.conferencia_alergia c where c.plano_id = $1 order by c.criado_em desc limit 30", [i])).rows,
      passos: (await tx.query<{ id: string; passo: string; comentario: string | null; criado_em: Date; quem: string | null }>("select r.id, r.passo, r.comentario, r.criado_em, (select n.nome from app.nomes_do_historico() n where n.usuario_id = r.criado_por limit 1) quem from app.revisao_plano r where r.plano_id = $1 order by r.criado_em desc limit 30", [i])).rows,
      equipe: (await tx.query<{ funcao: Funcao }>("select distinct funcao from app.equipe()")).rows.map((x) => x.funcao),
      gestante: (await tx.query("select 1 from app.gestacao where paciente_id = $1 and encerrada_em is null", [id])).rows.length > 0,
    };
  });
  const passo = (nome: string, botao: string, confirmar?: string, tipo: "principal" | "discreto" = "principal") => <Formulario acao={moverPlano} botao={botao} confirmar={confirmar} tipo={tipo}><input type="hidden" name="id" value={i} /><input type="hidden" name="passo" value={nome} /></Formulario>;
  const editavel = nutri || (clinica && estado === "rascunho"), emBr = d.condutas.filter((c) => emBranco(c.tipo, c.titulo, c.conteudo)), cheias = d.condutas.filter((c) => !emBr.includes(c)), entram = cheias.filter((c) => c.incluir), ficam = cheias.filter((c) => !c.incluir);
  const devolver = nutri && estado === "em_revisao" && d.equipe.includes("estagiaria") && <BotaoJanela botao="Devolver" classe="botao discreto" sobre="Revisão" titulo="Devolver para correção"><Formulario acao={moverPlano} botao="Devolver" className="campos"><input type="hidden" name="id" value={i} /><input type="hidden" name="passo" value="devolvido" /><label className="campo">O que corrigir<textarea name="comentario" required maxLength={4000} autoFocus data-foco /></label></Formulario></BotaoJanela>;
  const liberar = nutri && estado === "aprovado" && <BotaoJanela botao="Liberar plano" sobre="Plano alimentar" titulo="Liberar para o paciente?" icone={<Send size={20} />}><p>Uma cópia fica guardada em Entregue ao paciente, do jeito que está agora. Mudar o plano depois não altera essa cópia.</p>{entram.length > 0 && <p>Sai junto: {entram.map((c) => c.titulo).join(", ")}.</p>}<Formulario acao={moverPlano} botao="Liberar agora"><input type="hidden" name="id" value={i} /><input type="hidden" name="passo" value="liberado" /></Formulario></BotaoJanela>;
  return (
    <>
      <EditorPlano alergias={al.cuidado?.alergias ?? []} conferidos={al.conferidos} key={i} id={i} paciente={id} versao={versao} editavel={editavel} inicial={{ ...l, com_ia, meta: { ...SEM_META, ...(l.meta as Partial<Meta>) }, conteudo }} despensa={d.despensa} grupos={d.grupos} refeicoesModelo={d.refeicoes} conduta={d.conduta} referencia={referencia(p.sexo, p.idade, d.gestante ? "gestante" : null)} voltar={`/pacientes/${id}/planos`}
        situacao={<span className={estado === "liberado" ? "selo-estado" : "selo-estado cheio"}>{{ rascunho: "Rascunho", em_revisao: "Em revisão", aprovado: "Aprovado", liberado: "Liberado" }[estado]}{estado === "liberado" && ` em ${diaCurto(liberado_em!)}`}{com_ia && ", com apoio de IA"}</span>}
        acoes={<>{funcao === "estagiaria" && estado === "rascunho" && passo("enviado", "Enviar para revisão")}{devolver}{nutri && (estado === "rascunho" || estado === "em_revisao") && passo("aprovado", "Aprovar plano")}{liberar}</>}
        menu={nutri && <><a href={`/api/folha/plano/${i}`} target="_blank" rel="noreferrer"><FileText size={16} aria-hidden />Abrir PDF</a><a href={`/api/folha/plano/${i}?formato=word`}><FileText size={16} aria-hidden />Baixar Word</a><a href={`/api/folha/compras/${id}`} target="_blank" rel="noreferrer"><ShoppingCart size={16} aria-hidden />Lista de compras dos liberados</a>
          <BotaoJanela classe="" botao={<><BookmarkPlus size={16} aria-hidden />Salvar como modelo</>} sobre="Biblioteca" titulo="Salvar como modelo"><Formulario acao={guardarModelo} botao="Guardar modelo" className="campos"><input type="hidden" name="plano" value={i} />
        <div className="par"><label className="campo">Nome<input name="nome" required maxLength={120} defaultValue={l.nome} /></label><label className="campo">Perfil de paciente<input name="perfil" maxLength={80} /></label></div>
        <label className="campo">Instruções para a estagiária<textarea name="instrucoes" maxLength={4000} /><small>Quando usar, o que ajustar e o que nunca mudar.</small></label></Formulario></BotaoJanela></>}
        avisos={<>{estado === "rascunho" && comentario && <p className="aviso"><b>Pedido de correção:</b> {comentario}</p>}{estado !== "rascunho" && editavel && <p className="suave pequeno">Mudar qualquer refeição devolve o plano para rascunho e pede nova aprovação. O que já foi entregue não muda.</p>}
      {al.cuidado && (al.cuidado.alergias.length > 0 || al.cuidado.sem_alergia) ? null : <p className="aviso">As alergias desta pessoa ainda não foram informadas, então o plano não consegue avisar. <Link href={`/pacientes/${id}#cuidados`}>Abrir alergias e cuidados</Link></p>}
      {presos.length > 0 && <div className="aviso erro" role="alert"><b>Conflito com alergia registrada</b><ul>{presos.map((c) => <li key={c.chave}>{c.alimento}, em {c.onde}. {frase(c)}.</li>)}</ul>
        {nutri ? <details><summary>Já conferi e quero manter</summary><Formulario acao={conferirAlergia} botao="Confirmar e registrar" className="campos"><input type="hidden" name="plano" value={i} /><input type="hidden" name="vistos" value={presos.map((c) => c.chave).join("\n")} /><label className="campo">Motivo<textarea name="motivo" required minLength={5} maxLength={1000} /><small>Fica no histórico com seu nome e a data. Exemplo: o rótulo desta marca não tem leite.</small></label></Formulario></details> : clinica && <p>Troque o alimento ou explique à nutricionista. O plano não é aprovado assim.</p>}</div>}
      {al.remedios.length > 0 && <div className="aviso"><b>Remédio e alimento: vale conferir</b><ul>{al.remedios.map((c) => <li key={c.chave}><b>{c.remedio}</b> e {c.alimento}, em {c.onde}. {c.texto} <Fonte id={c.fonte} /></li>)}</ul><p className="suave pequeno">{LIMITE}</p>
        {nutri && <Formulario acao={conferirRemedio} botao="Já conferi" tipo="discreto"><input type="hidden" name="plano" value={i} /><input type="hidden" name="vistos" value={al.remedios.map((c) => c.chave).join("\n")} /></Formulario>}</div>}
      {al.citamPeso.length > 0 && <p className="aviso">O combinado é não falar de peso, e estes textos citam peso ou calorias: {al.citamPeso.join(", ")}.</p>}
        </>} />
      <div className="pilha abaixo">
      {nutri && (estado === "aprovado" || estado === "liberado") && <section className="cartela"><h2>Responder um pedido de troca</h2><p className="suave">Monta a resposta sem mudar o plano. As quantidades vêm da tabela de alimentos.</p><details><summary>Montar resposta</summary><Troca key={versao} conteudo={conteudo} despensa={d.despensa} alergias={al.cuidado?.alergias ?? []} voz={voz} nome={primeiroNome(p)} telefone={p.aceita_whatsapp ? p.telefone : null} semPeso={!!al.cuidado?.sem_peso} /></details></section>}
      {d.condutas.length > 0 && <section className="cartela"><h2>Sai junto no PDF</h2>
        {([["Vai entrar", entram], ["Fica de fora", ficam]] as const).map(([n, c]) => c.length > 0 && <div key={n}><h3>{n}</h3><ul className="lista">{c.map((x) => <li key={x.id} className="linha"><div>{x.titulo}<p className="suave">{TIPO_CONDUTA[x.tipo]}</p></div>{nutri && <Formulario acao={alternarConduta} botao={x.incluir ? "Deixar de fora" : "Incluir"} tipo="discreto"><input type="hidden" name="id" value={x.id} /><input type="hidden" name="incluir" value={x.incluir ? "nao" : "sim"} /></Formulario>}</li>)}</ul></div>)}
        {emBr.length > 0 && <div><h3>Em branco, não sai</h3><ul className="lista">{emBr.map((x) => <li key={x.id}><Link href={`/pacientes/${id}/conduta/${x.id}`}>{x.titulo || TIPO_CONDUTA[x.tipo]}</Link></li>)}</ul></div>}</section>}
      {d.conferencias.length > 0 && <section className="cartela"><h2>Conferências</h2><ul className="lista">{d.conferencias.map((c) => <li key={c.id}><p className="quebra">{c.descricao}</p><p>Motivo: {c.motivo}</p><p className="suave">{diaCurto(c.criado_em)}{c.quem && `, por ${c.quem}`}</p></li>)}</ul></section>}
      {d.passos.length > 0 && <section className="cartela"><h2>Histórico</h2><ul className="lista">{d.passos.map((x) => <li key={x.id}>{PASSO[x.passo]}<p className="suave">{diaCurto(x.criado_em)}{x.quem && `, por ${x.quem}`}{x.comentario && `. ${x.comentario}`}</p></li>)}</ul></section>}
      </div>
    </>
  );
}
