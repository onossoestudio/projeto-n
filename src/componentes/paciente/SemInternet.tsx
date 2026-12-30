"use client";
import { WifiOff } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { diaCurto } from "@/comum";
const CAIXA = "plano-1", MARCA = "/app/guardado", UM_DIA = 864e5;
type Marca = { versao: string; em: number };
const tem = () => typeof window !== "undefined" && "caches" in window;
export const esquecerPlano = async () => { if (tem()) await caches.delete(CAIXA).catch(() => undefined); };
async function lerMarca(): Promise<Marca | null> {
  if (!tem() || !(await caches.has(CAIXA))) return null;
  const m = await (await caches.open(CAIXA)).match(MARCA); return m ? ((await m.json()) as Marca) : null;
}
/** Baixa tudo antes de trocar: se a rede cair no meio, vale o que já estava guardado. */
async function guardar(versao: string, planos: string[]) {
  const antes = await lerMarca();
  if (antes?.versao === versao && Date.now() - antes.em < UM_DIA) return;
  // Plano retirado ou outra pessoa: o antigo sai na hora, mesmo que o novo não chegue.
  if (antes && antes.versao !== versao) await esquecerPlano();
  if (!planos.length) return;
  const paginas = ["/app/plano", ...planos.map((p) => `/app/plano?ver=${p}`), "/app/compras", "/app/substituicoes"], prontas: [string, Response][] = [], pecas = new Set<string>();
  for (const url of paginas) {
    const r = await fetch(url, { credentials: "same-origin" });
    if (!r.ok || r.redirected) return;
    const html = await r.clone().text();
    // O logo e as fotos dos pratos deste plano.
    for (const [, x] of html.matchAll(/src="(\/api\/app\/(?:logo|arquivo)[\w/?=-]*)"/g)) pecas.add(x!);
    for (const [, x] of html.matchAll(/static\/((?:chunks|css|media)\/[\w./~%()[\]-]+\.(?:js|css|woff2))/g)) pecas.add(`/_next/static/${x}`);
    prontas.push([url, r]);
  }
  for (const url of [...pecas].slice(0, 120)) { const r = await fetch(url).catch(() => null); if (r?.ok) prontas.push([url, r]); }
  await caches.delete(CAIXA);
  const c = await caches.open(CAIXA);
  await Promise.all(prontas.map(([u, r]) => c.put(u, r)));
  // A marca entra por último: sem ela, o que ficou pela metade não é usado.
  await c.put(MARCA, new Response(JSON.stringify({ versao, em: Date.now() } satisfies Marca), { headers: { "content-type": "application/json" } }));
}
/** Só guarda em celular ou tablet: em computador compartilhado, o plano não fica para trás. */
const pessoal = () => matchMedia("(pointer: coarse)").matches || matchMedia("(display-mode: standalone)").matches;
export function SemInternet({ versao, planos }: { versao: string; planos: string[] }) {
  const [em, setEm] = useState<number | null>(null), [fora, setFora] = useState(false), lista = planos.join(), rota = usePathname(), antes = useRef(rota);
  useEffect(() => {
    const raiz = document.documentElement;
    // A tela seguinte só abre por aqui quando a rede respondeu.
    if (antes.current !== rota) { antes.current = rota; delete raiz.dataset.guardado; }
    const ver = (e?: Event) => { if (e?.type === "online") delete raiz.dataset.guardado; const sem = !navigator.onLine || !!raiz.dataset.guardado; setFora(sem); if (sem) void lerMarca().then((m) => setEm(m?.em ?? null)); };
    ver(); window.addEventListener("online", ver); window.addEventListener("offline", ver);
    return () => { window.removeEventListener("online", ver); window.removeEventListener("offline", ver); };
  }, [rota]);
  useEffect(() => {
    if (!tem() || !navigator.onLine || document.documentElement.dataset.guardado || !("serviceWorker" in navigator) || !pessoal()) return;
    const espera = setTimeout(() => void guardar(versao, lista ? lista.split(",") : []).catch(() => undefined), 2400);
    return () => clearTimeout(espera);
  }, [versao, lista]);
  return fora ? <p className="sem-internet" role="status"><WifiOff size={16} aria-hidden /><span>{em ? `Sem internet. Plano e listas guardados em ${diaCurto(new Date(em))}.` : "Sem internet. Confira a conexão."}</span></p> : null;
}
/** Quem chega à entrada não tem acesso aberto: nada do plano fica no aparelho. */
export function Esquecer() { useEffect(() => { void esquecerPlano(); }, []); return null; }
