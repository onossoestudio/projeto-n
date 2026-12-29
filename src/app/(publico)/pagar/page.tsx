"use client";
import { useState } from "react";
import { dataBR, reais } from "@/comum";
import { Assinatura, ComCodigo } from "@/componentes/ComCodigo";
import { abrirLink, pagarOnline, type Cobranca } from "@/servidor/acoes-publicas";
const abrir = (c: string) => abrirLink<Cobranca>(c, "pagamento");
export default function P() { return <ComCodigo abrir={abrir}>{(d, c) => <Tela d={d} codigo={c} />}</ComCodigo>; }
function Tela({ d, codigo }: { d: Cobranca; codigo: string }) {
  const [copiado, setCopiado] = useState(false), [indo, setIndo] = useState(false), [erro, setErro] = useState("");
  async function online() { setIndo(true); setErro(""); const r = await pagarOnline(codigo).catch(() => ({ url: undefined, erro: "Sem conexão. Tente de novo." })); if (r.url) window.location.assign(r.url); else { setErro(r.erro ?? "Tente de novo."); setIndo(false); } }
  if (!d.descricao || d.pago) return <div><h1>{d.pago ? "Pagamento registrado" : "Cobrança cancelada"}</h1><p className="suave">{d.pago ? "Não há nada a pagar aqui." : "Fale com o consultório."}</p></div>;
  return <><div><h1>{reais(d.valor!)}</h1><p className="suave">{d.descricao}, vence em {dataBR(d.vencimento!)}</p><Assinatura d={d} /></div>
    {d.online && <section><p><button className="botao" disabled={indo} onClick={() => void online()}>{indo ? "Abrindo…" : "Pagar com cartão ou Pix"}</button></p><p className="suave pequeno">Abre a página segura do Mercado Pago. O consultório recebe a confirmação sozinho.</p>{erro && <p className="aviso erro" role="alert">{erro}</p>}{d.copia && <p className="suave">Ou pague direto na chave Pix do consultório:</p>}</section>}
    {d.copia ? <><div className="qr" dangerouslySetInnerHTML={{ __html: d.qr! }} /><p>Abra o app do seu banco e leia o código, ou copie e cole na opção Pix. Confira o nome de quem recebe antes de pagar.</p>
      <p><button className="botao" onClick={async () => { await navigator.clipboard.writeText(d.copia!); setCopiado(true); }}>{copiado ? "Copiado" : "Copiar código Pix"}</button></p><p className="suave pequeno">O pagamento vai direto para a conta do consultório, que confirma o recebimento depois.</p></>
      : !d.online && <p className="aviso">O consultório ainda não informou como receber por aqui. Fale com ele.</p>}</>;
}
