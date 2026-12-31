"use client";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PALAVRAS, abreHoje, espacoDe, diaDaAbertura, partesDaLogo, pecasDe, type DadosAbertura } from "@/nucleo/abertura";

/** `silhueta`: a marca vira uma cor só, para aparecer no fundo claro ou escuro. `placa`: imagem sem transparência. */
type Marca = { src: string; razao: number; silhueta: boolean; placa: boolean };
const SIMBOLO: Marca = { src: "/icone-simbolo.svg", razao: 1, silhueta: true, placa: false };
const HORIZONTAL: Marca = { src: "/icone-horizontal.png", razao: 1488 / 384, silhueta: true, placa: false };
/** `PAUSA`: tempo com tudo no lugar, depois que a última palavra chega. `ESPERA`: o máximo que o carregamento das telas segura a saída. */
const CAMADAS = 14, MINIMO = 3600, PAUSA = 2400, ESPERA = 7000;
/** A versão reduzida é só do celular. Tablet e computador abrem com a logo inteira. */
const celular = () => matchMedia("(max-width: 719px)").matches;

/** Lê a logo do consultório uma vez só, tira a sobra em volta e decide como ela vira volume. Sem logo, ou se ela falhar, vale a do app. */
async function lerMarca({ logo, funcao }: DadosAbertura): Promise<Marca> {
  const pequena = celular(), padrao = pequena ? SIMBOLO : HORIZONTAL;
  if (!logo) return padrao;
  let bruta = "";
  try {
    const r = await fetch(`${espacoDe(funcao).logo}${logo}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return padrao;
    bruta = URL.createObjectURL(await r.blob()); const img = new Image();
    img.src = bruta; await img.decode();
    const razao = img.naturalWidth / img.naturalHeight, c = document.createElement("canvas"), alt = c.height = 96, larg = c.width = Math.max(1, Math.min(960, Math.round(96 * razao)));
    const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(img, 0, 0, larg, alt);
    const p = x.getImageData(0, 0, larg, alt).data; let vazio = 0, luz = 0, cheio = 0;
    for (let i = 0; i < p.length; i += 4) if (p[i + 3]! < 40) vazio++; else { cheio++; luz += 0.3 * p[i]! + 0.59 * p[i + 1]! + 0.11 * p[i + 2]!; }
    const placa = vazio < larg * alt * 0.05, tom = luz / (cheio || 1), escuro = getComputedStyle(document.documentElement).colorScheme === "dark";
    const partes = placa ? null : partesDaLogo((a, b) => p[(b * larg + a) * 4 + 3]! >= 40, larg, alt), corte = partes && ((pequena && partes.simbolo) || partes.toda);
    const marca = { src: bruta, razao, placa, silhueta: !placa && (escuro ? tom < 100 : tom > 190) };
    if (!corte) return marca;
    // Recorta da imagem original, com uma folga de um ponto, para não perder nitidez.
    const ex = img.naturalWidth / larg, ey = img.naturalHeight / alt, w = (corte.w + 2) * ex, h = (corte.h + 2) * ey, f = document.createElement("canvas");
    f.height = Math.round(Math.min(640, Math.max(320, h))); f.width = Math.round((f.height * w) / h);
    f.getContext("2d")!.drawImage(img, (corte.x - 1) * ex, (corte.y - 1) * ey, w, h, 0, 0, f.width, f.height);
    const limpa = await new Promise<Blob | null>((ok) => f.toBlob(ok)); if (!limpa) return marca;
    URL.revokeObjectURL(bruta);
    return { ...marca, src: URL.createObjectURL(limpa), razao: w / h };
  } catch { if (bruta) URL.revokeObjectURL(bruta); return padrao; }
}

const pausa = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** Aba escondida não toca nada: a abertura espera a pessoa olhar. */
const naTela = () => new Promise<void>((r) => {
  if (document.visibilityState === "visible") return r();
  const v = () => { if (document.visibilityState === "visible") { document.removeEventListener("visibilitychange", v); r(); } };
  document.addEventListener("visibilitychange", v);
});
/** Guarda o pedido que chegar antes de a abertura estar pronta para ouvir. */
let pendente: (DadosAbertura & { marca: Marca }) | null = null;
/** Vale do pedido até o fim da saída. O dia só é dado como visto no fim: quem recarrega no meio vê a abertura inteira de novo. */
let tocando = false;
/** Chamada ao entrar e na primeira vez do dia. Volta quando a abertura já cobre a tela: só então dá para trocar o que está atrás. */
export async function abrirSistema(d: DadosAbertura) {
  if (tocando) return;
  tocando = true;
  const marca = await lerMarca(d);
  await naTela();
  pendente = { ...d, marca };
  window.dispatchEvent(new Event("abertura"));
  await pausa(480);
}

/** Visita as telas do menu por trás da abertura: acorda o servidor e guarda o código delas. O conteúdo das telas é descartado. */
async function aquecer() {
  const telas = [...new Set([...document.querySelectorAll<HTMLAnchorElement>(".trilho a, .pac-nav a")].map((a) => a.pathname))].filter((h) => h !== location.pathname), vistas = new Set<string>();
  const seguinte = async (): Promise<void> => {
    const t = telas.shift(); if (!t) return;
    try {
      const novas = pecasDe(await (await fetch(t, { priority: "low", signal: AbortSignal.timeout(6000) })).text()).filter((p) => !vistas.has(p));
      novas.forEach((p) => vistas.add(p)); await Promise.all(novas.map((p) => fetch(p, { priority: "low" })));
    } catch { /* A tela carrega do jeito normal quando for aberta. */ }
    return seguinte();
  };
  await Promise.all([seguinte(), seguinte(), seguinte()]);
}

export function Abertura() {
  const [cena, setCena] = useState<(DadosAbertura & { marca: Marca }) | null>(null), [saindo, setSaindo] = useState(false);
  const chegou = !/^\/(app\/)?entrar/.test(usePathname()), inicio = useRef(0), palco = useRef<HTMLDivElement>(null), tags = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const ouvir = () => { const p = pendente; if (!p) return; pendente = null; inicio.current = performance.now(); document.documentElement.dataset.abrindo = "sim"; setSaindo(false); setCena(p); };
    window.addEventListener("abertura", ouvir); ouvir();
    return () => window.removeEventListener("abertura", ouvir);
  }, []);
  // As palavras surgem em onda, das mais próximas da marca para as mais distantes. Depois flutuam juntas, da esquerda para a direita.
  useLayoutEffect(() => {
    const l = tags.current; if (!cena || !l) return;
    const meio = l.offsetWidth / 2;
    for (const t of l.children as HTMLCollectionOf<HTMLElement>) {
      const longe = Math.hypot(t.offsetLeft + t.offsetWidth / 2 - meio, (t.offsetTop + 120) * 1.4) - 160;
      t.style.animationDelay = `${Math.round(900 + Math.max(0, longe) * 1.6)}ms, ${-Math.round(6000 - (t.offsetLeft / l.offsetWidth) * 3000)}ms`;
    }
  }, [cena]);
  // Se a tela não chegar, vai pelo caminho comum: a pessoa nunca fica presa aqui.
  useEffect(() => {
    if (!cena || chegou) return;
    const t = setTimeout(() => window.location.assign(espacoDe(cena.funcao).raiz), 9000);
    return () => clearTimeout(t);
  }, [cena, chegou]);
  // Só sai com a animação inteira na tela: espera a última palavra chegar, e não o relógio. Não há como pular.
  useEffect(() => {
    if (!cena || !chegou || saindo) return;
    let vivo = true;
    void (async () => {
      const telas = Promise.race([aquecer(), pausa(ESPERA)]), chegam = (palco.current?.getAnimations({ subtree: true }) ?? []).filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime));
      await Promise.all(chegam.map((a) => a.finished.catch(() => null)));
      await Promise.all([telas, pausa(PAUSA), pausa(Math.max(0, MINIMO - (performance.now() - inicio.current)))]);
      await naTela();
      if (vivo) setSaindo(true);
    })();
    return () => { vivo = false; };
  }, [cena, chegou, saindo]);
  // Trocou de aba no meio: para onde está e continua na volta. Tecla não mexe na tela que está atrás.
  useEffect(() => {
    if (!cena) return;
    const olhar = () => palco.current?.getAnimations({ subtree: true }).forEach((a) => { if (document.visibilityState === "hidden") a.pause(); else if (a.playState === "paused") a.play(); });
    const tecla = (e: KeyboardEvent) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); } };
    document.addEventListener("visibilitychange", olhar); document.addEventListener("keydown", tecla, true);
    return () => { document.removeEventListener("visibilitychange", olhar); document.removeEventListener("keydown", tecla, true); };
  }, [cena]);
  useEffect(() => {
    if (!saindo) return;
    delete document.documentElement.dataset.abrindo;
    if (cena) document.cookie = `${espacoDe(cena.funcao).biscoito}=${diaDaAbertura(new Date())}; path=/; max-age=172800; samesite=lax`;
    const t = setTimeout(() => { setCena((c) => { if (c?.marca.src.startsWith("blob:")) URL.revokeObjectURL(c.marca.src); return null; }); setSaindo(false); tocando = false; }, 900);
    return () => clearTimeout(t);
  }, [saindo, cena]);
  if (!cena) return null;
  // Logo larga tem letra fina: menos espessura, para não borrar o nome.
  const { marca } = cena, passo = marca.razao > 2 ? 0.7 : 1.4, corte = marca.placa ? undefined : `url("${marca.src}")`, forma = { maskImage: corte, WebkitMaskImage: corte };
  return (
    <div ref={palco} className={`abertura${saindo ? " saindo" : ""}`} data-fonte={cena.fonte} role="status" aria-label={`Abrindo ${cena.consultorio}`}>
      <div className={`abertura-marca${marca.razao > 2 ? " larga" : ""}`} aria-hidden>
        <div className={`abertura-cena${marca.placa ? " placa" : ""}`} style={{ aspectRatio: String(marca.razao) }}>
          <div className="abertura-giro"><div className="abertura-solido">
            {Array.from({ length: CAMADAS }, (_, i) => <i key={i} style={{ ...forma, transform: `translateZ(${((i - CAMADAS / 2) * passo).toFixed(1)}px)` }} />)}
            <span className="frente" style={{ transform: `translateZ(${(CAMADAS / 2) * passo}px)` }}>
              {marca.silhueta ? <b style={forma} /> : <img src={marca.src} alt="" />}<em style={forma} />
            </span>
          </div></div>
        </div>
        <div className="abertura-sombra" />
      </div>
      <ul className="abertura-tags" ref={tags} aria-hidden>{PALAVRAS[cena.funcao].map((p) => <li key={p}>{p}</li>)}</ul>
    </div>
  );
}

/** Abertura do dia, para quem já estava com a sessão aberta. O servidor manda a capa pronta, e o Início não pisca antes dela. */
export function AberturaDoDia({ vence, ...d }: DadosAbertura & { vence: boolean }) {
  // Só vale o que veio ao abrir a página: atualizar dados no meio do trabalho não dispara nada.
  const [capa, setCapa] = useState(vence), dados = useRef(d), tocou = useRef(false), cobre = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!capa || tocou.current) return; tocou.current = true;
    // Quem acabou de entrar já está vendo a abertura: a capa não pede outra.
    if (tocando) return setCapa(false);
    if (cobre.current) cobre.current.style.animation = "none"; void abrirSistema(dados.current).finally(() => setCapa(false)); }, [capa]);
  // Aba que passou a noite aberta: toca quando a pessoa volta ao Início, sem nada aberto por cima.
  useEffect(() => {
    const { raiz, biscoito } = espacoDe(dados.current.funcao), voltou = () => {
      if (tocando || document.visibilityState !== "visible" || location.pathname !== raiz || document.querySelector("dialog[open], .abertura")) return;
      if (abreHoje(new Date(), document.cookie.split("; ").find((c) => c.startsWith(`${biscoito}=`))?.slice(biscoito.length + 1))) void abrirSistema(dados.current);
    };
    document.addEventListener("visibilitychange", voltou);
    return () => document.removeEventListener("visibilitychange", voltou);
  }, []);
  return capa ? <div ref={cobre} className="abertura capa" aria-hidden /> : null;
}
