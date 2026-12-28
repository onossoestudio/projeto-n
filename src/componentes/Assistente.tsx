"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { perguntar, respostaParaProntuario, type Mensagem } from "@/servidor/acoes-ia";
export function Assistente({ paciente, conversa, inicial }: { paciente: string | null; conversa: string | null; inicial: Mensagem[] }) {
  const [id, setId] = useState(conversa), [ms, setMs] = useState(inicial), [texto, setTexto] = useState(""), [indo, setIndo] = useState(false), [erro, setErro] = useState(""), rotas = useRouter();
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!texto.trim() || indo) return;
    const t = texto; setIndo(true); setErro(""); setTexto(""); setMs([...ms, { de: "eu", texto: t, em: "" }]);
    const r = await perguntar(id, paciente, t);
    setIndo(false);
    if (r.erro) { setErro(r.erro); setMs(ms); setTexto(t); return; }
    setMs(r.mensagens!); setId(r.id!); if (!id) rotas.refresh();
  }
  return <div className="conversa">
    {ms.length === 0 && <div className="sugestoes-chat"><p className="suave">{paciente ? "Pergunte sobre esta ficha, ou comece por uma destas:" : "Pergunte algo geral. Para falar de um paciente, abra o assistente dentro da ficha."}</p>{(paciente ? ["O que mudou desde a primeira consulta?", "O que falta perguntar na anamnese?", "Resuma os últimos exames"] : ["Ideias de lanche com proteína para levar ao trabalho", "Como explicar índice glicêmico em linguagem simples?", "Diferença entre creatina monoidratada e outras formas"]).map((t) => <button type="button" key={t} onClick={() => setTexto(t)}>{t}</button>)}</div>}
    <ol className="limpo" aria-live="polite">{ms.map((m, i) => <li key={i} className={m.de}><p className="quem-fala">{m.de === "eu" ? "Você" : m.simulado ? "Assistente, simulação" : "Assistente"}</p><p className="quebra">{m.texto}</p>
      {m.de === "ia" && <span className="acoes"><button type="button" className="texto" onClick={() => void navigator.clipboard.writeText(m.texto)}>Copiar</button>
        {paciente && id && <button type="button" className="texto" onClick={async () => { const r = await respostaParaProntuario(id, i); if (r.erro) setErro(r.erro); else rotas.push(`/pacientes/${paciente}/prontuario/${r.id}`); }}>Levar ao prontuário como rascunho</button>}</span>}</li>)}</ol>
    {indo && <p className="suave" role="status">Pensando…</p>}{erro && <p className="aviso erro" role="alert">{erro}</p>}
    <form onSubmit={enviar} className="campos"><label className="campo">Sua pergunta<textarea rows={3} maxLength={8000} value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} /></label><button className="botao principal" disabled={indo || !texto.trim()}>Perguntar</button></form>
  </div>;
}
