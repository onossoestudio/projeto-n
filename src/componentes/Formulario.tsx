"use client";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Estado } from "@/servidor/acao";
import { apagar, encostar, guardar, ler, resumir } from "@/nucleo/rascunho";
import { CamposDoFormulario, aplicar, fotografar, guardavel, type Foto, type Registro } from "./campos-guardados";
import { avisar, useJanela, useTituloDaJanela } from "./Janela";
import { aqui, tituloDaTela, useCaminho } from "./Rascunhos";

type Props = {
  id?: string;
  acao: (e: Estado, f: FormData) => Promise<Estado>;
  botao: string;
  icone?: ReactNode;
  children?: ReactNode;
  className?: string;
  tipo?: "principal" | "discreto";
  confirmar?: string;
  /** Esvazia os campos depois de dar certo. */
  limpar?: boolean;
  aoConcluir?: () => void;
  /** Para o que não pode ficar no aparelho, como chave e endereço secreto. */
  semRascunho?: boolean;
};

const FALHOU = "Não deu para salvar agora. O que você preencheu continua aqui: confira a conexão e tente de novo.";
/** Quais campos escondidos dizem de quem é o formulário. */
const DE_QUEM = ["id", "paciente", "campo", "tipo", "alvo", "comeco", "chave", "que", "consulta"];

/**
 * Formulário com erro no lugar certo. Ação delicada pede um segundo toque. Dentro de uma janela, fecha ao dar certo.
 * O que a pessoa preenche fica guardado no aparelho até salvar ou cancelar, e volta se a página cair.
 */
export function Formulario({ id, acao, botao, icone, children, className, tipo = "principal", confirmar, limpar, aoConcluir, semRascunho }: Props) {
  const janela = useTituloDaJanela(), caminho = useCaminho(), lugar = useRef(""), sujo = useRef(false), aplicando = useRef(false), base = useRef<Foto | null>(null), campos = useRef(new Map<string, { ler: () => unknown; por: (v: unknown) => void }>());
  const [retomado, setRetomado] = useState(false), agora = useRef({ janela, caminho }); agora.current = { janela, caminho };
  const pronto = () => { sujo.current = false; setRetomado(false); if (lugar.current) apagar(lugar.current); };
  const [estado, enviar, enviando] = useActionState(async (e: Estado, f: FormData): Promise<Estado> => {
    try { return await acao(e, f); }
    catch (x) {
      // Ir para outra tela também é dar certo.
      if (String((x as { digest?: string })?.digest ?? "").startsWith("NEXT_")) { pronto(); throw x; }
      return { erro: FALHOU };
    }
  }, {});
  const [pedindo, setPedindo] = useState(false);
  const form = useRef<HTMLFormElement>(null), fechar = useJanela(), pe = !!fechar && tipo === "principal" && !confirmar;
  const montar = (f: HTMLFormElement) => () => { const foto = fotografar(f, campos.current); return JSON.stringify(foto) === JSON.stringify(base.current) ? null : { valor: foto, caminho: aqui(), titulo: agora.current.janela ?? tituloDaTela(), ponto: agora.current.caminho }; };
  const registro = useMemo<Registro>(() => ({
    entrar: (nome, c) => { campos.current.set(nome, c); if (base.current && !(nome in base.current.estado)) base.current.estado[nome] = c.ler(); return () => void campos.current.delete(nome); },
    mexeu: () => { const f = form.current; if (f && lugar.current && !aplicando.current) { sujo.current = true; guardar(lugar.current, montar(f)); } },
  }), []);
  async function preencher(foto: Foto) { const f = form.current; if (!f) return; aplicando.current = true; try { await aplicar(f, foto, campos.current); } finally { aplicando.current = false; } }
  useEffect(() => {
    const f = form.current; if (!f || semRascunho) return;
    let vivo = true;
    const quem = [...f.querySelectorAll<HTMLInputElement>("input[type=hidden]:not([data-livre])")].filter((x) => DE_QUEM.includes(x.name)).map((x) => `${x.name}=${x.value}`).join("&");
    const nome = resumir(["form", location.pathname, agora.current.janela ?? "", botao, id ?? "", quem].join("|")); lugar.current = nome; base.current = fotografar(f, campos.current);
    // No documento, e não no formulário: alguns campos ficam em outro lugar da tela.
    const ouvir = (e: Event) => { const c = e.target as Element; if (guardavel(c) && c.form === f) registro.mexeu(); };
    document.addEventListener("input", ouvir); document.addEventListener("change", ouvir);
    void ler<Foto>(nome).then(async (g) => { if (!vivo || !g || sujo.current) return; sujo.current = true; await preencher(g.valor); if (!vivo) return; setRetomado(true); registro.mexeu(); });
    return () => { vivo = false; document.removeEventListener("input", ouvir); document.removeEventListener("change", ouvir); if (sujo.current) encostar(nome); lugar.current = ""; };
    // Um formulário é o mesmo do começo ao fim: a identidade dele não muda no meio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function descartar() { const b = base.current; pronto(); if (b) void preencher(b); }
  useEffect(() => {
    if (!estado.ok) return;
    pronto();
    if (limpar) form.current?.reset();
    // O que acabou de ser salvo passa a ser o ponto de partida.
    const f = form.current; if (f) setTimeout(() => { if (!sujo.current) base.current = fotografar(f, campos.current); }, 0);
    aoConcluir?.();
    // Link e texto só aparecem uma vez: com eles, a janela continua aberta.
    if (fechar && !estado.link && !estado.texto) { avisar(estado.ok); fechar(); }
    // Só quando chega uma resposta nova, não a cada desenho da tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);
  // Envio manual: com erro, o que a pessoa digitou continua nos campos.
  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    setPedindo(false);
    startTransition(() => enviar(campos));
  }
  return (
    <form id={id} ref={form} action={enviar} className={className} onSubmit={aoEnviar} onClick={(e) => { if ((e.target as Element).closest("[data-descarta]")) pronto(); }}>
      {retomado && <p className="aviso retomado" role="status">Continuando de onde você parou.<button type="button" className="texto" onClick={descartar}>Descartar</button></p>}
      <CamposDoFormulario.Provider value={registro}>{children}</CamposDoFormulario.Provider>
      {estado.erro && <p className="aviso erro" role="alert">{estado.erro}</p>}
      {estado.conferir && <><input type="hidden" name="vistos" value={estado.conferir} /><label className="campo">Motivo para manter<textarea name="motivo" required minLength={5} maxLength={1000} /><small>Fica no histórico com seu nome e a data. Exemplo: o rótulo desta marca não tem leite.</small></label></>}
      {estado.ok && <p className="aviso" role="status">{estado.ok}</p>}
      {estado.texto && <div className="folha quebra">{estado.texto}</div>}
      {estado.link && <CopiarLink link={estado.link} />}
      {confirmar && !pedindo ? (
        <button type="button" className={`botao ${tipo}`} onClick={() => setPedindo(true)}>{icone}{botao}</button>
      ) : (
        <span className={pe ? "acoes pe" : "acoes"}>
          {pe && <button type="button" className="botao discreto" data-descarta onClick={fechar}>Cancelar</button>}
          <button className={`botao ${tipo}`} disabled={enviando}>{icone}{enviando ? "Um instante…" : (confirmar ?? botao)}</button>
          {confirmar && <button type="button" className="botao discreto" onClick={() => setPedindo(false)}>Voltar</button>}
        </span>
      )}
    </form>
  );
}

export function CopiarLink({ link }: { link: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="copiar">
      <input readOnly value={link} aria-label="Link ou chave" onFocus={(e) => e.target.select()} />
      <button type="button" className="botao discreto" onClick={async () => { await navigator.clipboard.writeText(link); setCopiado(true); }}>
        {copiado ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}
