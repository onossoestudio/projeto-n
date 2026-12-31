"use client";
import { useGuardado } from "./campos-guardados";
import { num } from "@/comum";
import { TIPOS_PERGUNTA, type Pergunta } from "@/nucleo/formulario";
import { FREQUENCIA } from "@/nucleo/paciente";
import { salvarMonitoramento } from "@/servidor/acoes-app";
import type { Monitor } from "@/servidor/espaco";
import { Area, novoId } from "./Campos";
import { Formulario } from "./Formulario";
type Modelo = { id: string; nome: string; perguntas: Pergunta[] };
const PRAZOS: [number, string][] = [[12, "12 horas"], [24, "1 dia"], [48, "2 dias"], [72, "3 dias"], [168, "7 dias"], [336, "14 dias"]];
const COMECO = (): Pergunta[] => [{ id: novoId(), tipo: "escala", texto: "De 0 a 10, quanto você conseguiu seguir o plano?" }, { id: novoId(), tipo: "longo", texto: "O que foi mais difícil?" }];
export function EditorMonitoramento({ paciente, pacientes, m, modelos, hoje }: { paciente?: string; pacientes?: { id: string; nome: string }[]; m?: Monitor; modelos: Modelo[]; hoje: string }) {
  const [ps, setPs] = useGuardado<Pergunta[]>("perguntas", () => m?.perguntas ?? COMECO()), [titulo, setTitulo] = useGuardado("titulo", m?.titulo ?? "Como foi a semana");
  const muda = (i: number, x: Partial<Pergunta>) => setPs(ps.map((p, j) => (j === i ? { ...p, ...x } : p)));
  return <Formulario acao={salvarMonitoramento} botao={m ? "Salvar" : "Criar monitoramento"} className="campos">
    {m && <input type="hidden" name="id" value={m.id} />}<input type="hidden" name="perguntas" value={JSON.stringify(ps)} />
    {pacientes && !m ? <label className="campo">Paciente<select name="paciente" required defaultValue=""><option value="" disabled>Escolha</option>{pacientes.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label> : <input type="hidden" name="paciente" value={m?.paciente_id ?? paciente} />}
    <label className="campo">Nome<input name="titulo" maxLength={120} required value={titulo} onChange={(e) => setTitulo(e.target.value)} /></label>
    <div className="par"><label className="campo">Repetição<select name="frequencia" defaultValue={m?.frequencia ?? "semanal"}>{Object.entries(FREQUENCIA).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label><label className="campo">Tempo para responder<select name="prazo" defaultValue={m?.prazo_horas ?? 48}>{PRAZOS.map(([h, n]) => <option key={h} value={h}>{n}</option>)}</select></label></div>
    <div className="par tres"><label className="campo">Primeiro envio<input type="date" name="inicio" required defaultValue={m?.inicio ?? hoje} /></label><label className="campo">Hora<input type="time" name="hora" required defaultValue={m?.hora ?? "09:00"} /></label><label className="campo">Até (opcional)<input type="date" name="termino" defaultValue={m?.termino ?? ""} /></label></div>
    {!m && modelos.length > 0 && <label className="campo">Começar de um questionário seu<select defaultValue="" onChange={(e) => { const x = modelos.find((k) => k.id === e.target.value); if (x) { setPs(x.perguntas); setTitulo(x.nome); } }}><option value="">Perguntas abaixo</option>{modelos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>}
    <div><h3 className="secao">Perguntas ({num(ps.length, 0)})</h3>{ps.map((p, i) => <div key={p.id} className="pergunta"><div className="par"><label className="campo">Pergunta {i + 1}<input value={p.texto} maxLength={600} onChange={(e) => muda(i, { texto: e.target.value })} /></label>
      <label className="campo">Resposta<select value={p.tipo} onChange={(e) => { const tipo = e.target.value as Pergunta["tipo"]; muda(i, { tipo, ...(["unica", "multipla"].includes(tipo) && !p.opcoes && { opcoes: ["Opção 1", "Opção 2"] }) }); }}>{Object.entries(TIPOS_PERGUNTA).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></div>
      {(p.tipo === "unica" || p.tipo === "multipla") && <Area rotulo="Opções, uma por linha" linhas={3} valor={(p.opcoes ?? []).join("\n")} mudar={(x) => muda(i, { opcoes: x.split("\n").slice(0, 30).map((o) => o.slice(0, 160)) })} />}
      <div className="linha">{p.tipo !== "titulo" ? <label className="marcar"><input type="checkbox" checked={!!p.obrigatoria} onChange={(e) => muda(i, { obrigatoria: e.target.checked })} /><span>Obrigatória</span></label> : <span />}<button type="button" className="texto" onClick={() => setPs(ps.filter((_, j) => j !== i))}>Remover</button></div></div>)}
      <button type="button" className="botao discreto" disabled={ps.length >= 60} onClick={() => setPs([...ps, { id: novoId(), tipo: "longo", texto: "" }])}>Adicionar pergunta</button></div>
  </Formulario>;
}
