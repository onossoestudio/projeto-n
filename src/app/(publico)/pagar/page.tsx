"use client";
import { useState } from "react";
import { dataBR, reais } from "@/comum";
import { Assinatura, ComCodigo } from "@/componentes/ComCodigo";
import { abrirLink, type Cobranca } from "@/servidor/acoes-publicas";
const abrir = (c: string) => abrirLink<Cobranca>(c, "pagamento");
export default function P() { return <ComCodigo abrir={abrir}>{(d) => <Tela d={d} />}</ComCodigo>; }
function Tela({ d }: { d: Cobranca }) {
  const [copiado, setCopiado] = useState(false);
  if (!d.descricao || d.pago) return <div><h1>{d.pago ? "Pagamento registrado" : "Cobrança cancelada"}</h1><p className="suave">{d.pago ? "Não há nada a pagar aqui." : "Fale com o consultório."}</p></div>;
  return <><div><h1>{reais(d.valor!)}</h1><p className="suave">{d.descricao}, vence em {dataBR(d.vencimento!)}</p><Assinatura d={d} /></div>
    {d.copia ? <><div className="qr" dangerouslySetInnerHTML={{ __html: d.qr! }} /><p>Abra o app do seu banco e leia o código, ou copie e cole na opção Pix. Confira o nome de quem recebe antes de pagar.</p>
      <p><button className="botao" onClick={async () => { await navigator.clipboard.writeText(d.copia!); setCopiado(true); }}>{copiado ? "Copiado" : "Copiar código Pix"}</button></p><p className="suave pequeno">O pagamento vai direto para a conta do consultório, que confirma o recebimento depois.</p></>
      : <p className="aviso">O consultório ainda não informou como receber por aqui. Fale com ele.</p>}</>;
}
