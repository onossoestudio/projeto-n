import type { Pergunta, Respostas } from "./formulario";
/**
 * Questionários com texto oficial. As perguntas foram copiadas da fonte, sem reescrever: mudar uma palavra tira a validade.
 * PHQ-9 e GAD-7: phqscreeners.com, versões "Portuguese for Brazil". O rodapé dispensa permissão para reproduzir e distribuir.
 * IPAQ, forma curta: anexo 1 de Matsudo e outros, Revista Brasileira de Atividade Física e Saúde, v. 6, n. 2, 2001, rbafs.org.br, licença CC BY 4.0.
 */
const FREQUENCIA = ["Nenhuma vez (0)", "Vários dias (1)", "Mais da metade dos dias (2)", "Quase todos os dias (3)"];
const CREDITO = "Desenvolvido pelos Drs. Robert L. Spitzer, Janet B.W. Williams, Kurt Kroenke e colegas, com um subsídio educacional da Pfizer Inc. Não é necessária permissão para reproduzir, traduzir, exibir ou distribuir.";
const titulo = (id: string, texto: string): Pergunta => ({ id, texto, tipo: "titulo" });
const escala = (id: string, itens: string[]): Pergunta[] => itens.map((texto, i) => ({ id: `${id}_${i + 1}`, texto: `${i + 1}. ${texto}`, tipo: "unica", opcoes: FREQUENCIA }));
const n = (id: string, texto: string): Pergunta => ({ id, texto, tipo: "numero" });

export const QUESTIONARIOS: { nome: string; perfil: string; perguntas: Pergunta[] }[] = [
  { nome: "PHQ-9", perfil: "Sintomas de depressão, adultos", perguntas: [
    titulo("phq9_t", "Durante as últimas 2 semanas, com que freqüência você foi incomodado/a por qualquer um dos problemas abaixo?"),
    ...escala("phq9", [
      "Pouco interesse ou pouco prazer em fazer as coisas",
      "Se sentir “para baixo”, deprimido/a ou sem perspectiva",
      "Dificuldade para pegar no sono ou permanecer dormindo, ou dormir mais do que de costume",
      "Se sentir cansado/a ou com pouca energia",
      "Falta de apetite ou comendo demais",
      "Se sentir mal consigo mesmo/a — ou achar que você é um fracasso ou que decepcionou sua família ou você mesmo/a",
      "Dificuldade para se concentrar nas coisas, como ler o jornal ou ver televisão",
      "Lentidão para se movimentar ou falar, a ponto das outras pessoas perceberem? Ou o oposto – estar tão agitado/a ou irrequieto/a que você fica andando de um lado para o outro muito mais do que de costume",
      "Pensar em se ferir de alguma maneira ou que seria melhor estar morto/a",
    ]),
    { id: "phq9_d", tipo: "unica", texto: "Se você assinalou qualquer um dos problemas, indique o grau de dificuldade que os mesmos lhe causaram para realizar seu trabalho, tomar conta das coisas em casa ou para se relacionar com as pessoas?", opcoes: ["Nenhuma dificuldade", "Alguma dificuldade", "Muita dificuldade", "Extrema dificuldade"] },
    titulo("phq9_f", "Faixas: 0-4 Sintomas mínimos; 5-9 Sintomas leves; 10-14 Sintomas moderados; 15-19 Sintomas moderadamente graves; 20-27 Sintomas graves"),
    titulo("phq9_c", CREDITO),
  ] },
  { nome: "GAD-7", perfil: "Sintomas de ansiedade, adultos", perguntas: [
    titulo("gad7_t", "Durante as últimas 2 semanas, com que freqüência você foi incomodado/a pelos problemas abaixo?"),
    ...escala("gad7", [
      "Sentir-se nervoso/a, ansioso/a ou muito tenso/a", "Não ser capaz de impedir ou de controlar as preocupações", "Preocupar-se muito com diversas coisas", "Dificuldade para relaxar",
      "Ficar tão agitado/a que se torna difícil permanecer sentado/a", "Ficar facilmente aborrecido/a ou irritado/a", "Sentir medo como se algo horrível fosse acontecer",
    ]),
    titulo("gad7_f", "Faixas: 0-4 Sintomas mínimos; 5-9 Sintomas leves; 10-14 Sintomas moderados; 15-21 Sintomas graves"),
    titulo("gad7_c", CREDITO),
  ] },
  { nome: "IPAQ, forma curta", perfil: "Atividade física, adultos", perguntas: [
    titulo("ipaq_t1", "As perguntas estão relacionadas ao tempo que você gasta fazendo atividade física em uma semana NORMAL, USUAL ou HABITUAL. As perguntas incluem as atividades que você faz no trabalho, para ir de um lugar a outro, por lazer, por esporte, por exercício ou como parte das suas atividades em casa ou no jardim. Por favor responda cada questão mesmo que considere que não seja ativo."),
    titulo("ipaq_t2", "Atividades físicas VIGOROSAS são aquelas que precisam de um grande esforço físico e que fazem respirar MUITO mais forte que o normal. Atividades físicas MODERADAS são aquelas que precisam de algum esforço físico e que fazem respirar UM POUCO mais forte que o normal."),
    titulo("ipaq_t3", "Para responder as perguntas pense somente nas atividades que você realiza por pelo menos 10 minutos contínuos de cada vez. Se não faz a atividade, responda 0 dias."),
    n("ipaq_1a", "1a. Em quantos dias de uma semana normal, você realiza atividades VIGOROSAS por pelo menos 10 minutos contínuos, como por exemplo correr, fazer ginástica aeróbica, jogar futebol, pedalar rápido na bicicleta, jogar basquete, fazer serviços domésticos pesados em casa, no quintal ou no jardim, carregar pesos elevados ou qualquer atividade que faça você suar BASTANTE ou aumentem MUITO sua respiração ou batimentos do coração. (dias por semana)"),
    n("ipaq_1b", "1b. Nos dias em que você faz essas atividades vigorosas por pelo menos 10 minutos contínuos, quanto tempo no total você gasta fazendo essas atividades por dia? (em minutos)"),
    n("ipaq_2a", "2a. Em quantos dias de uma semana normal, você realiza atividades MODERADAS por pelo menos 10 minutos contínuos, como por exemplo pedalar leve na bicicleta, nadar, dançar, fazer ginástica aeróbica leve, jogar vôlei recreativo, carregar pesos leves, fazer serviços domésticos na casa, no quintal ou no jardim como varrer, aspirar, cuidar do jardim, ou qualquer atividade que faça você suar leve ou aumentem moderadamente sua respiração ou batimentos do coração (POR FAVOR NÃO INCLUA CAMINHADA) (dias por semana)"),
    n("ipaq_2b", "2b. Nos dias em que você faz essas atividades moderadas por pelo menos 10 minutos contínuos quanto tempo no total você gasta fazendo essas atividades por dia? (em minutos)"),
    n("ipaq_3a", "3a. Em quantos dias de uma semana normal você caminha por pelo menos 10 minutos contínuos em casa ou no trabalho, como forma de transporte para ir de um lugar para outro, por lazer, por prazer ou como forma de exercício? (dias por semana)"),
    n("ipaq_3b", "3b. Nos dias em que você caminha por pelo menos 10 minutos contínuos quanto tempo no total você gasta caminhando por dia? (em minutos)"),
    titulo("ipaq_t4", "Estas últimas perguntas são em relação ao tempo que você gasta sentado ao todo no trabalho, em casa, na escola ou faculdade e durante o tempo livre. Isto inclui o tempo que você gasta sentado no escritório ou estudando, fazendo lição de casa, visitando amigos, lendo e sentado ou deitado assistindo televisão."),
    n("ipaq_4a", "4a. Quanto tempo por dia você fica sentado em um dia da semana? (em minutos)"),
    n("ipaq_4b", "4b. Quanto tempo por dia você fica sentado no final de semana? (em minutos)"),
    titulo("ipaq_c", "Fonte: Matsudo e outros, Revista Brasileira de Atividade Física e Saúde, v. 6, n. 2, 2001, rbafs.org.br. Licença CC BY 4.0, creativecommons.org/licenses/by/4.0. Adaptado: sem os dados pessoais e a apresentação do estudo, com a resposta de tempo em minutos."),
  ] },
];

/** Protocolo oficial do IPAQ, novembro de 2005. Menos de 10 minutos vira zero, e cada atividade conta até 180 minutos por dia. */
export function ipaq(r: Respostas) {
  const atividade = (k: string, met: number) => {
    const dias = r[`ipaq_${k}a`], min = r[`ipaq_${k}b`];
    if (typeof dias !== "number" || !Number.isInteger(dias) || dias < 0 || dias > 7) return null;
    if (dias === 0) return { dias: 0, min: 0, bruto: 0, met: 0 };
    if (typeof min !== "number" || min < 0 || min > 1440) return null;
    const m = min < 10 ? 0 : Math.min(180, min);
    return { dias: m ? dias : 0, min: m, bruto: min, met: met * m * dias };
  };
  if (!["ipaq_1a", "ipaq_2a", "ipaq_3a"].some((k) => typeof r[k] === "number")) return null;
  const v = atividade("1", 8), m = atividade("2", 4), c = atividade("3", 3.3);
  if (!v || !m || !c) return { falta: "Faltam dias ou minutos para calcular. Dias vão de 0 a 7." };
  if (v.bruto + m.bruto + c.bruto > 960) return { falta: "A soma passa de 16 horas por dia. Confira os minutos com a pessoa." };
  const met = Math.round(v.met + m.met + c.met), dias = v.dias + m.dias + c.dias;
  const alto = (v.dias >= 3 && v.met >= 1500) || (dias >= 7 && met >= 3000);
  const moderado = (v.dias >= 3 && v.min >= 20) || (m.min >= 30 ? m.dias : 0) + (c.min >= 30 ? c.dias : 0) >= 5 || (dias >= 5 && met >= 600);
  return { met, nivel: alto ? "Alto" : moderado ? "Moderado" : "Baixo" };
}
/** Última pergunta do PHQ-9: qualquer resposta diferente de "nenhuma vez" pede conversa no mesmo dia. */
export const pedeAtencao = (r: Respostas) => /\([1-3]\)$/.test(String(r.phq9_9 ?? ""));
