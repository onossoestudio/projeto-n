"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { perguntar, respostaParaProntuario, type FichaLigada, type Mensagem } from "@/servidor/acoes-ia";
/** "paciente" é a ficha aberta na tela; "nome" vem junto quando a página já sabe. Com "fixa", a página é só daquela ficha. */
export function Assistente({ paciente, nome = "", conversa, inicial, fixa }: { paciente: string | null; nome?: string; conversa: string | null; inicial: Mensagem[]; fixa?: boolean }) {
  const [id, setId] = useState(conversa), [ms, setMs] = useState(inicial), [texto, setTexto] = useState(""), [indo, setIndo] = useState(false), [erro, setErro] = useState(""), rotas = useRouter();
  const [ficha, setFicha] = useState<FichaLigada | null>(paciente ? { id: paciente, nome } : null), [termo, setTermo] = useState<string | null>(null), [opcoes, setOpcoes] = useState<{ texto: string; lista: FichaLigada[] } | null>(null);
  const lista = useRef<HTMLOListElement>(null), atual = useRef(ficha); atual.current = ficha;
  // O painel acompanha a navegação: entrar em uma ficha liga essa ficha, e a conversa de outra pessoa sai da tela. Sair da ficha não perde a conversa.
  useEffect(() => {
    if (!paciente || atual.current?.id === paciente) return;
    if (atual.current) { setId(null); setMs([]); setErro(""); setTermo(null); setOpcoes(null); }
    setFicha({ id: paciente, nome });
  }, [paciente, nome]);
  // A última pergunta fica à vista, com a resposta logo abaixo.
  useEffect(() => { if (indo) [...(lista.current?.querySelectorAll(".eu") ?? [])].at(-1)?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [indo, ms.length]);
  async function mandar(t: string, escolhida?: FichaLigada) {
    if (!t.trim() || indo) return;
    const antes = ms, quem = escolhida ?? ficha;
    setIndo(true); setErro(""); setTermo(null); setOpcoes(null); setTexto(""); setMs([...ms, { de: "eu", texto: t, em: "" }]);
    const r = await perguntar(id, quem?.id ?? null, t, !!escolhida).catch(() => ({ erro: "Sem conexão. Tente de novo." }) as Awaited<ReturnType<typeof perguntar>>);
    setIndo(false);
    if (r.erro || r.opcoes) { setErro(r.erro ?? ""); setTermo(r.termo ?? null); setMs(antes); setTexto(t); if (r.opcoes) setOpcoes({ texto: t, lista: r.opcoes }); return; }
    if (fixa && r.ficha?.id !== paciente) return rotas.push(`/assistente?conversa=${r.id}`);
    setMs(r.mensagens!); setId(r.id!); setFicha(r.ficha ?? null); if (r.id !== id) rotas.refresh();
  }
  const enviar = (e: FormEvent) => { e.preventDefault(); void mandar(texto); };
  return <div className="conversa">
    {ms.length === 0 && <div className="sugestoes-chat"><p className="suave">{ficha ? "Pergunte sobre esta ficha, ou comece por uma destas:" : "Escreva o nome do paciente na pergunta e eu busco a ficha. Também respondo dúvidas gerais."}</p>{(ficha ? ["O que mudou desde a primeira consulta?", "O que falta perguntar na anamnese?", "Resuma os últimos exames"] : ["Ideias de lanche com proteína para levar ao trabalho", "Como explicar índice glicêmico em linguagem simples?", "Diferença entre creatina monoidratada e outras formas"]).map((t) => <button type="button" key={t} onClick={() => setTexto(t)}>{t}</button>)}</div>}
    <ol ref={lista} className="limpo" aria-live="polite">{ms.map((m, i) => <li key={i} className={m.de}><p className="quem-fala">{m.de === "eu" ? "Você" : m.simulado ? "Assistente, simulação" : "Assistente"}</p><p className="quebra">{m.texto}</p>
      {m.de === "ia" && <span className="acoes"><button type="button" className="texto" onClick={() => void navigator.clipboard.writeText(m.texto)}>Copiar</button>
        {ficha && id && <button type="button" className="texto" onClick={async () => { const r = await respostaParaProntuario(id, i); if (r.erro) setErro(r.erro); else rotas.push(`/pacientes/${r.paciente}/prontuario/${r.id}`); }}>Levar ao prontuário como rascunho</button>}</span>}</li>)}</ol>
    {indo && <p className="suave" role="status">Pensando…</p>}{erro && <p className="aviso erro" role="alert">{erro}{termo && <> <Link href={`/pacientes/${termo}/cadastro#termos`}>Registrar o termo</Link></>}</p>}
    {opcoes && <div className="sugestoes-chat" role="group" aria-label="Qual ficha"><p>Há mais de uma pessoa com esse nome. Qual delas?</p>{opcoes.lista.map((o) => <button type="button" key={o.id} className="reservado" onClick={() => void mandar(opcoes.texto, o)}>{o.nome}</button>)}</div>}
    <form onSubmit={enviar} className="campos">{ficha && !fixa && <p className="ficha-ligada"><span>Ficha: <Link href={`/pacientes/${ficha.id}`} className="reservado">{ficha.nome || "a que está aberta"}</Link></span><button type="button" className="texto" onClick={() => { setFicha(null); setId(null); setMs([]); setErro(""); setTermo(null); }}>Tirar ficha</button></p>}
      <label className="campo">Sua pergunta<textarea rows={3} maxLength={8000} value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} /></label><button className="botao principal" disabled={indo || !texto.trim()}>Perguntar</button></form>
  </div>;
}
