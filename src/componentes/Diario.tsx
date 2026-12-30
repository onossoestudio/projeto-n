"use client";
import { HeartHandshake, MessageCircleWarning, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { diaCurto, hora } from "@/comum";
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
function Foto({ r, nutri, comNome }: { r: NoFeed; nutri: boolean; comNome?: boolean }) {
  const nome = r.refeicao ?? CATEGORIA[r.categoria], quando = `${diaCurto(new Date(r.quando))}, ${hora(new Date(r.quando))}`, equipe = r.comentarios.filter((c) => c.equipe).length;
  const miolo = r.arquivo_id ? <img src={`/api/arquivos/${r.arquivo_id}`} alt={`Foto: ${nome}`} loading="lazy" /> : <span className="sem-foto">{r.comentario}</span>;
  return <li className="cartela">
    <BotaoJanela larga botao={miolo} rotulo={`Abrir registro: ${nome}, ${quando}`} classe="mural-foto" sobre={comNome ? r.nome : quando} titulo={nome}>
      {r.arquivo_id && <img className="foto-grande" src={`/api/arquivos/${r.arquivo_id}`} alt={`Foto: ${nome}`} />}
      {comNome && <p className="suave">{quando}. <Link href={`/pacientes/${r.paciente_id}/diario`}>Ver diário da pessoa</Link></p>}{r.comentario && <p className="quebra">{r.comentario}</p>}
      {r.comentarios.length > 0 && <ul className="lista">{r.comentarios.map((c) => <li key={c.id}><b>{c.equipe ? (nutri ? "Você" : "Nutricionista") : r.nome.split(" ")[0]}</b><p className="quebra">{c.texto}</p></li>)}</ul>}
      {nutri && <><Reagir r={r} texto /><Formulario acao={comentarDiario} botao="Comentar" className="campos"><input type="hidden" name="id" value={r.id} /><label className="campo">Comentário para o paciente<textarea name="texto" rows={2} maxLength={1000} required /></label></Formulario></>}
    </BotaoJanela>
    <div className="mural-pe"><div>{comNome && <Link className="nome" href={`/pacientes/${r.paciente_id}/diario`}>{r.nome}</Link>}<p className={comNome ? "suave pequeno" : "nome"}>{nome}</p><p className="suave pequeno">{quando}{equipe > 0 && `, ${equipe === 1 ? `1 comentário ${nutri ? "seu" : "da nutricionista"}` : `${equipe} comentários ${nutri ? "seus" : "da nutricionista"}`}`}</p></div>{nutri ? <Reagir r={r} /> : r.reacao && <span className="selo-estado cheio">{REACAO[r.reacao]}</span>}</div></li>;
}
function Reagir({ r, texto }: { r: NoFeed; texto?: boolean }) {
  const [atual, mudar] = useOptimistic(r.reacao), [, ir] = useTransition();
  return <span className="reacoes" role="group" aria-label="Reagir">{(Object.keys(REACAO) as Reacao[]).map((k) => { const I = ICONE[k], nova = atual === k ? null : k;
    return <button type="button" key={k} className={texto ? `botao ${atual === k ? "" : "discreto"}` : `icone ${atual === k ? "cheio" : ""}`} aria-pressed={atual === k} aria-label={REACAO[k]} title={REACAO[k]} onClick={() => ir(async () => { mudar(nova); const e = await reagir(r.id, nova); if (e.erro) avisar(e.erro); })}><I size={16} aria-hidden />{texto && REACAO[k]}</button>; })}</span>;
}
