"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Angry, Frown, Laugh, Meh, Smile } from "lucide-react";
import { faltando, opcoesDe, vazia, type Pergunta, type Respostas } from "@/nucleo/formulario";
import { Numero } from "./Campos";
import { ResultadoFormulario } from "./ResultadoFormulario";
import { Salvamento, useSalvar } from "./useSalvar";

type V = { tipo: "anamnese" | "questionario"; titulo: string; data: string; perguntas: Pergunta[]; respostas: Respostas };
const ROSTOS = [Angry, Frown, Meh, Smile, Laugh];
export function CampoPergunta({ p, valor, mudar, travado }: { p: Pergunta; valor: Respostas[string] | undefined; mudar: (v: Respostas[string]) => void; travado?: boolean }) {
  const nome = `p-${p.id}`;
  // As faixas de pontos orientam a nutricionista, não quem responde.
  if (p.tipo === "titulo" && /^faixas:/i.test(p.texto)) return null;
  if (p.tipo === "titulo") return p.texto.length > 90 ? <p className="suave">{p.texto}</p> : <h3 className="secao">{p.texto}</h3>;
  if (p.tipo === "longo" || p.tipo === "texto") return <label className="campo">{p.texto}{p.tipo === "longo"
    ? <textarea rows={3} maxLength={10000} value={String(valor ?? "")} readOnly={travado} onChange={(e) => mudar(e.target.value)} />
    : <input maxLength={400} value={String(valor ?? "")} readOnly={travado} onChange={(e) => mudar(e.target.value)} />}</label>;
  if (p.tipo === "numero") return <Numero rotulo={p.unidade ? `${p.texto} (${p.unidade})` : p.texto} valor={typeof valor === "number" ? valor : null} mudar={mudar} travado={travado} />;
  const opcoes = opcoesDe(p), humor = p.tipo === "humor";
  const varias = p.tipo === "multipla", lista = Array.isArray(valor) ? valor : [];
  return (
    <fieldset className={humor ? "opcoes rostos" : "opcoes"} disabled={travado}><legend>{p.texto}</legend>
      {opcoes.map((o, i) => { const Rosto = ROSTOS[i]!; return <label key={o} className="opcao"><input type={varias ? "checkbox" : "radio"} name={nome} checked={varias ? lista.includes(o) : String(valor ?? "") === o}
        onChange={(e) => mudar(varias ? (e.target.checked ? [...lista, o] : lista.filter((x) => x !== o)) : o)} />{humor && <Rosto size={32} strokeWidth={1.5} aria-hidden />}{o}</label>; })}
      {!varias && valor !== undefined && valor !== null && valor !== "" && !travado && <button type="button" className="texto" onClick={() => mudar(null)}>Limpar</button>}
    </fieldset>
  );
}
export function EditorRespostas({ id, inicial, versao, editavel, voltar }: { id: string; inicial: V; versao: string; editavel: boolean; voltar: string }) {
  const rotas = useRouter(), [saindo, setSaindo] = useState(false);
  const s = useSalvar("formulario", id, inicial, versao, editavel);
  const v = s.valor, falta = faltando(v.perguntas, v.respostas);
  // Cada título abre um tópico. O texto longo é explicação, não título.
  const topicos: { id: string; nome: string; perguntas: Pergunta[] }[] = [];
  for (const p of v.perguntas) { if (p.tipo === "titulo" && p.texto.length <= 90 && !/^faixas:/i.test(p.texto)) topicos.push({ id: p.id, nome: p.texto, perguntas: [] }); else if (p.tipo !== "titulo") { if (!topicos.length) topicos.push({ id: p.id, nome: "Início", perguntas: [] }); topicos.at(-1)!.perguntas.push(p); } }
  const comPergunta = topicos.filter((t) => t.perguntas.length), completo = (t: (typeof topicos)[number]) => t.perguntas.every((p) => !vazia(v.respostas[p.id]));
  return (
    <div className="editor">
      <ResultadoFormulario perguntas={v.perguntas} respostas={v.respostas} />
      {editavel && <Salvamento s={s} />}
      <div className="com-painel"><div className="cartela"><div className="campos largo">
        <div className="par"><label className="campo">Título<input value={v.titulo} maxLength={120} readOnly={!editavel} onChange={(e) => s.mudar({ ...v, titulo: e.target.value })} /></label>
          <label className="campo">Data<input type="date" value={v.data} readOnly={!editavel} onChange={(e) => e.target.value && s.mudar({ ...v, data: e.target.value })} /></label></div>
        {v.perguntas.map((p) => <div key={p.id} id={`t-${p.id}`} className="ancora"><CampoPergunta p={p} valor={v.respostas[p.id]} travado={!editavel} mudar={(r) => s.mudar((a) => ({ ...a, respostas: { ...a.respostas, [p.id]: r } }))} /></div>)}
      </div></div>
      <aside className="painel" aria-label="Tópicos"><div className="linha titulo"><h2>Tópicos</h2><span className="suave numero">{comPergunta.filter(completo).length}/{comPergunta.length}</span></div>
        <nav className="menu topicos">{comPergunta.map((t) => <button type="button" key={t.id} onClick={() => document.getElementById(`t-${t.id}`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" })}><span>{t.nome}</span><small>{t.perguntas.filter((p) => !vazia(v.respostas[p.id])).length}/{t.perguntas.length}</small></button>)}</nav>
        {editavel && <button type="button" className="botao cheia" disabled={saindo} onClick={async () => { setSaindo(true); await s.enviar(); rotas.push(voltar); }}>Finalizar</button>}
      {editavel && falta.length > 0 && <details className="falta"><summary>{falta.length === 1 ? "Falta 1 pergunta" : `Faltam ${falta.length} perguntas`}</summary><ul>{falta.map((p) => <li key={p.id}>{p.texto}</li>)}</ul></details>}</aside></div>
    </div>
  );
}
