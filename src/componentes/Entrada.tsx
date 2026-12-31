import { CalendarDays, Camera, ChartLine, MessageCircle, Utensils } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Agua } from "./Agua";
import { BotaoTema } from "./Tema";
const FALA = {
  equipe: { conta: "Consultório inteiro", nota: "da agenda ao retorno", frase: ["Do primeiro contato ao retorno,", "cada paciente em um lugar só."] },
  paciente: { conta: "Seu acompanhamento", nota: "do plano à evolução", frase: ["Seu plano, seu diário e sua evolução,", "sempre com você."] },
};
/** Moldura das telas de conta: formulário de um lado, arte do outro. No celular, a arte vira o topo. */
export function Entrada({ para, children }: { para: keyof typeof FALA; children: ReactNode }) {
  const f = FALA[para];
  return <div className="conta entrada"><div className="entrada-moldura">
    <div className="entrada-arte" aria-hidden><Agua />
      <div className="entrada-selo"><span>{[CalendarDays, Utensils, Camera, MessageCircle, ChartLine].map((I, i) => <i key={i}><I size={16} /></i>)}</span><p><b>{f.conta}</b><small>{f.nota}</small></p></div>
      <p className="entrada-frase">{f.frase[0]}<br />{f.frase[1]}</p></div>
    <main><p className="entrada-marca"><i aria-hidden />Nutri App</p>{children}<p className="entrada-privacidade"><Link href={para === "paciente" ? "/app/privacidade" : "/privacidade"}>Política de privacidade</Link></p></main><BotaoTema classe="entrada-tema" /></div></div>;
}
