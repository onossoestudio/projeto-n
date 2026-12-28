import { diaCurto, hora } from "@/comum";
import { CATEGORIA, REACAO, type Categoria, type Reacao } from "@/nucleo/paciente";
import { apagarRegistro, comentarNoDiario } from "@/servidor/acoes-paciente";
import { Formulario } from "../Formulario";
export type LinhaDiario = { id: string; categoria: Categoria; refeicao: string | null; comentario: string | null; arquivo: string | null; quando: Date; reacao: Reacao | null; comentarios: { id: string; equipe: boolean; texto: string; em: string }[]; recente: boolean };
export function Registro({ r, profissional }: { r: LinhaDiario; profissional: string }) {
  return <li className="cartela registro">
    <div className="linha"><div><h2>{r.refeicao ?? CATEGORIA[r.categoria]}</h2><p className="suave pequeno">{diaCurto(r.quando)}, {hora(r.quando)}</p></div>{r.reacao && <span className="selo-estado cheio">{REACAO[r.reacao]}</span>}</div>
    {r.arquivo && <img src={`/api/app/arquivo/${r.arquivo}`} alt={`Foto: ${r.refeicao ?? CATEGORIA[r.categoria]}`} loading="lazy" />}
    {r.comentario && <p className="quebra">{r.comentario}</p>}
    {r.comentarios.length > 0 && <ul className="conversa-diario">{r.comentarios.map((c) => <li key={c.id} className={c.equipe ? "equipe" : undefined}><b>{c.equipe ? profissional : "Você"}</b><p className="quebra">{c.texto}</p></li>)}</ul>}
    <details className="mais-registro"><summary>{r.comentarios.length ? "Responder" : "Comentar"}</summary><Formulario acao={comentarNoDiario} botao="Enviar" limpar className="campos"><input type="hidden" name="id" value={r.id} /><label className="campo">Comentário<textarea name="texto" rows={2} maxLength={1000} required /></label></Formulario>
      {r.recente && <Formulario acao={apagarRegistro} botao="Apagar registro" tipo="discreto" confirmar="Apagar de vez"><input type="hidden" name="id" value={r.id} /></Formulario>}</details>
  </li>;
}
