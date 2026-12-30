"use client";
import { ArrowRight, Plus, Search, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { achar, destinosDe } from "@/nucleo/busca";
import type { Quem } from "@/nucleo/equipe";
import { buscarPacientes, type Achado } from "@/servidor/acoes-busca";
import { Janela } from "./Janela";
export const abrirBusca = () => void window.dispatchEvent(new Event("busca"));
/** Abre com Ctrl K, ou Command K no Mac. Acha paciente, tela ou ação sem tirar a mão do teclado. */
export function Busca({ funcao, restricoes, liberacoes }: Quem) {
  const [aberta, setAberta] = useState(false);
  useEffect(() => {
    const abrir = () => { if (!document.querySelector("dialog[open]")) setAberta(true); };
    const tecla = (e: KeyboardEvent) => { if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) { e.preventDefault(); abrir(); } };
    window.addEventListener("busca", abrir); window.addEventListener("keydown", tecla);
    return () => { window.removeEventListener("busca", abrir); window.removeEventListener("keydown", tecla); };
  }, []);
  return aberta ? <Janela titulo="Buscar" fechar={() => setAberta(false)}><Painel funcao={funcao} restricoes={restricoes} liberacoes={liberacoes} fechar={() => setAberta(false)} /></Janela> : null;
}
type Linha = { chave: string; href: string; nome: string; nota?: string; grupo: string };
function Painel({ funcao, restricoes, liberacoes, fechar }: Quem & { fechar: () => void }) {
  const rotas = useRouter(), base = useId(), [termo, setTermo] = useState(""), [gente, setGente] = useState<{ de: string; l: Achado[] }>({ de: "", l: [] }), [n, setN] = useState(0), lista = useRef<HTMLUListElement>(null);
  const destinos = useMemo(() => destinosDe({ funcao, restricoes, liberacoes }), [funcao, restricoes, liberacoes]), t = termo.trim();
  useEffect(() => {
    if (t.length < 2) return;
    let vale = true;
    const espera = setTimeout(() => void buscarPacientes(t).catch(() => []).then((l) => { if (vale) setGente({ de: t, l }); }), 160);
    return () => { vale = false; clearTimeout(espera); };
  }, [t]);
  const procurando = t.length > 1 && gente.de !== t, pessoas = t.length < 2 ? [] : gente.l;
  const linhas: Linha[] = [...pessoas.map((p) => ({ chave: p.id, href: `/pacientes/${p.id}`, nome: p.nome, nota: p.nota, grupo: "Pacientes" })), ...achar(destinos, t).map((d) => ({ chave: d.href, href: d.href, nome: d.nome, grupo: d.grupo }))];
  const aqui = Math.min(n, Math.max(0, linhas.length - 1)), ir = (l?: Linha) => { if (!l) return; fechar(); rotas.push(l.href); };
  useEffect(() => { lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [aqui]);
  return <div className="busca-rapida"><div className="lupa"><Search size={16} aria-hidden /><input type="search" data-foco autoComplete="off" role="combobox" aria-expanded aria-controls={base} aria-activedescendant={linhas.length ? `${base}-${aqui}` : undefined} aria-label="Paciente, tela ou ação" placeholder="Paciente, tela ou ação" maxLength={80} value={termo}
      onChange={(e) => { setTermo(e.target.value); setN(0); }} onKeyDown={(e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (linhas.length) setN((aqui + (e.key === "ArrowDown" ? 1 : linhas.length - 1)) % linhas.length); }
        // Com a procura em andamento, o Enter espera: abrir a tela errada seria pior.
        else if (e.key === "Enter") { e.preventDefault(); if (!procurando) ir(linhas[aqui]); }
      }} /></div>
    <ul id={base} role="listbox" aria-label="Resultados" ref={lista}>{linhas.map((l, i) => { const I = l.grupo === "Pacientes" ? UserRound : l.grupo === "Fazer" ? Plus : ArrowRight; return [i === 0 || linhas[i - 1]!.grupo !== l.grupo ? <li key={`g-${i}`} role="presentation" className="sobre">{l.grupo}</li> : null,
      <li key={l.chave} id={`${base}-${i}`} role="option" aria-selected={i === aqui} onPointerMove={() => setN(i)} onClick={() => ir(l)}><I size={16} aria-hidden /><span className={l.grupo === "Pacientes" ? "reservado" : undefined}>{l.nome}</span>{l.nota && <small className="suave">{l.nota}</small>}</li>]; })}</ul>
    {!linhas.length && <p className="vazio" role="status">{procurando ? "Procurando…" : "Nada com essa busca."}</p>}</div>;
}
