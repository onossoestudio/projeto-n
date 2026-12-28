"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Gravador } from "./Gravador";
type Sinal = { t: "oi" | "ola" | "oferta" | "resposta" | "gelo" | "gravando" | "saiu"; s: string; para?: string; sdp?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit; v?: boolean };
/** Um lado chama, sempre o consultório. Som e imagem vão direto de um aparelho ao outro. */
export function Chamada({ consulta, codigo, paciente, podeGravar }: { consulta?: string; codigo?: string; paciente?: string; podeGravar?: boolean }) {
  const meu = useRef<HTMLVideoElement>(null), outro = useRef<HTMLVideoElement>(null);
  const midia = useRef<MediaStream | null>(null), par = useRef<RTCPeerConnection | null>(null), eu = useRef(""), ele = useRef(""), fila = useRef<RTCIceCandidateInit[]>([]), servidores = useRef<RTCIceServer[]>([]), desde = useRef(0), mistura = useRef<AudioContext | null>(null), vivo = useRef(false), gravando = useRef(false), envio = useRef<Promise<unknown>>(Promise.resolve());
  const [estado, setEstado] = useState<"fora" | "entrando" | "esperando" | "ligando" | "ligado" | "caiu">("fora"), [erro, setErro] = useState(""), [som, setSom] = useState(true), [imagem, setImagem] = useState(true), [gravam, setGravam] = useState(false);
  const chefe = !!consulta;

  const falar = useCallback(async (dados: Sinal | null, pedirServidores = false) => {
    const r = await fetch("/api/sinal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ consulta, codigo, dados, desde: desde.current, servidores: pedirServidores }) });
    const j = (await r.json()) as { sinais?: { id: number; dados: Sinal }[]; servidores?: RTCIceServer[]; erro?: string };
    if (!r.ok) throw new Error(j.erro ?? "A chamada não está aberta.");
    if (j.servidores) servidores.current = j.servidores;
    return j.sinais!;
  }, [consulta, codigo]);
  // Um recado por vez, na ordem: se o caminho de rede chegasse antes da oferta, o outro lado o perderia.
  const mandar = useCallback((d: Omit<Sinal, "s">) => {
    const body = JSON.stringify({ consulta, codigo, dados: { ...d, s: eu.current }, desde: Number.MAX_SAFE_INTEGER });
    return (envio.current = envio.current.then(() => fetch("/api/sinal", { method: "POST", headers: { "content-type": "application/json" }, body, signal: AbortSignal.timeout(10000) })).catch(() => undefined));
  }, [consulta, codigo]);

  const novoPar = useCallback(() => {
    par.current?.close(); fila.current = [];
    const p = new RTCPeerConnection({ iceServers: servidores.current });
    midia.current?.getTracks().forEach((t) => p.addTrack(t, midia.current!));
    p.onicecandidate = (e) => { if (e.candidate) void mandar({ t: "gelo", para: ele.current, c: e.candidate.toJSON() }); };
    p.ontrack = (e) => { if (outro.current && outro.current.srcObject !== e.streams[0]) outro.current.srcObject = e.streams[0] ?? null; };
    p.onconnectionstatechange = () => { if (par.current !== p) return; if (p.connectionState === "connected") setEstado("ligado"); if (p.connectionState === "failed" || p.connectionState === "disconnected") setEstado("caiu"); };
    par.current = p; setEstado("ligando");
    return p;
  }, [mandar]);
  const soltarFila = async (p: RTCPeerConnection) => { for (const c of fila.current.splice(0)) await p.addIceCandidate(c).catch(() => undefined); };

  const receber = useCallback(async (d: Sinal) => {
    if (d.t === "oi" || d.t === "ola") {
      if (!chefe) { if (d.t === "oi") await mandar({ t: "ola", para: d.s }); return; }
      if (d.t === "ola" && d.para !== eu.current) return;
      ele.current = d.s;
      const p = novoPar(); await p.setLocalDescription(await p.createOffer());
      await mandar({ t: "oferta", para: d.s, sdp: p.localDescription!.toJSON() });
      if (gravando.current) await mandar({ t: "gravando", v: true }); // quem voltou também precisa saber
      return;
    }
    if (d.t === "gravando") { setGravam(!!d.v); return; }
    if (d.para !== eu.current) return;
    if (d.t === "saiu") { par.current?.close(); if (outro.current) outro.current.srcObject = null; setGravam(false); setEstado("esperando"); return; }
    if (d.t === "oferta" && !chefe) {
      ele.current = d.s;
      const p = novoPar(); await p.setRemoteDescription(d.sdp!); await soltarFila(p); await p.setLocalDescription(await p.createAnswer());
      await mandar({ t: "resposta", para: d.s, sdp: p.localDescription!.toJSON() }); return;
    }
    const p = par.current;
    if (!p || d.s !== ele.current) return;
    if (d.t === "resposta" && p.signalingState === "have-local-offer") { await p.setRemoteDescription(d.sdp!); await soltarFila(p); }
    if (d.t === "gelo" && d.c) { if (p.remoteDescription) await p.addIceCandidate(d.c).catch(() => undefined); else fila.current.push(d.c); }
  }, [chefe, mandar, novoPar]);

  const sair = useCallback(() => {
    if (!vivo.current) return;
    vivo.current = false;
    if (ele.current) void mandar({ t: "saiu", para: ele.current });
    par.current?.close(); par.current = null; midia.current?.getTracks().forEach((t) => t.stop()); midia.current = null; void mistura.current?.close(); mistura.current = null; ele.current = "";
    if (meu.current) meu.current.srcObject = null; if (outro.current) outro.current.srcObject = null;
    setGravam(false); setEstado("fora");
  }, [mandar]);
  useEffect(() => sair, [sair]);

  async function entrar() {
    setErro(""); setEstado("entrando");
    try {
      try { midia.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: { width: { ideal: 1280 } } }); }
      catch { midia.current = await navigator.mediaDevices.getUserMedia({ audio: true }); setImagem(false); }
    } catch { setErro("O navegador não liberou câmera nem microfone. Permita o acesso e tente de novo."); setEstado("fora"); return; }
    try {
      if (meu.current) meu.current.srcObject = midia.current;
      eu.current = crypto.randomUUID(); vivo.current = true; desde.current = 0;
      // Os recados antigos não valem mais: anda até o fim da lista e só então se apresenta.
      for (let l = await falar(null, true); l.length; l = await falar(null)) desde.current = l.at(-1)!.id;
      await mandar({ t: "oi" }); setEstado("esperando");
    } catch (e) { setErro((e as Error).message); midia.current?.getTracks().forEach((t) => t.stop()); vivo.current = false; setEstado("fora"); return; }
    const sessaoAtual = eu.current;
    while (vivo.current && eu.current === sessaoAtual) {
      try { for (const l of await falar(null)) { desde.current = l.id; await receber(l.dados); } setErro(""); } catch { setErro("Sem conexão. Tentando de novo…"); }
      await new Promise((r) => setTimeout(r, par.current?.connectionState === "connected" ? 3000 : 1000));
    }
  }
  const alternar = (tipo: "audio" | "video", ligado: boolean) => { midia.current?.getTracks().filter((t) => t.kind === tipo).forEach((t) => { t.enabled = ligado; }); if (tipo === "audio") setSom(ligado); else setImagem(ligado); };
  function duasVozes() {
    const deLa = outro.current?.srcObject as MediaStream | null;
    if (!deLa?.getAudioTracks().length || !midia.current) return null;
    void mistura.current?.close();
    const c = new AudioContext(), saida = c.createMediaStreamDestination(); mistura.current = c;
    c.createMediaStreamSource(midia.current).connect(saida); c.createMediaStreamSource(deLa).connect(saida);
    return saida.stream;
  }
  const dentro = estado !== "fora" && estado !== "entrando";
  return <div className="chamada">
    <div className="palco"><video ref={outro} autoPlay playsInline /><video ref={meu} autoPlay playsInline muted className="propria" />
      {estado !== "ligado" && <p role="status">{{ fora: "Câmera e microfone só ligam quando você entrar.", entrando: "Entrando…", esperando: chefe ? "Esperando o paciente entrar." : "Esperando o consultório entrar.", ligando: "Ligando…", ligado: "", caiu: "A ligação caiu. Tentando voltar." }[estado]}</p>}</div>
    {gravam && !chefe && <p className="aviso" role="status">Esta consulta está sendo gravada, como você autorizou. Se mudou de ideia, peça para parar.</p>}
    {erro && <p className="aviso erro" role="alert">{erro}</p>}
    <div className="acoes">{!dentro ? <button type="button" className="botao principal" disabled={estado === "entrando"} onClick={() => void entrar()}>Entrar na chamada</button> : <>
      <button type="button" className="botao discreto" aria-pressed={!som} onClick={() => alternar("audio", !som)}>{som ? "Desligar microfone" : "Ligar microfone"}</button>
      <button type="button" className="botao discreto" aria-pressed={!imagem} onClick={() => alternar("video", !imagem)}>{imagem ? "Desligar câmera" : "Ligar câmera"}</button>
      {estado === "caiu" && <button type="button" className="botao discreto" onClick={() => void mandar({ t: "oi" })}>Ligar de novo</button>}
      <button type="button" className="botao" onClick={sair}>Sair</button></>}</div>
    {chefe && dentro && paciente && (podeGravar ? <Gravador paciente={paciente} som={duasVozes} aoMudar={(v) => { gravando.current = v; void mandar({ t: "gravando", v }); }} /> : <p className="suave">Para gravar, registre na ficha o termo de gravação online.</p>)}
  </div>;
}
