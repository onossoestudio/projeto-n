"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { prepararCobranca, type Cobranca } from "@/servidor/acoes-conexoes";
import { apagarComprovante, guardarComprovante, marcarCobranca } from "@/servidor/acoes-gestao";
import { EnviarArquivo } from "./EnviarArquivo";
import { Formulario } from "./Formulario";
import { Janela, avisar, useJanela } from "./Janela";
import { MensagemPronta } from "./MensagemPronta";

/** O aviso sai daqui porque, ao marcar, a linha some da lista e leva a janela junto. */
const marcar: typeof marcarCobranca = async (e, f) => { const r = await marcarCobranca(e, f); if (r.ok) avisar(r.ok); return r; };
/** Abre com a mensagem já escrita. O app não envia nada: quem envia é a pessoa, pelo WhatsApp dela. */
export function Cobrar({ id }: { id: string }) {
  const [aberta, setAberta] = useState(false), [c, setC] = useState<Cobranca | null>(null), [indo, setIndo] = useState(false);
  async function preparar(novo: boolean) { setIndo(true); setC(await prepararCobranca(id, novo).catch(() => ({ erro: "Sem conexão. Tente de novo." }))); setIndo(false); }
  return <><button type="button" className="botao discreto" aria-haspopup="dialog" disabled={indo && !aberta} onClick={() => { setC(null); setAberta(true); void preparar(false); }}>Cobrar</button>
    {aberta && <Janela titulo="Cobrar" sobre="Pagamento" fechar={() => setAberta(false)}>
      {!c && <p className="suave" role="status">Um instante…</p>}
      {c?.erro && <p className="aviso erro" role="alert">{c.erro}</p>}
      {c?.texto && <div className="campos"><MensagemPronta texto={c.texto} telefone={c.telefone ?? null} evitar={c.evitar ?? ""} linhas={10} />
        {c.nota && <p className="suave">{c.nota}</p>}
        {c.temLink && <><p className="suave">Já existe um link valendo para este pagamento. Um link novo entra na mensagem e cancela o anterior.</p><p className="acoes"><button type="button" className="botao discreto" disabled={indo} onClick={() => void preparar(true)}>{indo ? "Um instante…" : "Pôr link novo"}</button></p></>}
        <Formulario acao={marcar} botao="Já enviei"><input type="hidden" name="id" value={id} /></Formulario></div>}
    </Janela>}</>;
}
export function ApagarComprovante({ id }: { id: string }) {
  const fechar = useJanela(), apagar: typeof apagarComprovante = async (e, f) => { const r = await apagarComprovante(e, f); if (r.ok) { avisar(r.ok); fechar?.(); } return r; };
  return <Formulario acao={apagar} botao="Apagar comprovante" tipo="discreto" confirmar="Apagar de vez"><input type="hidden" name="id" value={id} /></Formulario>;
}
export function AnexarComprovante({ id, paciente, troca }: { id: string; paciente?: string; troca: boolean }) {
  const [erro, setErro] = useState(""), rotas = useRouter(), fechar = useJanela();
  async function guardar(arquivo: string) { const r = await guardarComprovante(id, arquivo).catch(() => ({ erro: "Sem conexão. Tente de novo.", ok: undefined })); if (r.erro) return setErro(r.erro); avisar(r.ok!); fechar?.(); rotas.refresh(); }
  return <><EnviarArquivo categoria="comprovante" paciente={paciente} rotulo={troca ? "Trocar por outro" : "Foto ou PDF"} aceita="image/*,application/pdf" aoEnviar={(a) => { setErro(""); void guardar(a.id); }} />{erro && <p className="aviso erro" role="alert">{erro}</p>}</>;
}
