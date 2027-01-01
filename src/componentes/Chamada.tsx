"use client";
import { Circle, Maximize, Mic, MicOff, Minimize, NotebookText, Phone, RotateCw, UserRound, Video, VideoOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Suspenso } from "./Janela";
import { relogio } from "./useGravador";
import { ControlesOnline, useGravacao, type Dono } from "./Gravacao";
type Sinal = { t: "oi" | "ola" | "oferta" | "resposta" | "gelo" | "gravando" | "aparelho" | "saiu"; s: string; para?: string; sdp?: RTCSessionDescriptionInit; c?: RTCIceCandidateInit; v?: boolean; som?: boolean; imagem?: boolean; /** Qual convite: resposta ou caminho de um convite antigo não vale no novo. */ o?: string };
/** Um lado chama, sempre o consultório. Som e imagem vão direto de um aparelho ao outro. */
export function Chamada({ consulta, codigo, paciente, podeGravar }: { consulta?: string; codigo?: string; paciente?: Dono; podeGravar?: boolean }) {
  const meu = useRef<HTMLVideoElement>(null), outro = useRef<HTMLVideoElement>(null);
  const midia = useRef<MediaStream | null>(null), par = useRef<RTCPeerConnection | null>(null), eu = useRef(""), ele = useRef(""), fila = useRef<RTCIceCandidateInit[]>([]), servidores = useRef<RTCIceServer[]>([]), desde = useRef(0), mistura = useRef<{ contexto: AudioContext; saida: MediaStreamAudioDestinationNode; dela?: MediaStreamAudioSourceNode } | null>(null), vivo = useRef(false), gravando = useRef(false), jaGravou = useRef(false), saiuEm = useRef(false), convite = useRef(""), envio = useRef<Promise<unknown>>(Promise.resolve());
  const [estado, setEstado] = useState<"fora" | "entrando" | "esperando" | "ligando" | "ligado" | "caiu">("fora"), [erro, setErro] = useState(""), [som, setSom] = useState(true), [imagem, setImagem] = useState(true), [gravam, setGravam] = useState(false), [dela, setDela] = useState({ som: true, imagem: true }), [cheia, setCheia] = useState(false), [temCamera, setTemCamera] = useState(true);
  const chefe = !!consulta, c = useGravacao(), fita = useRef(c);
  useEffect(() => { fita.current = c; });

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
    return (envio.current = envio.current.then(() => fetch("/api/sinal", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true, signal: AbortSignal.timeout(10000) })).catch(() => undefined));
  }, [consulta, codigo]);

  const novoPar = useCallback(() => {
    par.current?.close(); fila.current = [];
    const de = convite.current, p = new RTCPeerConnection({ iceServers: servidores.current });
    midia.current?.getTracks().forEach((t) => p.addTrack(t, midia.current!));
    p.onicecandidate = (e) => { if (e.candidate) void mandar({ t: "gelo", para: ele.current, o: de, c: e.candidate.toJSON() }); };
    p.ontrack = (e) => { if (outro.current && outro.current.srcObject !== e.streams[0]) outro.current.srcObject = e.streams[0] ?? null;
      // Quem cai e volta chega com um som novo. Ele entra na mesma gravação.
      const m = mistura.current; if (m && e.streams[0]?.getAudioTracks().length) { m.dela?.disconnect(); m.dela = m.contexto.createMediaStreamSource(e.streams[0]); m.dela.connect(m.saida); } };
    p.onconnectionstatechange = () => { if (par.current !== p) return; if (p.connectionState === "connected") setEstado("ligado"); if (p.connectionState === "failed" || p.connectionState === "disconnected") setEstado("caiu"); if (p.connectionState === "failed" && chefe) void convidar.current(); };
    par.current = p; setEstado("ligando");
    return p;
  }, [mandar, chefe]);
  const soltarFila = async (p: RTCPeerConnection) => { for (const c of fila.current.splice(0)) await p.addIceCandidate(c).catch(() => undefined); };

  /** Quem convida é sempre o consultório. Se a ligação cair de vez, ele convida de novo. */
  const convidar = useRef(async () => {});
  useEffect(() => { convidar.current = async () => {
    if (!vivo.current || !ele.current) return;
    convite.current = crypto.randomUUID(); const o = convite.current;
    const p = novoPar(); await p.setLocalDescription(await p.createOffer());
    await mandar({ t: "oferta", para: ele.current, o, sdp: p.localDescription!.toJSON() });
    if (gravando.current) await mandar({ t: "gravando", v: true }); // quem voltou também precisa saber
  }; }, [novoPar, mandar]);

  const receber = useCallback(async (d: Sinal) => {
    if (d.t === "oi" || d.t === "ola") {
      if (!chefe) { if (d.t === "oi") await mandar({ t: "ola", para: d.s }); return; }
      if (d.t === "ola" && d.para !== eu.current) return;
      // Quando os dois entram juntos chegam dois cumprimentos da mesma pessoa. Um convite basta.
      if (ele.current === d.s && par.current && ["new", "connecting"].includes(par.current.connectionState)) return;
      ele.current = d.s; await convidar.current();
      return;
    }
    if (d.t === "aparelho") { if (d.s === ele.current) setDela({ som: d.som !== false, imagem: d.imagem !== false }); return; }
    if (d.t === "gravando") { setGravam(!!d.v); return; }
    if (d.para !== eu.current) return;
    if (d.t === "saiu") { if (d.s !== ele.current) return; par.current?.close(); par.current = null; ele.current = ""; if (outro.current) outro.current.srcObject = null; setGravam(false); setEstado("esperando"); if (gravando.current && fita.current?.g.estado === "gravando") { saiuEm.current = true; fita.current.g.pausar(); } return; }
    if (d.t === "oferta" && !chefe) {
      ele.current = d.s; convite.current = d.o ?? "";
      const p = novoPar(); await p.setRemoteDescription(d.sdp!); await soltarFila(p); await p.setLocalDescription(await p.createAnswer());
      await mandar({ t: "resposta", para: d.s, o: d.o, sdp: p.localDescription!.toJSON() }); return;
    }
    const p = par.current;
    if (!p || d.s !== ele.current || (d.o ?? "") !== convite.current) return;
    if (d.t === "resposta" && p.signalingState === "have-local-offer") { await p.setRemoteDescription(d.sdp!); await soltarFila(p); }
    if (d.t === "gelo" && d.c) { if (p.remoteDescription) await p.addIceCandidate(d.c).catch(() => undefined); else fila.current.push(d.c); }
  }, [chefe, mandar, novoPar]);

  const sair = useCallback(() => {
    if (!vivo.current) return;
    vivo.current = false;
    if (gravando.current) fita.current?.g.parar(); // daqui em diante segue sozinho: guarda, transcreve e resume
    if (ele.current) void mandar({ t: "saiu", para: ele.current });
    par.current?.close(); par.current = null; midia.current?.getTracks().forEach((t) => t.stop()); midia.current = null; void mistura.current?.contexto.close(); mistura.current = null; ele.current = "";
    if (meu.current) meu.current.srcObject = null; if (outro.current) outro.current.srcObject = null;
    setGravam(false); setDela({ som: true, imagem: true }); setEstado("fora");
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, [mandar]);
  useEffect(() => sair, [sair]);
  // O paciente que fecha a aba avisa na hora, para a gravação pausar.
  useEffect(() => { if (chefe) return; window.addEventListener("pagehide", sair); return () => window.removeEventListener("pagehide", sair); }, [chefe, sair]);

  async function entrar() {
    let semCamera = false;
    setErro(""); setEstado("entrando");
    try {
      try { midia.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: { width: { ideal: 1280 } } }); }
      catch { midia.current = await navigator.mediaDevices.getUserMedia({ audio: true }); semCamera = true; }
    } catch { setErro("O navegador não liberou câmera nem microfone. Permita o acesso e tente de novo."); setEstado("fora"); return; }
    try {
      if (meu.current) meu.current.srcObject = midia.current;
      if (chefe && podeGravar) { const contexto = new AudioContext(), saida = contexto.createMediaStreamDestination(); contexto.createMediaStreamSource(midia.current).connect(saida); mistura.current = { contexto, saida }; void contexto.resume(); }
      setSom(true); setImagem(!semCamera); setTemCamera(!semCamera); jaGravou.current = false; saiuEm.current = false;
      eu.current = crypto.randomUUID(); vivo.current = true; desde.current = 0;
      // Os recados antigos não valem mais: anda até o fim da lista e só então se apresenta.
      for (let l = await falar(null, true); l.length; l = await falar(null)) desde.current = l.at(-1)!.id;
      await mandar({ t: "oi" }); setEstado("esperando");
    } catch (e) { setErro((e as Error).message); midia.current?.getTracks().forEach((t) => t.stop()); void mistura.current?.contexto.close(); mistura.current = null; vivo.current = false; setEstado("fora"); return; }
    const sessaoAtual = eu.current;
    while (vivo.current && eu.current === sessaoAtual) {
      try { for (const l of await falar(null)) { desde.current = l.id; await receber(l.dados); } setErro(""); } catch { setErro("Sem conexão. Tentando de novo…"); }
      await new Promise((r) => setTimeout(r, par.current?.connectionState === "connected" ? 3000 : 1000));
    }
  }
  const alternar = (tipo: "audio" | "video", ligado: boolean) => { midia.current?.getTracks().filter((t) => t.kind === tipo).forEach((t) => { t.enabled = ligado; }); if (tipo === "audio") setSom(ligado); else setImagem(ligado); };
  // Com o termo aceito, a gravação começa quando o paciente entra. Parou à mão, não recomeça nesta chamada.
  useEffect(() => {
    const f = fita.current, m = mistura.current;
    if (estado !== "ligado" || !m?.dela || !paciente || !f) return;
    if (!jaGravou.current) jaGravou.current = f.comecarOnline(paciente, m.saida.stream); // recusou porque o áudio anterior está subindo: tenta de novo quando ele acabar
    else if (saiuEm.current) f.g.seguir();
    saiuEm.current = false;
  }, [estado, paciente, c?.etapa]);
  const minha = !!c?.online && c.dono?.id === paciente?.id && c.g.estado !== "parado";
  useEffect(() => { if (!chefe || gravando.current === minha) return; gravando.current = minha; if (vivo.current) void mandar({ t: "gravando", v: minha }); }, [chefe, minha, mandar]);
  const dentro = estado !== "fora" && estado !== "entrando", ligado = estado === "ligado";
  // O outro lado só vê uma tela preta quando a câmera desliga. Por isso cada um avisa o que desligou.
  useEffect(() => { if (ligado) void mandar({ t: "aparelho", para: ele.current, som, imagem }); }, [ligado, som, imagem, mandar]);
  // Durante a chamada, a tela é só dela. A página de trás não rola.
  useEffect(() => { document.documentElement.classList.toggle("em-chamada", dentro); return () => document.documentElement.classList.remove("em-chamada"); }, [dentro]);
  useEffect(() => { const ver = () => setCheia(!!document.fullscreenElement); document.addEventListener("fullscreenchange", ver); return () => document.removeEventListener("fullscreenchange", ver); }, []);
  const nome = chefe ? paciente?.nome ?? "Paciente" : "Nutricionista", g = c?.g, pausada = g?.estado === "pausado";
  const redondo = (rotulo: string, icone: ReactNode, clicar: () => void, classe = "", ligadoAgora?: boolean) => <button type="button" className={`redondo ${classe}`} aria-label={rotulo} title={rotulo} aria-pressed={ligadoAgora} onClick={clicar}>{icone}</button>;
  return <div className={`chamada${dentro ? " dentro" : ""}`}>
    <div className="palco"><video ref={outro} autoPlay playsInline className={ligado && dela.imagem ? "" : "oculto"} />
      {ligado && !dela.imagem && <div className="sem-video"><span aria-hidden>{chefe ? nome.trim()[0]?.toUpperCase() : <UserRound size={48} />}</span><p>{nome} está com a câmera desligada.</p></div>}
      {!ligado && <div className="sem-video"><p role="status">{{ fora: "Câmera e microfone só ligam quando você entrar.", entrando: "Entrando…", esperando: chefe ? "Esperando o paciente entrar." : "Esperando a nutricionista entrar.", ligando: "Ligando…", ligado: "", caiu: "A ligação caiu. Tentando voltar." }[estado]}</p>
        {!dentro && <button type="button" className="botao entrar" disabled={estado === "entrando"} onClick={() => void entrar()}><Video size={16} aria-hidden />Entrar na chamada</button>}</div>}
      <div className={`propria${dentro ? "" : " oculto"}`}><video ref={meu} autoPlay playsInline muted className={imagem ? "" : "oculto"} />{!imagem && <UserRound size={32} aria-hidden />}{!som && <span className="mudinho"><MicOff size={16} aria-label="Seu microfone está desligado" /></span>}</div>
      <div className="chamada-topo">
        {minha && g && <span className="etiqueta" role="status"><i aria-hidden className={pausada ? "" : "vivo"} />{pausada ? "Gravação pausada" : "Gravando"} <span className="numero">{relogio(g.segundos)}</span></span>}
        {gravam && !chefe && <span className="etiqueta" role="status"><i aria-hidden className="vivo" />Consulta em gravação</span>}
        {dentro && minha && g?.mudo && <span className="etiqueta" role="alert">Nenhum som chegando. Confira o microfone.</span>}
        {dentro && erro && <span className="etiqueta" role="alert">{erro}</span>}
      </div>
      {dentro && <div className="chamada-barra">
        <p className="quem">{ligado && !dela.som && <MicOff size={16} aria-label="Microfone desligado" />}<span>{nome}</span></p>
        <div className="botoes">
          {redondo(som ? "Desligar microfone" : "Ligar microfone", som ? <Mic size={20} aria-hidden /> : <MicOff size={20} aria-hidden />, () => alternar("audio", !som), som ? "" : "fora")}
          {temCamera && redondo(imagem ? "Desligar câmera" : "Ligar câmera", imagem ? <Video size={20} aria-hidden /> : <VideoOff size={20} aria-hidden />, () => alternar("video", !imagem), imagem ? "" : "fora")}
          {chefe && podeGravar && (c?.online || c?.etapa || c?.fim || c?.aviso) && <Suspenso botao={<Circle size={20} fill={minha && !pausada ? "currentColor" : "none"} aria-hidden />} rotulo="Gravação" classe="redondo"><div className="gravador"><ControlesOnline /></div></Suspenso>}
          {estado === "caiu" && redondo("Ligar de novo", <RotateCw size={20} aria-hidden />, () => void mandar({ t: "oi" }))}
          {redondo(chefe ? "Encerrar chamada" : "Sair da chamada", <Phone size={24} aria-hidden />, sair, "desligar")}
        </div>
        <div className="botoes lado">
          {chefe && paciente && <a className="redondo" href={`/pacientes/${paciente.id}`} target="_blank" rel="noopener" aria-label="Abrir a ficha em outra aba" title="Abrir a ficha em outra aba"><NotebookText size={20} aria-hidden /></a>}
          <span className="so-grande">{redondo(cheia ? "Sair da tela cheia" : "Tela cheia", cheia ? <Minimize size={20} aria-hidden /> : <Maximize size={20} aria-hidden />, () => void (cheia ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined))}</span>
        </div>
      </div>}
    </div>
    {!dentro && erro && <p className="aviso erro" role="alert">{erro}</p>}
    {!dentro && chefe && podeGravar && (c?.online || c?.etapa || c?.fim || c?.aviso ? <div className="gravador"><ControlesOnline /></div> : <p className="suave pequeno">A gravação começa sozinha quando o paciente entrar. Ao encerrar, o app transcreve e cria o resumo.</p>)}
  </div>;
}
