"use client";
import { Mic, Pause, Play, Square } from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { guardarGravacao, processarSozinho } from "@/servidor/acoes-ia";
import { abrirFitas, apagarFita, novaFita, sobras, type Sobra } from "@/nucleo/fita";
import { enviarArquivo } from "./transporte";
import { Janela, avisar } from "./Janela";
import { SEM_SOM, relogio, useGravador } from "./useGravador";

type G = ReturnType<typeof useGravador>;
export type Dono = { id: string; nome: string };
type Contexto = { g: G; dono: Dono | null; aviso: string; guardando: boolean; comecar: (d: Dono) => Promise<boolean>; guardar: () => Promise<void>; descartar: () => void;
  /** Consulta online: grava as duas vozes e, ao parar, guarda, transcreve e resume sem ninguém clicar. */
  online: boolean; etapa: Etapa; fim: Fim | null; comecarOnline: (d: Dono, som: MediaStream) => boolean; pararEDescartar: () => void; limparFim: () => void };
export type Etapa = "" | "guardando" | "processando";
type Fim = { rota: string; texto: string; erro?: string };
export const ETAPA: Record<Exclude<Etapa, "">, string> = { guardando: "Guardando o áudio", processando: "Transcrevendo e resumindo" };
const Onde = createContext<Contexto | null>(null);
/** Manda o áudio para o depósito e liga à ficha. Sem termo aceito, o servidor recusa e apaga. */
export async function enviarFita(paciente: string, modalidade: "presencial" | "online", fita: NonNullable<G["fita"]>): Promise<{ id?: string; erro?: string }> {
  const r = await enviarArquivo(new File([fita.blob], `consulta.${fita.blob.type.includes("mp4") ? "m4a" : "webm"}`, { type: fita.blob.type }), { categoria: "audio", paciente });
  return r.id ? guardarGravacao(paciente, modalidade, r.id, fita.segundos) : { erro: `${r.erro ?? "Não foi possível guardar."} A gravação continua aqui.` };
}
/** Fica acima de todas as telas: trocar de página não interrompe a gravação. */
export function Gravacao({ children, dono: conta, chave }: { children: ReactNode; dono: string; chave: string }) {
  const copia = useRef<ReturnType<typeof novaFita> | null>(null), [perdidas, setPerdidas] = useState<Sobra[]>([]), sobra = perdidas[0], [largando, setLargando] = useState(false);
  useEffect(() => { let vivo = true; void abrirFitas(conta, chave).then(sobras).then((l) => { if (vivo) setPerdidas(l); }).catch(() => undefined); return () => { vivo = false; }; }, [conta, chave]);
  const g = useGravador(), [dono, setDono] = useState<Dono | null>(null), [aviso, setAviso] = useState(""), [guardando, setGuardando] = useState(false);
  const [online, setOnline] = useState(false), [etapa, setEtapa] = useState<Etapa>(""), [fim, setFim] = useState<Fim | null>(null), jogarFora = useRef(false), tratada = useRef<unknown>(null), vez = useRef(0);
  useEffect(() => {
    if (etapa !== "guardando") return;
    const segurar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", segurar);
    return () => window.removeEventListener("beforeunload", segurar);
  }, [etapa]);
  function comecarOnline(d: Dono, som: MediaStream) {
    if (g.estado !== "parado" || g.fita || etapa === "guardando") { setAviso(etapa === "guardando" ? "O áudio da consulta anterior ainda está sendo guardado." : `Termine antes a gravação de ${dono?.nome}.`); return false; }
    jogarFora.current = false; setAviso(""); setFim(null); setDono(d); setOnline(true); copia.current = novaFita({ ...d, modalidade: "online" }); g.comecar(som, undefined, copia.current.pedaco); return true;
  }
  const largar = () => { copia.current?.acabar(); copia.current = null; g.limpar(); setDono(null); setOnline(false); setAviso(""); };
  async function concluir(d: Dono, fita: NonNullable<G["fita"]>) {
    const semRede = () => ({ erro: "Sem conexão." }) as { erro?: string; id?: string; rota?: string };
    vez.current++; setAviso(""); setEtapa("guardando");
    const r = await enviarFita(d.id, "online", fita).catch(semRede);
    // Sem guardar, o áudio fica aqui e a tela oferece tentar de novo.
    if (!r.id) { setEtapa(""); setAviso(r.erro ?? "Não foi possível guardar."); return; }
    largar(); await processar(d, r.id);
  }
  async function processar(d: Dono, gravacao: string) {
    const casa = `/pacientes/${d.id}/gravacoes/${gravacao}`; setEtapa("processando");
    // Outra consulta pode começar enquanto esta é transcrita. Só a mais nova mexe no aviso do topo.
    const minhaVez = ++vez.current;
    // O servidor faz tudo num pedido só: se a aba fechar, ele termina do mesmo jeito.
    const r = await processarSozinho(gravacao).catch(() => ({ erro: "A conexão caiu, mas o servidor pode ter terminado. Confira na ficha.", rota: undefined, temTexto: false })); if (vez.current === minhaVez) setEtapa("");
    if (r.rota) { setFim({ rota: r.rota, texto: "Abrir o resumo" }); avisar(`Resumo de ${d.nome} pronto para revisar.`); }
    else setFim({ rota: casa, texto: r.temTexto ? "Abrir a transcrição" : "Abrir a gravação", erro: `${r.temTexto ? "Consulta transcrita, mas sem resumo." : "Gravação guardada, mas sem transcrição."} ${r.erro ?? ""}` });
  }
  async function recuperar(s: Sobra) {
    setGuardando(true); const r = await enviarFita(s.capa.id, s.capa.modalidade, s).catch(() => ({ erro: "Sem conexão. Tente de novo.", id: undefined })); setGuardando(false);
    if (!r.id) return avisar(r.erro ?? "Não foi possível guardar.");
    void apagarFita(s.fita); setPerdidas((l) => l.filter((x) => x.fita !== s.fita)); avisar("Gravação guardada na ficha.");
    if (s.capa.modalidade === "online") await processar({ id: s.capa.id, nome: s.capa.nome }, r.id);
  }
  useEffect(() => {
    if (!online || !g.fita || !dono || tratada.current === g.fita) return;
    tratada.current = g.fita;
    if (jogarFora.current || g.fita.segundos < 1) largar(); else void concluir(dono, g.fita);
  });
  async function comecar(d: Dono) {
    if (g.estado !== "parado" || g.fita || etapa === "guardando") { setAviso(etapa === "guardando" ? "Espere guardar o áudio da consulta online." : `Termine antes a gravação de ${dono?.nome}.`); return false; }
    try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); setAviso(""); setDono(d); copia.current = novaFita({ ...d, modalidade: "presencial" }); g.comecar(s, () => s.getTracks().forEach((t) => t.stop()), copia.current.pedaco); return true; }
    catch { setAviso("O navegador não liberou o microfone. Permita o acesso e tente de novo."); return false; }
  }
  async function guardar() {
    if (!g.fita || !dono) return;
    if (online) return concluir(dono, g.fita);
    setGuardando(true); const r = await enviarFita(dono.id, "presencial", g.fita); setGuardando(false);
    if (r.erro) { setAviso(r.erro); return; }
    largar(); avisar("Gravação guardada na ficha.");
  }
  return <Onde.Provider value={{ g, dono, aviso, guardando, comecar, guardar, descartar: largar,
    online, etapa, fim, comecarOnline, pararEDescartar: () => { jogarFora.current = true; g.parar(); }, limparFim: () => setFim(null) }}>{children}
    {sobra && !dono && !etapa && <div className="parou" role="status"><p>A gravação de <b className="reservado">{sobra.capa.nome}</b>, de {relogio(sobra.segundos)}, não chegou à ficha. Ela está neste aparelho.</p><span className="acoes">
      <button type="button" className="botao" disabled={guardando} onClick={() => void recuperar(sobra)}>{guardando ? "Guardando…" : "Guardar na ficha"}</button><button type="button" className="botao discreto" disabled={guardando} onClick={() => setLargando(true)}>Descartar</button></span></div>}
    {sobra && largando && <Janela titulo="Descartar a gravação?" sobre="Gravação" fechar={() => setLargando(false)}><p>O áudio só existe neste aparelho e não tem como recuperar depois.</p><span className="acoes pe"><button type="button" className="botao discreto" onClick={() => setLargando(false)}>Voltar</button><button type="button" className="botao" onClick={() => { void apagarFita(sobra.fita); setPerdidas((l) => l.slice(1)); setLargando(false); }}>Descartar de vez</button></span></Janela>}
  </Onde.Provider>;
}
export const useGravacao = () => useContext(Onde);
export function ControlesGravacao({ paciente, podeGravar }: { paciente: Dono; podeGravar: boolean }) {
  const c = useGravacao()!, { g } = c, [descartando, setDescartando] = useState(false);
  if (c.dono && c.dono.id !== paciente.id) return <p className="aviso">Há uma gravação de <Link href={`/pacientes/${c.dono.id}`}>{c.dono.nome}</Link> em aberto. Termine antes de gravar aqui.</p>;
  if (c.online || c.etapa === "guardando") return <div className="controles"><ControlesOnline /></div>;
  return <div className="controles">
    {c.etapa && <p role="status"><strong>{ETAPA[c.etapa]}…</strong></p>}
    {g.estado === "parado" && !g.fita && (podeGravar ? <button type="button" className="botao" onClick={() => void c.comecar(paciente)}><Mic size={16} aria-hidden />Gravar consulta</button>
      : <p className="aviso">Falta o termo de gravação presencial. <Link href={`/pacientes/${paciente.id}/cadastro#termos`}>Registrar o termo</Link></p>)}
    {g.estado !== "parado" && <><p role="status"><strong>{g.estado === "gravando" ? "Gravando" : "Pausado"}</strong> <span className="cronometro">{relogio(g.segundos)}</span></p>
      <span className="acoes"><button type="button" className="botao discreto" onClick={g.estado === "gravando" ? g.pausar : g.seguir}>{g.estado === "gravando" ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}{g.estado === "gravando" ? "Pausar" : "Continuar"}</button><button type="button" className="botao" onClick={g.parar}><Square size={16} aria-hidden />Parar</button></span></>}
    {g.fita && <><p>Gravação de {relogio(g.fita.segundos)}. Ela ainda não foi guardada.</p><span className="acoes"><button type="button" className="botao" disabled={c.guardando} onClick={() => void c.guardar()}>{c.guardando ? "Guardando…" : "Guardar gravação"}</button><button type="button" className="botao discreto" disabled={c.guardando} onClick={() => setDescartando(true)}>Descartar</button></span></>}
    {g.mudo && <p className="aviso" role="alert">{SEM_SOM}</p>}
    {c.aviso && <p className="aviso" role="alert">{c.aviso}</p>}
    {descartando && <Janela titulo="Descartar a gravação?" sobre="Gravação" fechar={() => setDescartando(false)}><p>O áudio não foi guardado e não tem como recuperar depois.</p><span className="acoes pe"><button type="button" className="botao discreto" onClick={() => setDescartando(false)}>Voltar</button><button type="button" className="botao" onClick={() => { c.descartar(); setDescartando(false); }}>Descartar de vez</button></span></Janela>}
  </div>;
}
/** Na barra do topo, para ninguém esquecer o microfone ligado. */
export function SeloGravacao() {
  const c = useGravacao();
  const ocupado = !!c?.dono && (c.g.estado !== "parado" || !!c.g.fita) && c.etapa !== "guardando";
  if (c?.etapa && !ocupado) return <span className="selo-gravando" role="status">{ETAPA[c.etapa]}…</span>;
  if (c?.fim && !ocupado) return <Link className="selo-gravando" href={c.fim.rota} onClick={c.limparFim}>{c.fim.erro ? "Conferir gravação" : "Resumo pronto"}</Link>;
  if (!c?.dono) return null;
  return <Link className="selo-gravando" href={`/pacientes/${c.dono.id}`}><i aria-hidden className={c.g.estado === "gravando" ? "vivo" : ""} />{c.g.fita ? "Gravação por guardar" : c.g.mudo ? "Sem som" : <span className="numero">{relogio(c.g.segundos)}</span>}</Link>;
}
/** Dentro da chamada: mostra o que está acontecendo e deixa parar. O resto acontece sozinho. */
export function ControlesOnline() {
  const c = useGravacao()!, { g } = c, [descartando, setDescartando] = useState(false);
  return <>
    {c.online && g.estado !== "parado" && <><p role="status"><strong>{g.estado === "gravando" ? "Gravando" : "Pausado"}</strong> <span className="numero">{relogio(g.segundos)}</span></p>
      <span className="acoes"><button type="button" className="botao discreto" onClick={g.estado === "gravando" ? g.pausar : g.seguir}>{g.estado === "gravando" ? "Pausar gravação" : "Continuar gravação"}</button><button type="button" className="botao discreto" onClick={g.parar}>Parar e transcrever</button><button type="button" className="botao discreto" onClick={() => setDescartando(true)}>Parar e descartar</button></span></>}
    {c.etapa && <p role="status"><strong>{ETAPA[c.etapa]}…</strong> <span className="suave">{c.etapa === "guardando" ? "Não feche esta aba ainda." : "Pode continuar usando ou fechar o app. O resumo aparece no prontuário."}</span></p>}
    {c.online && g.fita && !c.etapa && <><p>O áudio de {relogio(g.fita.segundos)} ainda não foi guardado.</p><span className="acoes"><button type="button" className="botao" onClick={() => void c.guardar()}>Tentar de novo</button><button type="button" className="botao discreto" onClick={() => setDescartando(true)}>Descartar</button></span></>}
    {c.fim && <><p role="status">{c.fim.erro ?? "O resumo está pronto. Revise antes de fechar o registro."}</p><Link className="botao" href={c.fim.rota} onClick={c.limparFim}>{c.fim.texto}</Link></>}
    {g.mudo && <p className="aviso" role="alert">{SEM_SOM}</p>}
    {c.aviso && <p className="aviso" role="alert">{c.aviso}</p>}
    {descartando && <Janela titulo="Descartar a gravação?" sobre="Gravação" fechar={() => setDescartando(false)}><p>O áudio não será guardado nem transcrito, e não tem como recuperar depois.</p><span className="acoes pe"><button type="button" className="botao discreto" onClick={() => setDescartando(false)}>Voltar</button><button type="button" className="botao" onClick={() => { if (g.fita) c.descartar(); else c.pararEDescartar(); setDescartando(false); }}>Descartar de vez</button></span></Janela>}
  </>;
}
