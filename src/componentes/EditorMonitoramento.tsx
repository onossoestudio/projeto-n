"use client";
import { X } from "lucide-react";
import { useState } from "react";
import { useGuardado } from "./campos-guardados";
import { dataBR, num } from "@/comum";
import { CLASSES, notasAoMudar } from "@/nucleo/checkin";
import { TIPOS_PERGUNTA, type Pergunta } from "@/nucleo/formulario";
import { FREQUENCIA } from "@/nucleo/paciente";
import { salvarMonitoramento } from "@/servidor/acoes-app";
import type { Monitor } from "@/servidor/espaco";
import { Area, novoId } from "./Campos";
import { Formulario } from "./Formulario";
type Modelo = { id: string; nome: string; perguntas: Pergunta[] };
const PRAZOS: [number, string][] = [[12, "12 horas"], [24, "1 dia"], [48, "2 dias"], [72, "3 dias"], [168, "7 dias"], [336, "14 dias"]];
const COMECO = (): Pergunta[] => [{ id: novoId(), tipo: "escala", texto: "De 0 a 10, quanto você conseguiu seguir o plano?", melhor: "alto" }, { id: novoId(), tipo: "humor", texto: "Como você se sentiu nesta semana?", melhor: "alto" }, { id: novoId(), tipo: "longo", texto: "O que foi mais difícil?" }];
const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
/** Como a resposta entra na nota. O paciente não vê nada disto. */
function NaNota({ p, mudar }: { p: Pergunta; mudar: (x: Partial<Pergunta>) => void }) {
  if (p.tipo === "numero") return <label className="campo">Medida (opcional)<input maxLength={12} placeholder="kg, km, passos" value={p.unidade ?? ""} onChange={(e) => mudar({ unidade: e.target.value })} /></label>;
  const conta = p.tipo === "unica" ? !!p.notas?.some((n) => n !== null) : !!p.melhor;
  if (!["unica", "escala", "humor", "sim_nao"].includes(p.tipo)) return null;
  const peso = conta && <label className="campo">Peso<select value={p.peso ?? 1} onChange={(e) => mudar({ peso: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>;
  if (p.tipo !== "unica") return <div className="par"><label className="campo">Na nota<select value={p.melhor ?? ""} onChange={(e) => mudar({ melhor: (e.target.value || undefined) as Pergunta["melhor"] })}><option value="">Não conta</option><option value="alto">{p.tipo === "sim_nao" ? "Sim é bom" : "Quanto maior, melhor"}</option><option value="baixo">{p.tipo === "sim_nao" ? "Não é bom" : "Quanto maior, pior"}</option></select></label>{peso}</div>;
  const opcoes = p.opcoes ?? [];
  return <details className="recolhe interno"><summary><span>Nota e explicação</span><span className="suave">{conta ? "Conta na nota" : "Não conta"}</span></summary><div className="campos">{opcoes.map((o, i) => o.trim() && opcoes.findIndex((x) => x.trim() === o.trim()) === i && <div key={i} className="par ao-pe"><label className="campo">{o}<select value={p.notas?.[i] ?? ""} onChange={(e) => mudar({ notas: opcoes.map((_, j) => (j === i ? (e.target.value === "" ? null : Number(e.target.value)) : p.notas?.[j] ?? null)) })}><option value="">Não conta</option>{CLASSES.map((c, n) => <option key={c} value={n}>{c}</option>)}</select></label>
    <label className="marcar"><input type="checkbox" checked={!!p.explicar?.includes(o.trim())} onChange={(e) => mudar({ explicar: e.target.checked ? [...(p.explicar ?? []), o.trim()] : p.explicar?.filter((x) => x !== o.trim()) })} /><span>Pedir explicação</span></label></div>)}{peso}</div></details>;
}
export function EditorMonitoramento({ paciente, pacientes, m, modelos, hoje }: { paciente?: string; pacientes?: { id: string; nome: string }[]; m?: Monitor; modelos: Modelo[]; hoje: string }) {
  const [ps, setPs] = useGuardado<Pergunta[]>("perguntas", () => m?.perguntas ?? COMECO()), [titulo, setTitulo] = useGuardado("titulo", m?.titulo ?? "Como foi a semana");
  const [freq, setFreq] = useGuardado<string>("frequencia", () => m?.frequencia ?? "semanal"), [dias, setDias] = useGuardado<number[]>("dias", () => m?.dias ?? [1]), [datas, setDatas] = useGuardado<string[]>("datas", () => m?.datas ?? []), [quem, setQuem] = useGuardado<string[]>("pacientes", () => (m ? [m.paciente_id] : paciente ? [paciente] : [])), [busca, setBusca] = useState("");
  const achados = (pacientes ?? []).filter((p) => p.nome.toLowerCase().includes(busca.trim().toLowerCase()));
  const muda = (i: number, x: Partial<Pergunta>) => setPs(ps.map((p, j) => (j === i ? { ...p, ...x } : p)));
  return <Formulario acao={salvarMonitoramento} botao={m ? "Salvar" : "Criar monitoramento"} className="campos">
    {m && <input type="hidden" name="id" value={m.id} />}<input type="hidden" name="perguntas" value={JSON.stringify(ps)} /><input type="hidden" name="pacientes" value={JSON.stringify(quem)} /><input type="hidden" name="dias" value={JSON.stringify(dias)} /><input type="hidden" name="datas" value={JSON.stringify(datas)} />
    {pacientes && !m && <fieldset className="limpo"><legend>Pacientes ({num(quem.length, 0)})</legend><input type="search" aria-label="Procurar paciente" placeholder="Procurar paciente" value={busca} onChange={(e) => setBusca(e.target.value)} /><div className="escolher-pessoas">{achados.map((p) => <label key={p.id} className="marcar"><input type="checkbox" checked={quem.includes(p.id)} onChange={(e) => setQuem(e.target.checked ? [...quem, p.id] : quem.filter((x) => x !== p.id))} /><span className="reservado">{p.nome}</span></label>)}{!achados.length && <p className="vazio">Nenhum paciente com esse nome.</p>}</div></fieldset>}
    <label className="campo">Nome<input name="titulo" maxLength={120} required value={titulo} onChange={(e) => setTitulo(e.target.value)} /></label>
    <div className="par"><label className="campo">Repetição<select name="frequencia" value={freq} onChange={(e) => setFreq(e.target.value)}>{Object.entries(FREQUENCIA).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label><label className="campo">Tempo para responder<select name="prazo" defaultValue={m?.prazo_horas ?? 48}>{PRAZOS.map(([h, n]) => <option key={h} value={h}>{n}</option>)}</select></label></div>
    {freq === "dias" && <fieldset className="opcoes"><legend>Dias de envio</legend>{SEMANA.map((n, i) => <label key={n} className="opcao"><input type="checkbox" checked={dias.includes(i)} onChange={(e) => setDias(e.target.checked ? [...dias, i].sort() : dias.filter((x) => x !== i))} />{n}</label>)}</fieldset>}
    {freq === "datas" && <div className="campos"><label className="campo">Adicionar data<input type="date" min={hoje} value="" onChange={(e) => { const d = e.target.value; if (d && !datas.includes(d)) setDatas([...datas, d].sort()); }} /></label>{datas.length > 0 && <ul className="itens">{datas.map((d) => <li key={d} className="linha"><span>{dataBR(d)}</span><button type="button" className="icone" aria-label={`Tirar ${dataBR(d)}`} title="Tirar data" onClick={() => setDatas(datas.filter((x) => x !== d))}><X size={16} aria-hidden /></button></li>)}</ul>}</div>}
    <div className="par tres">{freq === "datas" ? <input type="hidden" name="inicio" value={datas[0] ?? hoje} /> : <label className="campo">{freq === "dias" ? "A partir de" : "Primeiro envio"}<input type="date" name="inicio" required defaultValue={m?.inicio ?? hoje} /></label>}<label className="campo">Hora<input type="time" name="hora" required defaultValue={m?.hora ?? "09:00"} /></label>{freq !== "datas" && freq !== "uma" && <label className="campo">Até (opcional)<input type="date" name="termino" defaultValue={m?.termino ?? ""} /></label>}</div>
    <label className="marcar"><input type="checkbox" name="email" defaultChecked={m ? m.por_email : true} /><span>Avisar também por e-mail quem autorizou no cadastro</span></label>
    {!m && modelos.length > 0 && <label className="campo">Começar de um questionário seu<select defaultValue="" onChange={(e) => { const x = modelos.find((k) => k.id === e.target.value); if (x) { setPs(x.perguntas); setTitulo(x.nome); } }}><option value="">Perguntas abaixo</option>{modelos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>}
    <div><h3 className="secao">Perguntas ({num(ps.length, 0)})</h3>{ps.map((p, i) => <div key={p.id} className="pergunta"><div className="par"><label className="campo">Pergunta {i + 1}<input value={p.texto} maxLength={600} onChange={(e) => muda(i, { texto: e.target.value })} /></label>
      <label className="campo">Resposta<select value={p.tipo} onChange={(e) => { const tipo = e.target.value as Pergunta["tipo"]; muda(i, { tipo, ...(["unica", "multipla"].includes(tipo) && !p.opcoes && { opcoes: ["Opção 1", "Opção 2"] }) }); }}>{Object.entries(TIPOS_PERGUNTA).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></div>
      {(p.tipo === "unica" || p.tipo === "multipla") && <Area rotulo="Opções, uma por linha" linhas={3} valor={(p.opcoes ?? []).join("\n")} mudar={(x) => { const opcoes = x.split("\n").slice(0, 30).map((o) => o.slice(0, 160)); muda(i, { opcoes, notas: notasAoMudar(p.opcoes ?? [], p.notas, opcoes) }); }} />}
      <NaNota p={p} mudar={(x) => muda(i, x)} />
      <div className="linha">{p.tipo !== "titulo" ? <label className="marcar"><input type="checkbox" checked={!!p.obrigatoria} onChange={(e) => muda(i, { obrigatoria: e.target.checked })} /><span>Obrigatória</span></label> : <span />}<button type="button" className="texto" onClick={() => setPs(ps.filter((_, j) => j !== i))}>Remover</button></div></div>)}
      <button type="button" className="botao discreto" disabled={ps.length >= 60} onClick={() => setPs([...ps, { id: novoId(), tipo: "longo", texto: "" }])}>Adicionar pergunta</button></div>
  </Formulario>;
}
