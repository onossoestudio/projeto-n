import { notFound } from "next/navigation";
import { Formulario } from "@/componentes/Formulario";
import { boasVindas, primeiraSemana } from "@/nucleo/voz";
import { salvarVoz } from "@/servidor/acoes-cuidado";
import { acesso, dados } from "@/servidor/contexto";
import { vozDe } from "@/servidor/cuidados";
export const metadata = { title: "Jeito de falar" };
const PERGUNTAS = [["atendimento", "Como funciona o seu atendimento?", "Entra na mensagem de boas-vindas. Exemplo: consultas a cada 30 dias e dúvidas por mensagem em dias úteis."], ["publico", "Quem você atende?", "Orienta o assistente. Não aparece nas mensagens."], ["valor", "O que você valoriza no cuidado?", "Entra nas boas-vindas. Exemplo: comida de verdade, sem lista de proibidos."], ["historia", "Qual é a sua história?", "Uma ou duas frases, em primeira pessoa. Entra nas boas-vindas."]] as const;
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const v = await dados(vozDe);
  return <><section className="bloco"><h2>Jeito de falar</h2><p className="suave">Quatro respostas curtas para as mensagens prontas soarem como você. Todas continuam editáveis antes do envio.</p><Formulario acao={salvarVoz} botao="Salvar jeito de falar" className="campos">
      {PERGUNTAS.map(([k, p, a]) => <label key={k} className="campo">{p}<textarea name={k} rows={2} maxLength={350} defaultValue={v[k]} /><small>{a}</small></label>)}
      <div className="par"><label className="campo">Tom<select name="tom" defaultValue={v.tom}><option value="acolhedor">Acolhedor</option><option value="direto">Direto</option></select></label><label className="campo">Como você assina<input name="assinatura" maxLength={60} defaultValue={v.assinatura} /></label></div>
      <label className="campo">Palavras a evitar, separadas por vírgula<input name="evitar" maxLength={200} defaultValue={v.evitar} placeholder="dieta, proibido, furar" /><small>O app avisa quando uma delas aparece na mensagem.</small></label></Formulario></section>
    <section className="bloco"><h2>Como fica</h2><h3>Boas-vindas</h3><p className="folha quebra">{boasVindas("Maria", v)}</p><h3>Primeira semana</h3><p className="folha quebra">{primeiraSemana("Maria", v)}</p></section></>;
}
