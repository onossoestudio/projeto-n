import { z } from "zod";
import { num } from "@/comum";
import { CRITERIOS, gramasEquivalentes, type Comida, type Criterio } from "./plano";

const curto = (n: number) => z.string().trim().max(n, `Use até ${n} letras.`).default("");
/** O jeito de falar da nutricionista. Muda as mensagens prontas e orienta o assistente. */
export const Voz = z.object({ atendimento: curto(350), publico: curto(350), valor: curto(350), historia: curto(350), tom: z.enum(["acolhedor", "direto"]).default("acolhedor"), evitar: curto(200), assinatura: curto(60) });
export type Voz = z.infer<typeof Voz>;
export const lerVoz = (v: unknown): Voz => { const r = Voz.safeParse(v ?? {}); return r.success ? r.data : Voz.parse({}); };
const ponto = (t: string) => (t && !/[.!?]$/.test(t) ? `${t}.` : t);
const fechar = (partes: string[], v: Voz) => [partes.filter(Boolean).join(" "), v.assinatura].filter(Boolean).join("\n\n");
const doce = (v: Voz) => v.tom === "acolhedor";

export const boasVindas = (nome: string, v: Voz) => [`Olá, ${nome}! ${doce(v) ? "Que bom ter você aqui." : "Seu acompanhamento começou."}`, [ponto(v.historia), ponto(v.valor)].filter(Boolean).join(" "), v.atendimento && `Como funciona: ${ponto(v.atendimento)}`, doce(v) ? "Conte comigo para o que precisar." : "Qualquer dúvida, escreva por aqui.", v.assinatura].filter(Boolean).join("\n\n");
export const primeiraSemana = (nome: string, v: Voz) => fechar([`Olá, ${nome}!`, doce(v) ? "Como foram esses primeiros dias? Me conta o que deu certo e o que ficou difícil. Se algo não encaixou na rotina, a gente ajusta." : "Como foram os primeiros dias? O que funcionou e o que precisa de ajuste?"], v);
export const chamarRetorno = (nome: string, v: Voz) => fechar([`Olá, ${nome}!`, doce(v) ? "Vamos marcar seu próximo horário? Me diga os dias e turnos que funcionam para você." : "Vamos marcar seu próximo horário? Quais dias e turnos funcionam?"], v);
export const parabens = (nome: string, v: Voz) => fechar([doce(v) ? `Feliz aniversário, ${nome}! Que este novo ano traga saúde e momentos bons à mesa. Um abraço!` : `Feliz aniversário, ${nome}! Desejo um ótimo ano para você.`], v);

export const opiniao = (nome: string, motivo: "consulta" | "programa", link: string, v: Voz) => [`Olá, ${nome}!${doce(v) ? " Tudo bem?" : ""}`,
  `${doce(v) ? "Queria muito saber como foi" : "Quero saber como foi"} ${motivo === "programa" ? "seu acompanhamento" : "sua consulta"}. São duas perguntas rápidas, e só eu leio: ${link}`, v.assinatura].filter(Boolean).join("\n\n");

/** Cobrança com valor, dia e link. "de" traz o nome do paciente quando quem paga é o responsável. */
export function cobranca(c: { nome: string; descricao: string; de: string | null; valor: string; vencimento: string; quando: "antes" | "hoje" | "atraso"; link: string | null }, v: Voz) {
  const oque = `${c.descricao}${c.de ? `, de ${c.de}` : ""}`, dia = c.quando === "hoje" ? "vence hoje" : `vence em ${c.vencimento}`;
  return [`Olá, ${c.nome}!${doce(v) ? " Tudo bem?" : ""}`,
    c.quando === "atraso" ? `O pagamento de ${c.valor} (${oque}) venceu em ${c.vencimento} e ainda está em aberto por aqui. Se já pagou, desconsidere e me envie o comprovante.` : `${doce(v) ? "Passando para lembrar do" : "Segue o"} pagamento de ${c.valor} (${oque}), que ${dia}.`,
    c.link && `Para pagar, use este link: ${c.link}`, doce(v) ? "Qualquer dúvida, é só me chamar." : "Qualquer dúvida, escreva por aqui.", v.assinatura].filter(Boolean).join("\n\n");
}

const PLURAL: [RegExp, string][] = [[/ão$/, "ões"], [/[rz]$/, "$&es"], [/m$/, "ns"], [/[aeiouáéíóúãõ]$/, "$&s"]];
/** "colher de sopa" vira "2 colheres de sopa". */
function contar(q: number, medida: string) {
  const [um = "", ...resto] = medida.split(" "), p = PLURAL.find(([r]) => r.test(um));
  if (q === 0.5) return `${/o$/.test(um) ? "meio" : "meia"} ${medida}`;
  return `${num(q, 1)} ${[q >= 2 && p ? um.replace(p[0], p[1]) : um, ...resto].join(" ")}`;
}
/** Meia medida é o menor passo que alguém consegue servir em casa. */
export function porcao(c: Comida, gramas: number) {
  const g = gramas >= 20 ? Math.round(gramas / 5) * 5 : Math.max(1, Math.round(gramas));
  const m = c.medidas.find((x) => { const q = gramas / x.gramas; return q >= 0.4 && q <= 12; });
  if (!m) return `${num(g, 0)} g`;
  const q = Math.max(0.5, Math.round((gramas / m.gramas) * 2) / 2);
  return `${contar(q, m.nome)} (cerca de ${num(g, 0)} g)`;
}
const PORQUE: Record<Criterio, string> = { kcal: "a energia da refeição continue parecida", ptn: "a proteína da refeição continue parecida", cho: "o carboidrato da refeição continue parecido", lip: "a gordura da refeição continue parecida" };
/** Quantidade pela tabela de alimentos. Sem dado para igualar, não há resposta pronta. */
export function resposta(nome: string, de: Comida, gramas: number, para: Comida, c: Criterio, v: Voz, semPeso: boolean): { texto: string; gramas: number } | { falta: string } {
  if (de.id === para.id) return { falta: "Escolha um alimento diferente." };
  const g = gramasEquivalentes(de, gramas, para, c);
  if (!g) return { falta: `Falta dado na tabela para calcular pela ${CRITERIOS[c].split(" ")[1]}. Escolha outro critério.` };
  if (g > 1500) return { falta: "A quantidade equivalente passa de 1,5 kg. Este alimento não serve como troca por este critério." };
  const curtoNome = (x: Comida) => x.nome.toLowerCase();
  return { gramas: g, texto: fechar([`Olá, ${nome}! ${doce(v) ? "Pode trocar, sim." : "Pode trocar."}`, `No lugar de ${curtoNome(de)}, use ${curtoNome(para)}: ${porcao(para, g)}.`, semPeso && c === "kcal" ? "Ajustei a quantidade para a refeição continuar parecida." : `Ajustei a quantidade para que ${PORQUE[c]}.`, doce(v) ? "Depois me conta como foi." : ""], v) };
}
/** Palavras que a nutricionista pediu para evitar e apareceram no texto. */
export function evitadas(texto: string, evitar: string): string[] {
  const n = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), t = n(texto);
  return evitar.split(",").map((p) => p.trim()).filter((p) => p.length > 1 && new RegExp(`(?:^|[^a-z0-9])${n(p).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`).test(t));
}
export const vozParaIA = (v: Voz) => [v.atendimento && `Atendimento: ${v.atendimento}`, v.publico && `Quem atende: ${v.publico}`, v.valor && `O que valoriza: ${v.valor}`, `Tom: ${v.tom}`, v.evitar && `Não use estas palavras: ${v.evitar}`].filter(Boolean).join("\n");
