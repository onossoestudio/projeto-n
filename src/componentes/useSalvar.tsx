"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { apagar, encostar, guardar, ler, resumir } from "@/nucleo/rascunho";
import { salvarItem } from "@/servidor/itens";
import { aqui, tituloDaTela } from "./Rascunhos";

const hora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

const COM_TABELA = ["plano", "receita", "grupo_equivalente"];

/**
 * Salva sozinho, um pedido por vez. Sem conexão, guarda no aparelho e tenta de novo. Se a página fechar antes, retoma ao voltar.
 * Conflito com outra pessoa interrompe o salvamento e nada é sobrescrito.
 */
export function useSalvar<T>(tabela: string, id: string, inicial: T, versao: string, ligado = true) {
  const [valor, definir] = useState(inicial);
  const [situacao, setSituacao] = useState<{ tipo: "salvo" | "mudou" | "salvando" | "erro" | "conflito"; texto: string }>({ tipo: "salvo", texto: "" });
  const [calculado, setCalculado] = useState<unknown>();
  const [copia, setCopia] = useState<T | null>(null);
  const atual = useRef(inicial), visto = useRef(versao), sujo = useRef(false), ocupado = useRef(false), parado = useRef(false);
  const relogio = useRef<ReturnType<typeof setTimeout>>(undefined);
  const chave = resumir(`item|${tabela}|${id}`);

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
        if (!sujo.current) { apagar(chave); setSituacao({ tipo: "salvo", texto: `Salvo às ${hora()}` }); }
      } else {
        parado.current = !!r.conflito; sujo.current = !r.conflito ? true : false;
        setSituacao({ tipo: r.conflito ? "conflito" : "erro", texto: r.erro ?? "Não foi possível salvar." });
        ocupado.current = false;
        return;
      }
    } catch {
      sujo.current = true;
      setSituacao({ tipo: "erro", texto: "Sem conexão. Está tudo guardado neste aparelho e será salvo quando a conexão voltar." });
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
    guardar(chave, () => ({ valor: { versao: visto.current, valor: atual.current }, caminho: aqui(), titulo: tituloDaTela(), ponto: null }));
    setSituacao({ tipo: "mudou", texto: "Alterações por salvar" });
    clearTimeout(relogio.current);
    relogio.current = setTimeout(() => void enviar(), 900);
  }, [ligado, chave, enviar]);

  useEffect(() => {
    if (!ligado) return;
    let vivo = true;
    void ler<{ versao: string; valor: T }>(chave).then(async (g) => {
      if (!vivo || !g || sujo.current) return;
      const { versao: de, valor: v } = g.valor;
      if (JSON.stringify(v) === JSON.stringify(atual.current)) return apagar(chave);
      // Alguém mudou depois: a pessoa decide. Sem mudança no meio, continua de onde parou.
      if (de !== visto.current) return setCopia(v);
      if (!COM_TABELA.includes(tabela)) return mudar(v);
      // Estas telas dependem dos alimentos que vêm do servidor: salva primeiro e abre de novo já com tudo.
      const r = await salvarItem(tabela, id, v, de).catch(() => null);
      if (r?.visto) { apagar(chave); location.reload(); } else if (vivo) setCopia(v);
    });
    const voltou = () => void enviar();
    window.addEventListener("online", voltou);
    const aviso = (e: BeforeUnloadEvent) => { if (sujo.current || ocupado.current) e.preventDefault(); };
    window.addEventListener("beforeunload", aviso);
    return () => { vivo = false; window.removeEventListener("online", voltou); window.removeEventListener("beforeunload", aviso); if (sujo.current) { encostar(chave); void enviar(); } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  const recuperar = (usar: boolean) => { if (usar && copia) mudar(copia); else apagar(chave); setCopia(null); };
  return { valor, mudar, situacao, enviar, calculado, copia, recuperar };
}
type S = ReturnType<typeof useSalvar>;
export function Salvamento({ s }: { s: Pick<S, "situacao" | "copia" | "recuperar"> }) {
  return (
    <>
      {s.copia !== null && s.copia !== undefined && (
        <div className="aviso" role="alert">O que você escreveu antes não chegou a ser salvo, e este item mudou depois. Quer usar o seu texto? <span className="acoes">
          <button type="button" className="botao discreto" onClick={() => s.recuperar(true)}>Recuperar</button>
          <button type="button" className="botao discreto" onClick={() => s.recuperar(false)}>Descartar</button></span></div>
      )}
      <p className={s.situacao.tipo === "erro" || s.situacao.tipo === "conflito" ? "salvamento forte" : "salvamento"} role="status">{s.situacao.texto || "Salva sozinho"}</p>
    </>
  );
}
