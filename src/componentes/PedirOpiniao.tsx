"use client";
import { useState } from "react";
import { prepararOpiniao, type Cobranca } from "@/servidor/acoes-conexoes";
import { Janela } from "./Janela";
import { MensagemPronta } from "./MensagemPronta";
/** Mensagem pronta com o link da pesquisa. O app não envia nada sozinho. */
export function PedirOpiniao({ alvo }: { alvo: string }) {
  const [aberta, setAberta] = useState(false), [c, setC] = useState<Cobranca | null>(null);
  return <><button type="button" className="botao discreto" aria-haspopup="dialog" onClick={() => { setC(null); setAberta(true); void prepararOpiniao(alvo).catch((): Cobranca => ({ erro: "Sem conexão. Tente de novo." })).then(setC); }}>Pedir opinião</button>
    {aberta && <Janela titulo="Pedir opinião" sobre="Satisfação" fechar={() => setAberta(false)}>{!c && <p className="suave" role="status">Um instante…</p>}{c?.erro && <p className="aviso erro" role="alert">{c.erro}</p>}
      {c?.texto && <div className="campos"><MensagemPronta texto={c.texto} telefone={c.telefone ?? null} evitar={c.evitar ?? ""} linhas={8} />{c.nota && <p className="suave">{c.nota}</p>}<p className="suave pequeno">O link serve para uma resposta e vale por 14 dias. Abrir de novo cria outro e cancela este.</p></div>}</Janela>}</>;
}
