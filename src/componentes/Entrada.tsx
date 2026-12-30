import { CalendarDays, Camera, ChartLine, MessageCircle, Utensils } from "lucide-react";
import type { ReactNode } from "react";
import { Relevo } from "./Relevo";
const FALA = {
  equipe: { conta: "Consultório inteiro", nota: "da agenda ao retorno", frase: ["Do primeiro contato ao retorno,", "cada paciente em um lugar só."] },
  paciente: { conta: "Seu acompanhamento", nota: "do plano à evolução", frase: ["Seu plano, seu diário e sua evolução,", "sempre com você."] },
};
/** Moldura das telas de conta: formulário de um lado, arte do outro. No celular, a arte vira o topo. */
export function Entrada({ para, children }: { para: keyof typeof FALA; children: ReactNode }) {
  const f = FALA[para];
  return <div className="conta entrada"><div className="entrada-moldura">
    <div className="entrada-arte" aria-hidden><Relevo />
      <div className="entrada-selo"><span>{[CalendarDays, Utensils, Camera, MessageCircle, ChartLine].map((I, i) => <i key={i}><I size={16} /></i>)}</span><p><b>{f.conta}</b><small>{f.nota}</small></p></div>
      <p className="entrada-frase">{f.frase[0]}<br />{f.frase[1]}</p></div>
    <main><p className="entrada-marca"><i aria-hidden />Nutri App</p>{children}</main></div></div>;
}
