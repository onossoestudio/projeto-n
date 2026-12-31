"use client";
import { esquecerTudo } from "@/nucleo/rascunho";
import { marcarVistos, naoVistos } from "@/nucleo/sino";
import { useState } from "react";
import { Bell, BookOpen, CalendarDays, Camera, ClipboardPen, Compass, Download, Ellipsis, Eye, EyeOff, Home, ListChecks, LogOut, MessageSquare, MessagesSquare, Moon, Palette, Plug, Search, Settings, Smartphone, Sparkles, Sun, Trash2, Upload, UserRound, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NOME_FUNCAO, iniciaisDe, type Funcao } from "@/comum";
import { permite, type Area, type Quem } from "@/nucleo/equipe";
import { abrirBusca } from "./Busca";
import { conta } from "./cliente-login";
import { SeloGravacao } from "./Gravacao";
import { Suspenso } from "./Janela";
import { abrirAssistente } from "./Orbe";
import { virarTema } from "./virar";

type Item = [href: string, nome: string, Icone: LucideIcon];
const INICIO: Item = ["/", "Início", Home], AGENDA: Item = ["/agenda", "Agenda", CalendarDays], PACIENTES: Item = ["/pacientes", "Pacientes", UserRound], BIBLIOTECA: Item = ["/biblioteca", "Biblioteca", BookOpen], GESTAO: Item = ["/gestao", "Gestão", Wallet];
const DIARIO: Item = ["/diario", "Diário", Camera], MONITOR: Item = ["/monitoramentos", "Monitoramentos", ListChecks], ASSISTENTE: Item = ["/assistente", "Assistente", MessageSquare];
const ITENS: Record<Funcao, Item[]> = {
  nutricionista: [INICIO, AGENDA, PACIENTES, ["/pre-consulta", "Pré-consulta", ClipboardPen], ["/conversas", "Chat", MessagesSquare], DIARIO, MONITOR, BIBLIOTECA, ["/aplicativo", "Aplicativo", Smartphone], ["/personalizacao", "Personalização", Palette], ["/pacientes/importar", "Importar dados", Upload], GESTAO, ASSISTENTE],
  secretaria: [INICIO, AGENDA, PACIENTES, DIARIO, MONITOR, GESTAO, ASSISTENTE],
  estagiaria: [INICIO, AGENDA, PACIENTES, DIARIO, MONITOR, BIBLIOTECA, GESTAO, ASSISTENTE],
};
const AREA_DO_ITEM: Record<string, Area> = { "/diario": "diario", "/monitoramentos": "diario", "/biblioteca": "biblioteca", "/assistente": "assistente" };
/** O item mais específico que combina com a rota. A ficha pertence ao Início, ou a Pacientes, para quem tem esse item. */
function ativo(itens: Item[], rota: string) {
  const achados = itens.filter(([h]) => h !== "/" && (rota === h || rota.startsWith(`${h}/`))).sort((a, b) => b[0].length - a[0].length);
  return achados[0]?.[0] ?? (rota === "/" || rota.startsWith("/pacientes") ? "/" : null);
}
export type Pendencia = { href: string; texto: string };
export function Topo({ funcao, restricoes, liberacoes, consultorio, logo, nome, pendencias, vistos }: Quem & { vistos?: string; consultorio: string; logo: string | null; nome: string; pendencias: Pendencia[] }) {
  const rota = usePathname(), quem = { funcao, restricoes, liberacoes }, itens = ITENS[funcao].filter(([h]) => { const a = h === "/gestao" && funcao === "estagiaria" ? "recebimentos" : AREA_DO_ITEM[h]; return !a || permite(quem, a); }), aqui = ativo(itens, rota), nutri = funcao === "nutricionista";
  const elo = ([href, texto, Icone]: Item) => <Link key={href} href={href} aria-current={href === aqui ? "page" : undefined} title={texto} aria-label={texto}><Icone size={16} aria-hidden /><span>{texto}</span></Link>;
  // Um clique no sino zera o número. Ele volta só quando chega algo novo.
  const eu = `${funcao}|${consultorio}|${nome}`, [visto, setVisto] = useState(vistos), novos = naoVistos(eu, pendencias, visto);
  const olhar = () => { const v = marcarVistos(eu, pendencias); setVisto(v); document.cookie = `sino=${v}; path=/; max-age=2592000; samesite=lax`; };
  return <>
    <header className="cabine">
      <Link href="/" className="marca">{logo ? <img src={`/api/arquivos/${logo}`} alt={consultorio} /> : consultorio}</Link>
      <nav className={itens.length > 6 ? "trilho" : "trilho nomes"} aria-label="Principal">{itens.map(elo)}</nav>
      <div className="lado-direito">
        <SeloGravacao />
        <button type="button" className="icone" aria-label="Buscar" title="Buscar, Ctrl K ou Command K" onClick={abrirBusca}><Search size={20} aria-hidden /></button>
        {nutri && <Link className="botao so-largo so-folga" href="/ajustes/dados"><Download size={16} aria-hidden />Meus dados</Link>}
        {permite(quem, "assistente") && <button type="button" className="icone orbe-mini" aria-label="Abrir assistente" title="Assistente" onClick={abrirAssistente}><Sparkles size={16} aria-hidden /></button>}
        <button type="button" className="icone" aria-label="Esconder nomes e valores" title="Modo privacidade" onClick={esconder}><Eye size={20} aria-hidden className="visto" /><EyeOff size={20} aria-hidden className="oculto" /></button>
        <Suspenso aoAbrir={olhar} rotulo={novos ? `Pendências: ${novos} ${novos === 1 ? "nova" : "novas"}` : "Pendências"} botao={<><Bell size={20} aria-hidden />{novos > 0 && <span className="conta-sino">{novos}</span>}</>}>
          <p className="sobre">Pendências</p>{pendencias.length ? <div className="menu">{pendencias.map((p) => <Link key={p.href + p.texto} href={p.href}>{p.texto}</Link>)}</div> : <p className="suave pequeno">Nada esperando por você.</p>}</Suspenso>
        <Suspenso rotulo="Conta" classe="cracha" botao={<><span className="iniciais" aria-hidden>{iniciaisDe(nome)}</span><span className="so-largo"><b>{nome.split(" ")[0]}</b><small>{NOME_FUNCAO[funcao]}</small></span></>}><MenuConta nutri={nutri} lixeira={permite(quem, "lixeira")} /></Suspenso>
      </div>
    </header>
    {/* No celular cabem cinco embaixo: o resto fica em Mais. */}
    <nav className="menu principal" aria-label="Principal, celular">{itens.slice(0, itens.length > 5 ? 4 : 5).map(elo)}
      {itens.length > 5 && <Suspenso rotulo="Mais" classe={itens.slice(4).some(([h]) => h === aqui) ? "mais atual" : "mais"} botao={<><Ellipsis size={16} aria-hidden /><span>Mais</span></>}><div className="menu">{itens.slice(4).map(elo)}</div></Suspenso>}</nav>
  </>;
}
function trocarTema() {
  const r = document.documentElement;
  const escuro = r.dataset.tema ? r.dataset.tema === "escuro" : matchMedia("(prefers-color-scheme: dark)").matches;
  const novo = escuro ? "claro" : "escuro";
  virarTema(() => { r.dataset.tema = novo; });
  document.cookie = `tema=${novo}; path=/; max-age=31536000; samesite=lax`;
}
function esconder() {
  const r = document.documentElement, liga = r.dataset.privado !== "sim";
  if (liga) r.dataset.privado = "sim"; else delete r.dataset.privado;
  document.cookie = `privado=${liga ? "sim" : ""}; path=/; max-age=${liga ? 31536000 : 0}; samesite=lax`;
}
async function sair() { esquecerTudo(); await conta.signOut(); window.location.assign("/entrar"); }
function MenuConta({ nutri, lixeira }: { nutri: boolean; lixeira: boolean }) {
  return <div className="menu">
    {nutri && <Link href="/ajustes"><UserRound size={16} aria-hidden />Perfil</Link>}
    {nutri && <Link href="/ajustes/ia"><Plug size={16} aria-hidden />Inteligência artificial</Link>}
    <Link href="/equipe"><Users size={16} aria-hidden />Equipe</Link>
    {nutri && <Link href="/ajustes/regras"><Settings size={16} aria-hidden />Ajustes</Link>}
    {nutri && <Link href="/primeiros-passos"><Compass size={16} aria-hidden />Primeiros passos</Link>}
    {lixeira && <Link href="/lixeira"><Trash2 size={16} aria-hidden />Lixeira</Link>}
    <button type="button" onClick={trocarTema}><Sun size={16} aria-hidden className="sol" /><Moon size={16} aria-hidden className="lua" />Claro ou escuro</button>
    <button type="button" onClick={() => void sair()}><LogOut size={16} aria-hidden />Sair</button>
  </div>;
}
