"use client";
import { useEscrito } from "./Rascunhos";
import { Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { num } from "@/comum";
import { conflitosDaComida, frase, type Alergia } from "@/nucleo/alergia";
import { pesoDaMedida } from "@/nucleo/ditado";
import type { Comida, Refeicao } from "@/nucleo/plano";
import { organizarDitado, type Dito, type Previa } from "@/servidor/acoes-ditado";
import { Numero, novoId } from "./Campos";
import { Janela } from "./Janela";
import { SEM_SOM, relogio, useGravador } from "./useGravador";

export type Ditado = { refeicoes: Refeicao[]; comidas: Comida[]; agua: number | null; observacoes: string; trocar: boolean };
type Passo = "falar" | "conferir";
/** Dita ou escreve, confere alimento por alimento e só então põe no plano. */
export function PlanoPorVoz({ plano, alergias, vagas, vazio, usar, fechar }: { plano: string; alergias: Alergia[]; /** Quantas refeições ainda cabem. */ vagas: number; vazio: boolean; usar: (d: Ditado) => void; fechar: () => void }) {
  const g = useGravador(), [texto, setTexto, limparTexto] = useEscrito(`voz|${plano}`, ""), [passo, setPasso] = useState<Passo>("falar"), [indo, setIndo] = useState(""), [erro, setErro] = useState(""), [previa, setPrevia] = useState<Previa | null>(null), [escolha, setEscolha] = useState<Record<string, string>>({}), [trocar, setTrocar] = useState(vazio), som = useRef<MediaStream | null>(null);
  useEffect(() => () => som.current?.getTracks().forEach((t) => t.stop()), []);
  useEffect(() => { if (g.estado === "gravando" && g.segundos >= 600) g.parar(); }, [g]);
  const { fita, limpar } = g;
  useEffect(() => {
    if (!fita) return;
    limpar(); setIndo("Transcrevendo…"); setErro("");
    void fetch(`/api/ditado?plano=${plano}&segundos=${fita.segundos}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: fita.blob })
      .then(async (r) => (await r.json()) as { texto?: string; erro?: string }).catch(() => ({ erro: "Sem conexão. Dite de novo ou escreva." }) as { texto?: string; erro?: string })
      .then((r) => { setIndo(""); if (r.texto) setTexto((t) => [t.trim(), r.texto].filter(Boolean).join("\n")); else setErro(r.erro ?? "A transcrição falhou."); });
  }, [fita, limpar, plano]);
  async function ouvir() {
    setErro("");
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); som.current = s; g.comecar(s, () => s.getTracks().forEach((t) => t.stop())); }
    catch { setErro("O navegador não liberou o microfone. Permita o acesso ou escreva."); }
  }
  async function organizar() {
    setErro(""); setIndo("Organizando as refeições…"); const r = await organizarDitado(plano, texto).catch(() => ({ erro: "Sem conexão. Tente de novo." }) as Awaited<ReturnType<typeof organizarDitado>>); setIndo("");
    if (!r.previa) { setErro(r.erro ?? "Não foi possível organizar."); return; }
    setPrevia(r.previa); setEscolha({}); setPasso("conferir");
  }
  const comida = (i: Dito) => { const id = escolha[i.chave] ?? i.candidatos[0]?.id; return i.candidatos.find((c) => c.id === id); };
  const mudarItem = (chave: string, x: Partial<Dito>) => setPrevia((p) => p && { ...p, refeicoes: p.refeicoes.map((r) => ({ ...r, opcoes: r.opcoes.map((o) => ({ ...o, itens: o.itens.map((i) => (i.chave === chave ? { ...i, ...x } : i)) })) })) });
  const itens = previa?.refeicoes.flatMap((r) => r.opcoes.flatMap((o) => o.itens)) ?? [], semPeso = itens.filter((i) => comida(i) && !(i.gramas > 0)).length, cabe = previa ? (trocar ? 12 : vagas) >= previa.refeicoes.length : true;
  function pronto() {
    if (!previa) return;
    const comidas = new Map<string, Comida>();
    const refeicoes: Refeicao[] = previa.refeicoes.map((r) => ({ id: novoId(), nome: r.nome, hora: r.hora, opcoes: r.opcoes.map((o) => {
      const soltos = o.itens.filter((i) => !comida(i)).map((i) => [i.dito, i.medida || (i.gramas ? `${num(i.gramas, 0)} g` : "")].filter(Boolean).join(", "));
      return { id: novoId(), nome: o.nome, texto: soltos.join("\n"), observacao: o.observacao, foto: null, itens: o.itens.flatMap((i) => { const c = comida(i); if (!c) return []; comidas.set(c.id, c); return [{ chave: novoId(), tipo: c.tipo, id: c.id, gramas: i.gramas, medida: i.medida, subs: [] }]; }) };
    }) }));
    usar({ refeicoes, comidas: [...comidas.values()], agua: previa.agua, observacoes: previa.observacoes, trocar }); limparTexto(); fechar();
  }
  return <Janela titulo={passo === "falar" ? "Montar por voz" : "Conferir antes de usar"} sobre="Plano alimentar" icone={<Mic size={20} />} fechar={fechar} larga>
    {passo === "falar" ? <>
      <p className="suave">Diga a refeição, o horário, os alimentos e as quantidades. Exemplo: “Almoço ao meio-dia e meia, 120 gramas de arroz integral, uma concha de feijão e 100 gramas de frango grelhado”.</p>
      <div className="controles">{g.estado === "parado" ? <button type="button" className="botao discreto" disabled={!!indo} onClick={() => void ouvir()}><Mic size={16} aria-hidden />{texto ? "Ditar mais" : "Ditar"}</button>
        : <><p role="status"><strong>Ouvindo</strong> <span className="cronometro">{relogio(g.segundos)}</span></p><button type="button" className="botao" onClick={g.parar}><Square size={16} aria-hidden />Parar</button></>}</div>
      <label className="campo">Texto do plano<textarea rows={8} maxLength={12000} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="O que você ditar aparece aqui. Também dá para escrever ou colar." /><small>O áudio não fica guardado. Não diga o nome da pessoa.</small></label>
      {g.mudo && <p className="aviso" role="alert">{SEM_SOM}</p>}{indo && <p className="aviso" role="status">{indo}</p>}{erro && <p className="aviso erro" role="alert">{erro}</p>}
      <span className="acoes pe"><button type="button" className="botao" disabled={!!indo || g.estado !== "parado" || texto.trim().length < 10} onClick={() => void organizar()}>Organizar refeições</button></span>
    </> : previa && <>
      {previa.simulado && <p className="aviso">Exemplo simulado: nenhuma IA leu o seu texto.</p>}
      <p className="suave">Confira o alimento e o peso de cada item. Quando você não disse o peso e a tabela não conhece a medida, o campo fica em branco.</p>
      {previa.refeicoes.map((r, n) => <section key={n} className="previa-voz"><h3>{[r.nome, r.hora].filter(Boolean).join(", ")}</h3>{r.opcoes.map((o, k) => <div key={k}>{r.opcoes.length > 1 && <h4>{o.nome || `Opção ${k + 1}`}</h4>}
        {o.itens.map((i) => { const c = comida(i), al = c ? conflitosDaComida(alergias, c) : []; return <div key={i.chave} className="linha-voz">
          {i.candidatos.length ? <label className="campo"><span>{[i.dito, i.medida].filter(Boolean).join(", ")}</span><select value={c?.id ?? ""} onChange={(e) => { const novo = i.candidatos.find((x) => x.id === e.target.value); setEscolha({ ...escolha, [i.chave]: e.target.value }); if (novo && !i.gramas) { const [q, ...m] = i.medida.split(" "); mudarItem(i.chave, { gramas: pesoDaMedida(novo, Number(q?.replace(",", ".")) || 0, m.join(" ")) }); } }}>{i.candidatos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}<option value="">Deixar só como texto</option></select></label>
            : <p><b>{[i.dito, i.medida].filter(Boolean).join(", ")}</b><small>Não está na tabela. Entra como texto, sem somar nutrientes.</small></p>}
          {c && <Numero rotulo="Peso" unidade="g" valor={i.gramas || null} mudar={(x) => mudarItem(i.chave, { gramas: Math.min(5000, Math.max(0, x ?? 0)) })} />}
          {al.length > 0 && <p className="alergia">{al.map(frase).join(". ")}.</p>}</div>; })}
        {o.observacao && <p className="suave pequeno">{o.observacao}</p>}</div>)}</section>)}
      {previa.agua && <p>Água: {num(previa.agua, 0)} ml por dia</p>}{previa.observacoes && <p className="quebra">{previa.observacoes}</p>}
      {!vazio && <label className="marcar"><input type="checkbox" checked={trocar} onChange={(e) => setTrocar(e.target.checked)} /><span>Trocar as refeições que já estão no plano</span></label>}
      {!cabe && <p className="aviso erro" role="alert">Um plano tem no máximo 12 refeições.</p>}{semPeso > 0 && <p className="aviso">{semPeso === 1 ? "Um item está sem peso." : `${semPeso} itens estão sem peso.`} Dá para completar depois, mas o plano não é aprovado assim.</p>}
      <span className="acoes pe"><button type="button" className="botao discreto" onClick={() => setPasso("falar")}>Voltar ao texto</button><button type="button" className="botao" disabled={!cabe} onClick={pronto}>Usar no plano</button></span></>}
  </Janela>;
}
