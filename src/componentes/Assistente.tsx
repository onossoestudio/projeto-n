"use client";
import { useEscrito } from "./Rascunhos";
import { FileText, Mic, Paperclip, Search, SendHorizontal, Sparkles, Square, UserRoundPlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Funcao } from "@/comum";
import { perguntar, respostaParaProntuario, type FichaLigada, type Mensagem } from "@/servidor/acoes-ia";
import { enxugar } from "./EnviarArquivo";
import { Janela } from "./Janela";
import { enviarArquivo } from "./transporte";
import { useDitado } from "./useDitado";
import { SEM_SOM, relogio } from "./useGravador";
/** "trava" diz por que a IA não pode abrir esta ficha: sem termo assinado, ou IA que só aceita demonstração. */
export type Conectavel = FichaLigada & { trava?: "termo" | "demo" };
const GERAIS = ["Ideias de lanche com proteína para levar ao trabalho", "Como explicar índice glicêmico em linguagem simples?", "Diferença entre creatina monoidratada e outras formas"];
const DA_FICHA = ["O que mudou desde a primeira consulta?", "O que falta perguntar na anamnese?", "Resuma os últimos exames"];
const limpo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** "paciente" é a ficha aberta na tela; "nome" vem junto quando a página já sabe. Com "fixa", a página é só daquela ficha. Com "saudacao", a tela é inteira. */
export function Assistente({ paciente, nome = "", conversa, inicial, fixa, voz, saudacao, pessoas, funcao }: { funcao: Funcao; paciente: string | null; nome?: string; conversa: string | null; inicial: Mensagem[]; fixa?: boolean; voz?: boolean; saudacao?: string; pessoas?: Conectavel[] }) {
  const [id, setId] = useState(conversa), [ms, setMs] = useState(inicial), [texto, setTexto] = useEscrito("assistente", "", true), [indo, setIndo] = useState(false), [erro, setErro] = useState(""), rotas = useRouter();
  const [ficha, setFicha] = useState<FichaLigada | null>(paciente ? { id: paciente, nome } : null), [termo, setTermo] = useState<string | null>(null), [opcoes, setOpcoes] = useState<{ texto: string; lista: FichaLigada[] } | null>(null);
  const [anexo, setAnexo] = useState<File | null>(null), [escolhendo, setEscolhendo] = useState(false), campoArquivo = useRef<HTMLInputElement>(null), caixa = useRef<HTMLTextAreaElement>(null);
  const lista = useRef<HTMLOListElement>(null), atual = useRef(ficha); atual.current = ficha;
  const ditado = useDitado(ficha?.id ?? null, (t) => { setTexto((x) => [x.trim(), t].filter(Boolean).join(" ")); caixa.current?.focus(); }, setErro);
  const zerar = () => { setId(null); setMs([]); setErro(""); setTermo(null); setOpcoes(null); setAnexo(null); };
  // O painel acompanha a navegação: entrar em uma ficha liga essa ficha, e a conversa de outra pessoa sai da tela. Sair da ficha não perde a conversa.
  useEffect(() => {
    if (!paciente || atual.current?.id === paciente) return;
    if (atual.current) zerar();
    setFicha({ id: paciente, nome });
  }, [paciente, nome]);
  // A última pergunta fica à vista, com a resposta logo abaixo.
  useEffect(() => { if (indo) [...(lista.current?.querySelectorAll(".eu") ?? [])].at(-1)?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [indo, ms.length]);
  async function mandar(t: string, escolhida?: FichaLigada) {
    if (indo || (!t.trim() && !anexo)) return;
    const antes = ms, quem = escolhida ?? ficha, arquivo = anexo, frase = t.trim() || "Leia este arquivo e me diga o que importa.";
    setIndo(true); setErro(""); setTermo(null); setOpcoes(null); setTexto(""); setAnexo(null); setMs([...ms, { de: "eu", texto: frase, em: "", ...(arquivo && { anexo: arquivo.name }) }]);
    const voltar = (e: string) => { setIndo(false); setErro(e); setMs(antes); setTexto(t); setAnexo(arquivo); };
    let guardado: string | null = null;
    if (arquivo && quem) {
      const a = await enviarArquivo(await enxugar(arquivo, "anexo"), { categoria: "anexo", paciente: quem.id });
      if (!a.id) return voltar(a.erro ?? "O arquivo não foi enviado. Tente de novo.");
      guardado = a.id;
    }
    const r = await perguntar(id, quem?.id ?? null, frase, !!escolhida || !!guardado, guardado).catch(() => ({ erro: "Sem conexão. Tente de novo." }) as Awaited<ReturnType<typeof perguntar>>);
    if (r.erro || r.opcoes) { voltar(r.erro ?? ""); if (guardado) setAnexo(null); setTermo(r.termo ?? null); if (r.opcoes) setOpcoes({ texto: frase, lista: r.opcoes }); return; }
    setIndo(false);
    if (fixa && r.ficha?.id !== paciente) return rotas.push(`/assistente?conversa=${r.id}`);
    setMs(r.mensagens!); setId(r.id!); setFicha(r.ficha ?? null); if (r.id !== id) rotas.refresh();
  }
  const enviar = (e: FormEvent) => { e.preventDefault(); void mandar(texto); }, vazia = ms.length === 0;
  const Sugestoes = <div className="sugestoes-chat">{(ficha ? DA_FICHA : GERAIS).map((t) => <button type="button" key={t} onClick={() => { setTexto(t); caixa.current?.focus(); }}>{t}</button>)}</div>;
  return <div className={saudacao ? `conversa inteira${vazia ? " nova" : ""}` : "conversa"}>
    {vazia && (saudacao ? <div className="recepcao"><span className="orbe-grande" aria-hidden><Sparkles size={32} /></span><h2>{saudacao}</h2>
      <p className="suave">{ficha ? <>Estou com a ficha de <b className="reservado">{ficha.nome}</b>. Pergunte sobre histórico, exames, medidas ou plano.</> : "Nenhum paciente conectado. Tiro dúvidas gerais de nutrição, ou conecte alguém para falar da ficha."}</p>
      {!ficha && pessoas && <button type="button" className="botao discreto" onClick={() => setEscolhendo(true)}><UserRoundPlus size={16} aria-hidden />Conectar um paciente</button>}</div>
      : <p className="suave">{ficha ? "Pergunte sobre esta ficha, ou comece por uma destas:" : "Escreva o nome do paciente na pergunta e eu busco a ficha. Também respondo dúvidas gerais."}</p>)}
    {vazia && !saudacao && Sugestoes}
    {!vazia && <ol ref={lista} className="limpo" aria-live="polite">{ms.map((m, i) => <li key={i} className={m.de}><p className="quem-fala">{m.de === "eu" ? "Você" : m.simulado ? "Assistente, simulação" : "Assistente"}</p>{m.anexo && <p className="anexado"><FileText size={16} aria-hidden /><span className="reservado">{m.anexo}</span></p>}<p className="quebra">{m.texto}</p>
      {m.de === "ia" && <span className="acoes"><button type="button" className="texto" onClick={() => void navigator.clipboard.writeText(m.texto)}>Copiar</button>
        {funcao === "nutricionista" && ficha && id && <button type="button" className="texto" onClick={async () => { const r = await respostaParaProntuario(id, i); if (r.erro) setErro(r.erro); else rotas.push(`/pacientes/${r.paciente}/prontuario/${r.id}`); }}>Levar ao prontuário como rascunho</button>}</span>}</li>)}</ol>}
    {indo && <p className="suave" role="status">Pensando…</p>}{erro && <p className="aviso erro" role="alert">{erro}{termo && funcao !== "estagiaria" && <> <Link href={`/pacientes/${termo}/cadastro#termos`}>Registrar o termo</Link></>}</p>}
    {ditado.mudo && <p className="aviso" role="alert">{SEM_SOM}</p>}
    {opcoes && <div className="sugestoes-chat" role="group" aria-label="Qual ficha"><p>Há mais de uma pessoa com esse nome. Qual delas?</p>{opcoes.lista.map((o) => <button type="button" key={o.id} className="reservado" onClick={() => void mandar(opcoes.texto, o)}>{o.nome}</button>)}</div>}
    <form onSubmit={enviar} className="pergunte">
      {((ficha && !fixa) || anexo || (!ficha && !vazia && pessoas)) && <div className="pergunte-junto">
        {ficha && !fixa && <span className="junto"><Link href={`/pacientes/${ficha.id}`} className="reservado">{ficha.nome || "Ficha aberta"}</Link><button type="button" aria-label="Desconectar paciente" title="Desconectar paciente" onClick={() => { setFicha(null); zerar(); }}><X size={16} aria-hidden /></button></span>}
        {!ficha && !vazia && pessoas && <button type="button" className="texto" onClick={() => setEscolhendo(true)}>Conectar um paciente</button>}
        {anexo && <span className="junto"><FileText size={16} aria-hidden /><span className="reservado">{anexo.name}</span><button type="button" aria-label="Tirar arquivo" title="Tirar arquivo" onClick={() => setAnexo(null)}><X size={16} aria-hidden /></button></span>}</div>}
      <div className="pergunte-caixa">
        <textarea ref={caixa} aria-label="Sua pergunta" rows={1} maxLength={8000} value={texto} placeholder={ditado.gravando ? `Ouvindo ${relogio(ditado.segundos)}` : ditado.indo ? "Transcrevendo…" : ficha ? "Pergunte sobre esta ficha" : "Escreva sua pergunta"} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} />
        {/* Arquivo só com a ficha ligada: é ela que diz se a pessoa autorizou o uso de IA. */}
        {ficha && funcao !== "secretaria" && <><input ref={campoArquivo} type="file" hidden accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => { setAnexo(e.target.files?.[0] ?? null); e.target.value = ""; }} /><button type="button" className="icone" aria-label="Anexar arquivo" title="Anexar arquivo" disabled={indo} onClick={() => campoArquivo.current?.click()}><Paperclip size={20} aria-hidden /></button></>}
        {voz && <button type="button" className={ditado.gravando ? "icone ligado" : "icone"} aria-label={ditado.gravando ? "Parar de ouvir" : "Falar"} title={ditado.gravando ? "Parar de ouvir" : "Falar"} aria-pressed={ditado.gravando} disabled={indo || ditado.indo} onClick={() => (ditado.gravando ? ditado.parar() : void ditado.comecar())}>{ditado.gravando ? <Square size={16} aria-hidden /> : <Mic size={20} aria-hidden />}</button>}
        <button className="icone cheio" aria-label="Enviar pergunta" title="Enviar" disabled={indo || ditado.gravando || (!texto.trim() && !anexo)}><SendHorizontal size={20} aria-hidden /></button></div></form>
    {vazia && saudacao && Sugestoes}
    {escolhendo && pessoas && <Conectar pessoas={pessoas} fechar={() => setEscolhendo(false)} usar={(p) => { zerar(); setFicha({ id: p.id, nome: p.nome }); setEscolhendo(false); caixa.current?.focus(); }} />}
  </div>;
}
function Conectar({ pessoas, usar, fechar }: { pessoas: Conectavel[]; usar: (p: Conectavel) => void; fechar: () => void }) {
  const [termo, setTermo] = useState(""), achadas = pessoas.filter((p) => limpo(p.nome).includes(limpo(termo.trim())));
  return <Janela titulo="Conectar um paciente" sobre="Assistente" icone={<UserRoundPlus size={20} />} fechar={fechar}>
    <p className="suave">A IA lê a ficha sem nome nem contato. A conversa começa do zero e fica guardada com o paciente.</p>
    <div className="lupa"><Search size={16} aria-hidden /><input type="search" autoFocus data-foco autoComplete="off" aria-label="Buscar paciente" placeholder="Buscar por nome" value={termo} onChange={(e) => setTermo(e.target.value)} /></div>
    {achadas.length ? <ul className="conectar">{achadas.slice(0, 50).map((p) => <li key={p.id}><button type="button" disabled={!!p.trava} onClick={() => usar(p)}><span className="reservado">{p.nome}</span>{p.trava && <small>{p.trava === "termo" ? "Falta o termo de uso de IA" : "A IA em uso só aceita demonstração"}</small>}</button>{p.trava === "termo" && <Link href={`/pacientes/${p.id}/cadastro#termos`}>Registrar</Link>}{p.trava === "demo" && <Link href="/ajustes/ia">Trocar a IA</Link>}</li>)}</ul> : <p className="vazio">Ninguém com esse nome.</p>}
  </Janela>;
}
