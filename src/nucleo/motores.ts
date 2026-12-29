export const MOTORES = {
  Claude: { empresa: "Anthropic", inicio: "sk-ant-", onde: "https://platform.claude.com/settings/keys", preco: { entrada: 4, saida: 20 }, soDemo: false,
    nota: "Aceita paciente real que assinou o termo.", dados: "A Anthropic guarda os pedidos por 30 dias e não treina modelos com eles nos termos comerciais." },
  GPT: { empresa: "OpenAI", inicio: "sk-", onde: "https://platform.openai.com/api-keys", preco: { entrada: 2, saida: 10 }, soDemo: true,
    nota: "Só pacientes de demonstração.", dados: "A OpenAI pode guardar os pedidos por até 30 dias e não treina modelos com eles por padrão. Para dados de saúde, ela exige um contrato próprio, que o app não tem. Por isso, aqui ele só aceita pacientes de demonstração." },
  Gemini: { empresa: "Google", inicio: "", onde: "https://aistudio.google.com/apikey", preco: { entrada: 0, saida: 0 }, soDemo: true,
    nota: "Só pacientes de demonstração.", dados: "No plano gratuito, o Google usa o que recebe para melhorar os produtos dele, e pessoas podem ler. Os termos também proíbem uso clínico. Por isso, aqui ele só aceita pacientes de demonstração." },
} as const;
export type Motor = keyof typeof MOTORES;
export const NOMES_MOTOR = Object.keys(MOTORES) as [Motor, ...Motor[]];
