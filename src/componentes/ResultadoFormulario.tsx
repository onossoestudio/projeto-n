import { num } from "@/comum";
import type { Pergunta, Respostas } from "@/nucleo/formulario";
import { resultadoDe } from "@/nucleo/pontuacao";
import { ipaq, pedeAtencao } from "@/nucleo/questionarios";
/** Pontuação e, antes dela, o que não pode esperar. */
export function ResultadoFormulario({ perguntas, respostas }: { perguntas: Pergunta[]; respostas: Respostas }) {
  const r = resultadoDe(perguntas, respostas), a = perguntas.some((p) => p.id === "ipaq_1a") ? ipaq(respostas) : null;
  return <>
    {pedeAtencao(respostas) && <div className="aviso erro" role="alert"><b>Pede atenção hoje</b><p>A pessoa marcou que pensa em se ferir ou que seria melhor estar morta. Fale com ela hoje, sem julgar, e encaminhe a um serviço de saúde mental. Em risco imediato, ligue para o SAMU, 192. O CVV atende pelo 188, a qualquer hora.</p></div>}
    {r && <p className="aviso">Pontos: {r.pontos}{r.completo ? "" : ", com perguntas em branco"}{r.faixa && `. ${r.faixa}`}. Pontuação de triagem, não é diagnóstico.</p>}
    {a && <p className="aviso">{"falta" in a ? a.falta : `Nível de atividade física: ${a.nivel.toLowerCase()}. ${num(a.met, 0)} MET-minutos por semana. Protocolo do IPAQ de 2005.`}</p>}</>;
}
