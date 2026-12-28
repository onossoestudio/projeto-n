import type { Pergunta } from "./formulario";

const p = (id: string, texto: string, tipo: Pergunta["tipo"] = "longo", opcoes?: string[]): Pergunta => ({ id, texto, tipo, ...(opcoes && { opcoes }) });

/** Ponto de partida escrito por nós. A nutricionista adapta ao método dela. */
export const ANAMNESES: { nome: string; perfil: string; perguntas: Pergunta[] }[] = [
  { nome: "Anamnese geral", perfil: "Adultos", perguntas: [
    p("t1", "Motivo da consulta", "titulo"), p("motivo", "O que trouxe você até aqui?"), p("expectativa", "O que gostaria que fosse diferente daqui a três meses?"),
    p("tentativas", "O que já tentou antes e como foi?"),
    p("t2", "Saúde", "titulo"), p("diagnosticos", "Doenças ou diagnósticos conhecidos"), p("medicamentos", "Medicamentos em uso, com dose e horário"),
    p("suplementos", "Suplementos em uso"), p("alergias", "Alergias e intolerâncias alimentares"), p("cirurgias", "Cirurgias e internações"), p("familia", "Doenças na família"),
    p("t3", "Rotina", "titulo"), p("trabalho", "Como é um dia comum, do acordar ao dormir?"), p("sono", "Quantas horas dorme por noite?", "numero"),
    p("sonoq", "Como avalia a qualidade do sono?", "escala"), p("estresse", "Como avalia o nível de estresse?", "escala"),
    p("atividade", "Pratica atividade física? Qual, quantas vezes por semana e por quanto tempo?"),
    p("tabaco", "Fuma?", "unica", ["Não", "Sim", "Parei"]), p("alcool", "Consome bebida alcoólica?", "unica", ["Não", "Raramente", "Todo fim de semana", "Várias vezes por semana"]),
    p("t4", "Alimentação", "titulo"), p("recordatorio", "O que comeu e bebeu ontem, com horários e quantidades?"), p("fimsemana", "O que muda no fim de semana?"),
    p("preferencias", "Alimentos preferidos"), p("aversoes", "Alimentos que não come"), p("cozinha", "Quem compra e quem cozinha em casa?"),
    p("agua", "Quanto bebe de água por dia, em ml?", "numero"), p("fome", "Em que momentos sente mais fome?"),
    p("t5", "Intestino e digestão", "titulo"), p("intestino", "Quantas vezes por semana o intestino funciona?", "numero"),
    p("sintomas", "Sente algum destes sintomas com frequência?", "multipla", ["Azia", "Estufamento", "Gases", "Constipação", "Diarreia", "Náusea", "Nenhum"]),
  ] },
  { nome: "Retorno", perfil: "Todos", perguntas: [
    p("avancos", "O que funcionou bem desde a última consulta?"), p("dificuldades", "O que foi mais difícil de seguir?"), p("adesao", "Quanto conseguiu seguir do combinado?", "escala"),
    p("mudancas", "Mudou algo na saúde, nos medicamentos ou na rotina?"), p("fome", "Como estão a fome e a saciedade?"), p("sono", "Como está o sono?"),
    p("intestino", "Como está o intestino?"), p("proximo", "O que precisa ser ajustado no plano?"),
  ] },
  { nome: "Infantil", perfil: "Crianças", perguntas: [
    p("responsavel", "Quem acompanha a criança na consulta?", "texto"), p("motivo", "Qual é a preocupação principal da família?"),
    p("gestacao", "Como foram a gestação e o parto?"), p("aleitamento", "Mamou no peito? Até quando?"), p("introducao", "Como foi a introdução alimentar?"),
    p("rotina", "Como é a rotina da criança, com escola e sono?"), p("refeicoes", "Onde e com quem faz as refeições?"), p("telas", "Usa telas durante as refeições?", "sim_nao"),
    p("aceita", "Alimentos que aceita bem"), p("recusa", "Alimentos que recusa"), p("alergias", "Alergias e intolerâncias"), p("escola", "O que come na escola?"),
  ] },
  { nome: "Esportiva", perfil: "Atletas e praticantes", perguntas: [
    p("modalidade", "Modalidade e nível atual"), p("semana", "Treinos da semana, com horários e duração"), p("prova", "Próxima prova ou objetivo, com data"),
    p("antes", "O que come antes do treino e com quanto tempo de antecedência?"), p("durante", "O que consome durante o treino?"), p("depois", "O que come depois do treino?"),
    p("suplementos", "Suplementos em uso, com dose"), p("desconforto", "Sente desconforto digestivo no treino?", "sim_nao"), p("lesoes", "Lesões recentes"),
    p("ciclo", "Se menstrua, como está o ciclo?"), p("recuperacao", "Como avalia a recuperação entre treinos?", "escala"),
  ] },
];
