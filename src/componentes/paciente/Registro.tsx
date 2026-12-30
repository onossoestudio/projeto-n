import { Heart, MessageCircle } from "lucide-react";
import { diaCurto, hora } from "@/comum";
import { resumoDasPorcoes } from "@/nucleo/diario";
import { CATEGORIA, REACAO, type Reacao } from "@/nucleo/paciente";
import { apagarRegistro, comentarNoDiario } from "@/servidor/acoes-paciente";
import { Formulario } from "../Formulario";
import { BotaoEditar, type Editavel } from "./Registrar";
export type LinhaDiario = Editavel & { reacao: Reacao | null; comentarios: { id: string; equipe: boolean; texto: string; em: string }[]; editado: Date | null; editavel: boolean };
/** Um registro no diário: hora e data, o que foi, o coração da nutricionista e a conversa. */
export function Registro({ r, profissional }: { r: LinhaDiario; profissional: string }) {
  const nome = r.refeicao ?? CATEGORIA[r.categoria], comeu = resumoDasPorcoes(r.porcoes), nao = r.porcoes.filter((p) => p.nao).map((p) => p.nome).join("; ");
  return <li className="cartela registro">
    <div className="registro-topo"><div><p><b>{hora(r.quando)}</b> <span className="suave">{diaCurto(r.quando)}</span></p><h3>{nome}</h3></div>{r.arquivo && <a href={`/api/app/arquivo/${r.arquivo}`} target="_blank" rel="noreferrer"><img src={`/api/app/arquivo/${r.arquivo}`} alt={`Foto: ${nome}`} loading="lazy" /></a>}</div>
    {comeu && <p className="quebra">{comeu}</p>}{nao && <p className="suave quebra">Não comi: {nao}</p>}{r.comentario && <p className="quebra">{r.comentario}</p>}
    <details className="mais-registro"><summary><span className={r.reacao ? "sinal cheio" : "sinal"}><Heart size={20} aria-hidden />{r.reacao ? REACAO[r.reacao] : <span className="so-leitor">Sem reação ainda</span>}</span>
      <span className="sinal"><MessageCircle size={20} aria-hidden />{r.comentarios.length || <span className="so-leitor">Comentar</span>}</span>{r.editado && <span className="suave pequeno">Editado</span>}</summary>
      {r.comentarios.length > 0 && <ul className="conversa-diario">{r.comentarios.map((c) => <li key={c.id} className={c.equipe ? "equipe" : undefined}><b>{c.equipe ? profissional : "Você"}</b><p className="quebra">{c.texto}</p></li>)}</ul>}
      <Formulario acao={comentarNoDiario} botao="Enviar" limpar className="campos"><input type="hidden" name="id" value={r.id} /><label className="campo">Comentário<textarea name="texto" rows={2} maxLength={1000} required /></label></Formulario>
      {(r.editavel || r.recente) && <div className="acoes">{r.editavel && <BotaoEditar registro={{ id: r.id, categoria: r.categoria, refeicao: r.refeicao, comentario: r.comentario, arquivo: r.arquivo, quando: r.quando, recente: r.recente, porcoes: r.porcoes }} />}
        {r.recente && <Formulario acao={apagarRegistro} botao="Apagar" tipo="discreto" confirmar="Apagar de vez"><input type="hidden" name="id" value={r.id} /></Formulario>}</div>}</details>
  </li>;
}
