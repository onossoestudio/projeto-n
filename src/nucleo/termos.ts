/** O que a pessoa autoriza, uma coisa por vez. Cada uma libera uma função do app e pode ser retirada em separado. */
export const AUTORIZACOES = {
  teleconsulta: ["Teleconsulta", "Ser atendido por videochamada."],
  gravacao_presencial: ["Gravação da consulta presencial", "Só o som, para apoiar o registro."],
  gravacao_online: ["Gravação da consulta online", "Só o som, para apoiar o registro."],
  uso_de_ia: ["Uso de inteligência artificial", "Apoio para organizar informações, sempre com revisão da nutricionista."],
} as const;
export type Autorizacao = keyof typeof AUTORIZACOES;
export const TIPOS_AUTORIZACAO = Object.keys(AUTORIZACOES) as [Autorizacao, ...Autorizacao[]];
export const TITULO_TERMO = "Termo de atendimento e consentimento";
/** Texto nosso, em um documento só. Ainda sem revisão jurídica: precisa dela antes do primeiro paciente real. */
export const TERMO_UNICO = `Este termo explica como funciona o atendimento de {paciente} com {profissional} e reúne, em um só documento, tudo o que depende da sua autorização. Leia com calma e pergunte o que quiser antes de aceitar.

# 1. O atendimento

O acompanhamento nutricional parte das informações que você dá e das avaliações feitas em consulta. Informe doenças, alergias, medicamentos, gestação e qualquer mudança na sua saúde.

O resultado varia de pessoa para pessoa e depende de muitos fatores. Por isso não há promessa de resultado. O acompanhamento não substitui consulta médica nem atendimento de urgência.

# 2. Sigilo e seus dados

Seus dados de cadastro e de saúde são usados para o seu atendimento e para as obrigações do consultório. A nutricionista e a equipe dela têm dever de sigilo, e cada pessoa vê só o que a função permite.

Empresas de tecnologia contratadas guardam e processam os dados para o consultório, e parte delas pode ficar fora do Brasil. Os dados não são vendidos nem usados em propaganda.

O prontuário fica guardado pelo prazo que a lei exige, mesmo depois do fim do acompanhamento. Você pode pedir cópia, correção e informação sobre o uso dos seus dados, como prevê a Lei Geral de Proteção de Dados, Lei 13.709 de 2018.

# 3. Teleconsulta

A consulta acontece por videochamada. Escolha um lugar reservado e uma conexão estável. Algumas avaliações, como as medidas do corpo, podem precisar de encontro presencial. Se a chamada cair ou a nutricionista entender que o caso pede presença, a consulta é retomada ou remarcada.

# 4. Gravação da consulta presencial

É gravado só o som, para apoiar o registro da consulta. A nutricionista avisa antes de começar, e você pode pedir para parar a qualquer momento. O áudio vira texto com ajuda de um serviço contratado e é apagado em 30 dias. O texto fica na sua ficha.

# 5. Gravação da consulta online

Valem as mesmas regras: só o som, com aviso antes, e você pode pedir para parar. A imagem não é gravada pelo aplicativo. O áudio é apagado em 30 dias, e o texto fica na sua ficha.

# 6. Uso de inteligência artificial

A nutricionista pode usar inteligência artificial para organizar informações, resumir a consulta e preparar rascunhos. Para isso, dados do seu atendimento são enviados a uma empresa contratada. Nada é decidido só pela máquina: a nutricionista revisa antes de usar.

# 7. Suas escolhas

Cada autorização das partes 3 a 6 é escolhida em separado. Dizer não a uma delas não impede o acompanhamento: só aquele recurso deixa de ser usado. Sem a teleconsulta, o atendimento é presencial.

- Teleconsulta: (   ) autorizo   (   ) não autorizo
- Gravação da consulta presencial: (   ) autorizo   (   ) não autorizo
- Gravação da consulta online: (   ) autorizo   (   ) não autorizo
- Uso de inteligência artificial: (   ) autorizo   (   ) não autorizo

Pelo link, a escolha é marcada na própria tela, e o que vale é o que ficou registrado lá.

Você pode mudar de ideia a qualquer momento, avisando o consultório, sem custo. A mudança vale dali em diante.

# 8. Menor de idade

Quando a pessoa atendida é menor de idade, quem responde por ela lê este termo, faz as escolhas e aceita com o próprio nome.

# 9. Preço e pagamento

Este termo não trata de preço, pagamento, remarcação nem cancelamento. Isso é combinado à parte, na contratação do serviço.`;

/** O que ficou escolhido, em uma frase, para o PDF e para a tela do documento. */
export function escolhas(oferecidas: Autorizacao[] | null, aceitas: Autorizacao[] | null) {
  if (!oferecidas) return "";
  const nomes = (sim: boolean) => oferecidas.filter((x) => !!aceitas?.includes(x) === sim).map((x) => AUTORIZACOES[x][0].toLowerCase()).join(", "), sim = nomes(true), nao = nomes(false);
  return `${sim && ` Autorizou: ${sim}.`}${nao && ` Não autorizou: ${nao}.`}`;
}
