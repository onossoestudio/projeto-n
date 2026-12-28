"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { salvarItem } from "@/servidor/itens";

const hora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

/**
 * Salva sozinho, um pedido por vez. Sem conexão, guarda nesta aba e tenta de novo.
 * Conflito com outra pessoa interrompe o salvamento e nada é sobrescrito.
 */
export function useSalvar<T>(tabela: string, id: string, inicial: T, versao: string, ligado = true) {
  const [valor, definir] = useState(inicial);
  const [situacao, setSituacao] = useState<{ tipo: "salvo" | "mudou" | "salvando" | "erro" | "conflito"; texto: string }>({ tipo: "salvo", texto: "" });
  const [calculado, setCalculado] = useState<unknown>();
  const [copia, setCopia] = useState<T | null>(null);
  const atual = useRef(inicial), visto = useRef(versao), sujo = useRef(false), ocupado = useRef(false), parado = useRef(false);
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined);
  const chave = `rascunho:${tabela}:${id}`;

  const enviar = useCallback(async () => {
    clearTimeout(relogio.current);
    if (ocupado.current || parado.current || !sujo.current) return;
    ocupado.current = true; sujo.current = false;
    setSituacao({ tipo: "salvando", texto: "Salvando…" });
    try {
      const r = await salvarItem(tabela, id, atual.current, visto.current);
      if (r.visto) {
        visto.current = r.visto;
        if (r.calculado !== undefined) setCalculado(r.calculado);
        if (!sujo.current) { sessionStorage.removeItem(chave); setSituacao({ tipo: "salvo", texto: `Salvo às ${hora()}` }); }
      } else {
        parado.current = !!r.conflito; sujo.current = !r.conflito ? true : false;
        setSituacao({ tipo: r.conflito ? "conflito" : "erro", texto: r.erro ?? "Não foi possível salvar." });
        ocupado.current = false;
        return;
      }
    } catch {
      sujo.current = true;
      setSituacao({ tipo: "erro", texto: "Sem conexão. O texto está guardado nesta aba e será salvo quando a conexão voltar." });
      relogio.current = setTimeout(() => void enviar(), 5000);
      ocupado.current = false;
      return;
    }
    ocupado.current = false;
    if (sujo.current) void enviar();
  }, [tabela, id, chave]);

  const mudar = useCallback((novo: T | ((v: T) => T)) => {
    if (!ligado || parado.current) return;
    const v = typeof novo === "function" ? (novo as (v: T) => T)(atual.current) : novo;
    atual.current = v; sujo.current = true; definir(v);
    try { sessionStorage.setItem(chave, JSON.stringify({ versao: visto.current, valor: v })); } catch { /* sem espaço: segue só na memória */ }
    setSituacao({ tipo: "mudou", texto: "Alterações por salvar" });
    clearTimeout(relogio.current);
    relogio.current = setTimeout(() => void enviar(), 900);
  }, [ligado, chave, enviar]);

  useEffect(() => {
    if (!ligado) return;
    try {
      const g = JSON.parse(sessionStorage.getItem(chave) ?? "null") as { valor: T } | null;
      if (g && JSON.stringify(g.valor) !== JSON.stringify(inicial)) setCopia(g.valor); else sessionStorage.removeItem(chave);
    } catch { sessionStorage.removeItem(chave); }
    const aviso = (e: BeforeUnloadEvent) => { if (sujo.current || ocupado.current) e.preventDefault(); };
    window.addEventListener("beforeunload", aviso);
    return () => { window.removeEventListener("beforeunload", aviso); if (sujo.current) void enviar(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  const recuperar = (usar: boolean) => { if (usar && copia) mudar(copia); else sessionStorage.removeItem(chave); setCopia(null); };
  return { valor, mudar, situacao, enviar, calculado, copia, recuperar };
}
type S = ReturnType<typeof useSalvar>;
export function Salvamento({ s }: { s: Pick<S, "situacao" | "copia" | "recuperar"> }) {
  return (
    <>
      {s.copia !== null && s.copia !== undefined && (
        <div className="aviso" role="alert">Há um texto desta aba que não chegou a ser salvo. <span className="acoes">
          <button type="button" className="botao discreto" onClick={() => s.recuperar(true)}>Recuperar</button>
          <button type="button" className="botao discreto" onClick={() => s.recuperar(false)}>Descartar</button></span></div>
      )}
      <p className={s.situacao.tipo === "erro" || s.situacao.tipo === "conflito" ? "salvamento forte" : "salvamento"} role="status">{s.situacao.texto || "Salva sozinho"}</p>
    </>
  );
}
