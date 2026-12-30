"use client";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Estado } from "@/servidor/acao";
import { avisar, useJanela } from "./Janela";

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
};

/** Formulário com erro no lugar certo. Ação delicada pede um segundo toque. Dentro de uma janela, fecha ao dar certo. */
export function Formulario({ id, acao, botao, icone, children, className, tipo = "principal", confirmar, limpar, aoConcluir }: Props) {
  const [estado, enviar, enviando] = useActionState(acao, {});
  const [pedindo, setPedindo] = useState(false);
  const form = useRef<HTMLFormElement>(null), fechar = useJanela(), pe = !!fechar && tipo === "principal" && !confirmar;
  useEffect(() => {
    if (!estado.ok) return;
    if (limpar) form.current?.reset();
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
    <form id={id} ref={form} action={enviar} className={className} onSubmit={aoEnviar}>
      {children}
      {estado.erro && <p className="aviso erro" role="alert">{estado.erro}</p>}
      {estado.conferir && <><input type="hidden" name="vistos" value={estado.conferir} /><label className="campo">Motivo para manter<textarea name="motivo" required minLength={5} maxLength={1000} /><small>Fica no histórico com seu nome e a data. Exemplo: o rótulo desta marca não tem leite.</small></label></>}
      {estado.ok && <p className="aviso" role="status">{estado.ok}</p>}
      {estado.texto && <div className="folha quebra">{estado.texto}</div>}
      {estado.link && <CopiarLink link={estado.link} />}
      {confirmar && !pedindo ? (
        <button type="button" className={`botao ${tipo}`} onClick={() => setPedindo(true)}>{icone}{botao}</button>
      ) : (
        <span className={pe ? "acoes pe" : "acoes"}>
          {pe && <button type="button" className="botao discreto" onClick={fechar}>Cancelar</button>}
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
