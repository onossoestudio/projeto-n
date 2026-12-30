"use client";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PALAVRAS, abreHoje, espacoDe, diaDaAbertura, pecasDe, type DadosAbertura } from "@/nucleo/abertura";

/** `silhueta`: a marca vira uma cor só, para aparecer no fundo claro ou escuro. `placa`: imagem sem transparência. */
type Marca = { src: string; razao: number; silhueta: boolean; placa: boolean };
const SIMBOLO: Marca = { src: "/icone-simbolo.svg", razao: 1, silhueta: true, placa: false };
const CAMADAS = 14, MINIMO = 3600, MAXIMO = 7000;
const calma = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Lê a logo do consultório uma vez só e decide como ela vira volume. Sem logo, ou se ela falhar, vale o símbolo do app. */
async function lerMarca({ logo, funcao }: DadosAbertura): Promise<Marca> {
  if (!logo) return SIMBOLO;
  try {
    const r = await fetch(`${espacoDe(funcao).logo}${logo}`, { signal: AbortSignal.timeout(1500) });
    if (!r.ok) return SIMBOLO;
    const src = URL.createObjectURL(await r.blob()), img = new Image();
    img.src = src; await img.decode();
    const c = document.createElement("canvas"); c.width = c.height = 48;
    const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(img, 0, 0, 48, 48);
    const p = x.getImageData(0, 0, 48, 48).data; let vazio = 0, luz = 0, cheio = 0;
    for (let i = 0; i < p.length; i += 4) if (p[i + 3]! < 40) vazio++; else { cheio++; luz += 0.3 * p[i]! + 0.59 * p[i + 1]! + 0.11 * p[i + 2]!; }
    const placa = vazio < 48 * 48 * 0.05, tom = luz / (cheio || 1), escuro = getComputedStyle(document.documentElement).colorScheme === "dark";
    return { src, razao: img.naturalWidth / img.naturalHeight, placa, silhueta: !placa && (escuro ? tom < 100 : tom > 190) };
  } catch { return SIMBOLO; }
}

/** Guarda o pedido que chegar antes de a abertura estar pronta para ouvir. */
let pendente: (DadosAbertura & { marca: Marca }) | null = null;
/** Chamada ao entrar e na primeira vez do dia. Volta quando a abertura já cobre a tela: só então dá para trocar o que está atrás. */
export async function abrirSistema(d: DadosAbertura) {
  document.cookie = `${espacoDe(d.funcao).biscoito}=${diaDaAbertura(new Date())}; path=/; max-age=172800; samesite=lax`;
  pendente = { ...d, marca: await lerMarca(d) };
  window.dispatchEvent(new Event("abertura"));
  await new Promise((r) => setTimeout(r, 480));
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
  const [cena, setCena] = useState<(DadosAbertura & { marca: Marca }) | null>(null), [saindo, setSaindo] = useState(false), [pressa, setPressa] = useState(false);
  const chegou = !/^\/(app\/)?entrar/.test(usePathname()), inicio = useRef(0), tags = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const ouvir = () => { const p = pendente; if (!p) return; pendente = null; inicio.current = performance.now(); document.documentElement.dataset.abrindo = "sim"; setSaindo(false); setPressa(false); setCena(p); };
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
  useEffect(() => {
    if (!cena || !chegou || saindo) return;
    let vivo = true; const passou = performance.now() - inicio.current, sair = () => { if (vivo) setSaindo(true); };
    if (pressa) { sair(); return; }
    const espera = (ate: number) => new Promise<void>((r) => setTimeout(r, Math.max(0, ate - passou)));
    void Promise.race([Promise.all([aquecer(), espera(calma() ? 900 : MINIMO)]), espera(MAXIMO)]).then(sair);
    return () => { vivo = false; };
  }, [cena, chegou, pressa, saindo]);
  useEffect(() => {
    if (!cena || saindo) return;
    const tecla = (e: KeyboardEvent) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) setPressa(true); };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [cena, saindo]);
  useEffect(() => {
    if (!saindo) return;
    delete document.documentElement.dataset.abrindo;
    const t = setTimeout(() => { setCena((c) => { if (c?.marca.src.startsWith("blob:")) URL.revokeObjectURL(c.marca.src); return null; }); setSaindo(false); }, 900);
    return () => clearTimeout(t);
  }, [saindo]);
  if (!cena) return null;
  // Logo larga tem letra fina: menos espessura, para não borrar o nome.
  const { marca } = cena, passo = marca.razao > 2 ? 0.7 : 1.4, corte = marca.placa ? undefined : `url("${marca.src}")`, forma = { maskImage: corte, WebkitMaskImage: corte };
  return (
    <div className={`abertura${saindo ? " saindo" : ""}`} data-fonte={cena.fonte} role="status" aria-label={`Abrindo ${cena.consultorio}`} onClick={() => setPressa(true)}>
      <div className="abertura-marca" aria-hidden>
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
  const [capa, setCapa] = useState(vence), dados = useRef(d), tocou = useRef(false);
  useEffect(() => { if (!capa || tocou.current) return; tocou.current = true; void abrirSistema(dados.current).finally(() => setCapa(false)); }, [capa]);
  // Aba que passou a noite aberta: toca quando a pessoa volta ao Início, sem nada aberto por cima.
  useEffect(() => {
    const { raiz, biscoito } = espacoDe(dados.current.funcao), voltou = () => {
      if (document.visibilityState !== "visible" || location.pathname !== raiz || document.querySelector("dialog[open], .abertura")) return;
      if (abreHoje(new Date(), document.cookie.split("; ").find((c) => c.startsWith(`${biscoito}=`))?.slice(biscoito.length + 1))) void abrirSistema(dados.current);
    };
    document.addEventListener("visibilitychange", voltou);
    return () => document.removeEventListener("visibilitychange", voltou);
  }, []);
  return capa ? <div className="abertura capa" aria-hidden /> : null;
}
