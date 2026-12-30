"use client";
import { HeartHandshake, MessageCircle, MessageCircleWarning, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { diaCurto, hora } from "@/comum";
import { resumoDasPorcoes } from "@/nucleo/diario";
import { CATEGORIA, REACAO, type Reacao } from "@/nucleo/paciente";
import { comentarDiario, reagir } from "@/servidor/acoes-app";
import type { NoFeed } from "@/servidor/espaco";
import { Formulario } from "./Formulario";
import { BotaoJanela, avisar } from "./Janela";
const ICONE = { gostei: ThumbsUp, forca: HeartHandshake, atencao: MessageCircleWarning };
/** Mural do diário. Só a nutricionista reage e comenta; a estagiária acompanha. */
export function Mural({ lista, nutri, comNome }: { lista: NoFeed[]; nutri: boolean; comNome?: boolean }) {
  return <ul className="mural">{lista.map((r) => <Foto key={r.id} r={r} nutri={nutri} comNome={comNome} />)}</ul>;
}
/** Os últimos registros, na tela inicial. Cada um abre ali mesmo, já com o campo para comentar. */
export function Mosaico({ lista, nutri }: { lista: NoFeed[]; nutri: boolean }) {
  return <ul className="mosaico">{lista.map((r) => { const n = nomeDe(r), falas = r.comentarios.length;
    return <li key={r.id}><BotaoJanela larga classe="mosaico-foto" rotulo={`${nutri ? "Ver e comentar" : "Ver"}: ${n}, ${r.nome}`} sobre={r.nome} titulo={n} botao={<><Miolo r={r} />{falas > 0 && <span className="mosaico-falas"><MessageCircle size={12} aria-hidden />{falas}</span>}</>}><Detalhe r={r} nutri={nutri} comNome /></BotaoJanela></li>; })}</ul>;
}
const nomeDe = (r: NoFeed) => r.refeicao ?? CATEGORIA[r.categoria], quandoDe = (r: NoFeed) => `${diaCurto(new Date(r.quando))}, ${hora(new Date(r.quando))}`;
function Miolo({ r }: { r: NoFeed }) {
  return r.arquivo_id ? <img src={`/api/arquivos/${r.arquivo_id}`} alt={`Foto: ${nomeDe(r)}`} loading="lazy" /> : <span className="sem-foto">{resumoDasPorcoes(r.porcoes) || r.comentario || "Só marcou que fez."}</span>;
}
function Detalhe({ r, nutri, comNome, foco }: { r: NoFeed; nutri: boolean; comNome?: boolean; foco?: boolean }) {
  return <>
      {r.arquivo_id && <img className="foto-grande" src={`/api/arquivos/${r.arquivo_id}`} alt={`Foto: ${nomeDe(r)}`} />}
      {comNome && <p className="suave">{quandoDe(r)}. <Link href={`/pacientes/${r.paciente_id}/diario`}>Ver diário da pessoa</Link></p>}{r.editado_em && <p className="suave pequeno">Editado pelo paciente em {diaCurto(new Date(r.editado_em))}, {hora(new Date(r.editado_em))}</p>}
      {r.porcoes.length > 0 && <ul className="lista">{r.porcoes.map((p, n) => <li key={n}><b>{p.nome}</b>{p.nao ? ": não comeu" : p.quanto && `: ${p.quanto}`}{p.plano && !p.nao && <p className="suave">No plano: {p.plano}</p>}</li>)}</ul>}{r.comentario && <p className="quebra">{r.comentario}</p>}
      {r.comentarios.length > 0 && <ul className="lista">{r.comentarios.map((c) => <li key={c.id}><b>{c.equipe ? (nutri ? "Você" : "Nutricionista") : r.nome.split(" ")[0]}</b><p className="quebra">{c.texto}</p></li>)}</ul>}
      {nutri && <><Reagir r={r} texto /><Formulario acao={comentarDiario} botao="Comentar" className="campos"><input type="hidden" name="id" value={r.id} /><label className="campo">Comentário para o paciente<textarea data-foco={foco || undefined} name="texto" rows={2} maxLength={1000} required /></label></Formulario></>}</>;
}
function Foto({ r, nutri, comNome }: { r: NoFeed; nutri: boolean; comNome?: boolean }) {
  const nome = nomeDe(r), quando = quandoDe(r), falas = r.comentarios.length, equipe = r.comentarios.filter((c) => c.equipe).length;
  return <li className="cartela">
    <BotaoJanela larga botao={<Miolo r={r} />} rotulo={`Abrir registro: ${nome}, ${quando}`} classe="mural-foto" sobre={comNome ? r.nome : quando} titulo={nome}>
      <Detalhe r={r} nutri={nutri} comNome={comNome} />
    </BotaoJanela>
    <div className="mural-pe"><div>{comNome && <Link className="nome" href={`/pacientes/${r.paciente_id}/diario`}>{r.nome}</Link>}<p className={comNome ? "suave pequeno" : "nome"}>{nome}</p><p className="suave pequeno">{quando}{equipe > 0 && `, ${equipe === 1 ? `1 comentário ${nutri ? "seu" : "da nutricionista"}` : `${equipe} comentários ${nutri ? "seus" : "da nutricionista"}`}`}</p></div>{nutri ? <span className="mural-acoes"><Reagir r={r} /><BotaoJanela larga classe="icone" rotulo={falas ? `Comentar. ${falas} ${falas === 1 ? "comentário" : "comentários"} até agora` : "Comentar"} sobre={comNome ? r.nome : quando} titulo={nome} botao={<><MessageCircle size={16} aria-hidden />{falas > 0 && <b className="falas">{falas}</b>}</>}><Detalhe r={r} nutri={nutri} comNome={comNome} foco /></BotaoJanela></span> : r.reacao && <span className="selo-estado cheio">{REACAO[r.reacao]}</span>}</div></li>;
}
function Reagir({ r, texto }: { r: NoFeed; texto?: boolean }) {
  const [atual, mudar] = useOptimistic(r.reacao), [, ir] = useTransition();
  return <span className="reacoes" role="group" aria-label="Reagir">{(Object.keys(REACAO) as Reacao[]).map((k) => { const I = ICONE[k], nova = atual === k ? null : k;
    return <button type="button" key={k} className={texto ? `botao ${atual === k ? "" : "discreto"}` : `icone ${atual === k ? "cheio" : ""}`} aria-pressed={atual === k} aria-label={REACAO[k]} title={REACAO[k]} onClick={() => ir(async () => { mudar(nova); const e = await reagir(r.id, nova); if (e.erro) avisar(e.erro); })}><I size={16} aria-hidden />{texto && REACAO[k]}</button>; })}</span>;
}
