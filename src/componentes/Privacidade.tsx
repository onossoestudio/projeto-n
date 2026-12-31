/** Um texto só, para quem atende e para quem é atendido. Curto de propósito. Falta a revisão de advogado antes do primeiro paciente real. */
const PARTES: [string, string][] = [
  ["O que guardamos", "Os dados da sua conta e o que é registrado no acompanhamento: contato, consultas, saúde, plano alimentar, fotos e pagamentos."],
  ["Para que usamos", "Só para o atendimento nutricional e para o app funcionar. Não vendemos dados nem mostramos anúncios."],
  ["Quem vê", "A nutricionista responsável, quem ela autoriza na equipe e o próprio paciente. Cada pessoa vê só a sua parte."],
  ["Com quem dividimos", "Só com os serviços que fazem o app funcionar: hospedagem, banco de dados, envio de e-mail, chamada de vídeo e cópia de segurança cifrada. Alguns ficam fora do Brasil. Inteligência artificial e transcrição só entram com autorização do paciente."],
  ["Por quanto tempo", "Enquanto a conta existir. O prontuário fica com a nutricionista pelo prazo que a lei exige, mesmo depois disso."],
  ["Seus direitos", "Você pode ver, corrigir, receber uma cópia, retirar uma autorização ou pedir a exclusão dos seus dados. Paciente fala com a sua nutricionista. Nutricionista e equipe falam com o suporte do app."],
  ["Cookies", "Usamos só os necessários para manter você na conta e lembrar suas preferências, como o tema."],
];
export function Privacidade() {
  return <><div><h1>Política de privacidade</h1><p className="suave">Vale desde 31/12/2026.</p></div><dl className="privacidade">{PARTES.map(([t, x]) => <div key={t}><dt>{t}</dt><dd>{x}</dd></div>)}</dl></>;
}
