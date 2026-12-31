import { FUSO, type Funcao } from "@/comum";
export type QuemAbre = Funcao | "paciente";
/** O que aparece na abertura, depois de entrar. Cada função vê só o que de fato acessa. */
export const PALAVRAS: Record<QuemAbre, string[]> = {
  nutricionista: ["Pacientes", "Agenda", "Gestão financeira", "Acompanhamento", "Planos alimentares", "Pré-consulta", "Teleconsulta", "Anamnese", "Prontuário", "Exames", "Antropometria", "Gasto energético", "Suplementação", "Receitas", "Questionários", "Diário alimentar", "Monitoramentos", "Evolução", "Gravação da consulta", "Documentos", "Biblioteca", "Programas", "Cobranças", "Assistente", "Equipe", "Espaço do paciente"],
  secretaria: ["Agenda", "Pacientes", "Consultas", "Cadastro", "Pré-consulta", "Recebimentos", "Cobranças", "Programas", "Retornos", "Lista de espera", "Primeiro contato", "Mensagens"],
  estagiaria: ["Agenda", "Pacientes", "Anamnese", "Prontuário", "Exames", "Antropometria", "Planos alimentares", "Diário alimentar", "Monitoramentos", "Biblioteca", "Alimentos", "Receitas"],
  paciente: ["Plano alimentar", "Diário", "Chat", "Evolução", "Avaliações", "Exames", "Receitas", "Lista de compras", "Substituições", "Consultas", "Videochamada", "Questionários", "Prescrições", "Materiais", "Água"],
};
/** Cada espaço guarda o próprio dia: quem é da equipe e também paciente vê as duas. */
export const espacoDe = (f: QuemAbre) => (f === "paciente" ? { raiz: "/app", biscoito: "abertura-app", logo: "/api/app/logo?v=" } : { raiz: "/", biscoito: "abertura", logo: "/api/arquivos/" });
export type DadosAbertura = { funcao: QuemAbre; consultorio: string; logo: string | null; fonte: string };
/** Endereços de código e estilo citados numa página. Só arquivos fixos do app: nada de dado de paciente. */
export const pecasDe = (html: string) => [...new Set(html.match(/\/_next\/static\/[\w./~%()[\]-]+?\.(?:js|css)/g) ?? [])];

/** O dia da abertura vira às 06:00, no horário de Brasília. Quem entra de madrugada ainda conta como o dia anterior, e vê a abertura de novo pela manhã. */
export const diaDaAbertura = (agora: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora.getTime() - 6 * 3600_000);
/** Toca uma vez por dia, das 06:00 em diante. `vista` é o último dia guardado neste navegador. */
export const abreHoje = (agora: Date, vista?: string) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "2-digit", hourCycle: "h23" }).format(agora)) >= 6 && vista !== diaDaAbertura(agora);

export type Caixa = { x: number; y: number; w: number; h: number };
/** Onde a logo tem tinta e, quando ela é símbolo seguido de nome, onde fica o símbolo. `cheio` diz se o ponto tem tinta.
    Só conta como símbolo um bloco quase quadrado, separado do nome por um vão e mais alto do que ele: letra solta não passa. */
export function partesDaLogo(cheio: (x: number, y: number) => boolean, larg: number, alt: number): { toda: Caixa; simbolo: Caixa | null } | null {
  const caixa = (de: number, ate: number): Caixa | null => {
    let x0 = ate, x1 = -1, y0 = alt, y1 = -1;
    for (let x = de; x < ate; x++) for (let y = 0; y < alt; y++) if (cheio(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };
  const toda = caixa(0, larg); if (!toda) return null;
  if (toda.w / toda.h < 1.8) return { toda, simbolo: null };
  const vazia = (x: number) => { for (let y = 0; y < alt; y++) if (cheio(x, y)) return false; return true; };
  for (let x = toda.x, vao = 0; x < toda.x + toda.w; x++) {
    vao = vazia(x) ? vao + 1 : 0;
    if (vao < toda.h * 0.15) continue;
    const s = caixa(toda.x, x), nome = caixa(x, larg);
    return { toda, simbolo: s && nome && s.w / s.h > 0.6 && s.w / s.h < 1.6 && s.h >= nome.h * 1.2 ? s : null };
  }
  return { toda, simbolo: null };
}
