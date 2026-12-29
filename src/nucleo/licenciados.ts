import type { Pergunta, Respostas } from "./formulario";
/**
 * Questionários que só podem ser usados com autorização. Aqui não há nenhuma pergunta deles: só a estrutura, a conta e onde pedir.
 * Fontes, conferidas em 29/12/2026: epworthsleepinessscale.com, stopbang.ca, eat-26.com, mna-elderly.com e sleep.pitt.edu/psqi.
 */
export type Licenciado = {
  chave: string; nome: string; perfil: string; dono: string; pedir: string; onde: string; itens: number;
  /** Total com a opção de mais pontos em todas as perguntas. Sem pontos, null. */ maximo: number | null;
  faixas?: string; dica?: string;
};
export const LICENCIADOS: Licenciado[] = [
  { chave: "epworth", nome: "Escala de Epworth", perfil: "Sonolência durante o dia", dono: "Murray W. Johns, com licenças pela Mapi Research Trust", itens: 8, maximo: 24,
    pedir: "Exige licença para qualquer uso. O site informa que profissionais individuais não pagam e que empresas pagam por ano.", onde: "https://eprovide.mapi-trust.org/instruments/epworth-sleepiness-scale",
    faixas: "0-5 sonolência normal baixa; 6-10 sonolência normal alta; 11-12 sonolência excessiva leve; 13-15 sonolência excessiva moderada; 16-24 sonolência excessiva grave" },
  { chave: "stopbang", nome: "STOP-Bang", perfil: "Risco de apneia do sono", dono: "University Health Network, de Toronto", itens: 8, maximo: 8,
    pedir: "Peça autorização pela página de contato. O site não informa se há custo.", onde: "http://www.stopbang.ca/about/contactus.html",
    faixas: "0-2 risco baixo; 3-4 risco intermediário, veja no formulário oficial as combinações que já indicam risco alto; 5-8 risco alto" },
  { chave: "eat26", nome: "EAT-26", perfil: "Atitudes alimentares, triagem", dono: "Eating Attitudes, LLC, de David Garner", itens: 26, maximo: 78,
    pedir: "Uso individual sem taxa, com pedido pelo formulário. Aplicativo comercial precisa de contrato.", onde: "https://www.eat-26.com/permission/",
    faixas: "0-19 abaixo do ponto de corte; 20-78 encaminhar para avaliação especializada", dica: "A pergunta 26 pontua ao contrário das outras: escreva as opções dela logo abaixo, com os pontos invertidos." },
  { chave: "mna", nome: "MNA", perfil: "Avaliação nutricional de idosos", dono: "Société des Produits Nestlé, com licenças pela Mapi Research Trust", itens: 18, maximo: 30,
    pedir: "O profissional pode usar o formulário original no consultório. Colocar em um sistema precisa de autorização.", onde: "https://www.mna-elderly.com/mna_forms",
    dica: "Inclua no fim uma linha começando com Faixas:, copiada do formulário oficial. Exemplo de formato: Faixas: 0-9,5 nome da faixa; 10-30 nome da faixa." },
  { chave: "psqi", nome: "PSQI, índice de Pittsburgh", perfil: "Qualidade do sono no último mês", dono: "University of Pittsburgh", itens: 19, maximo: null,
    pedir: "Uso clínico é pago por aplicação, com pedido pelo formulário da universidade.", onde: "https://www.sleep.pitt.edu/psqi",
    dica: "Mantenha a ordem do formulário: perguntas 1 a 4, 5a a 5i, a descrição de 5j, a frequência de 5j e perguntas 6 a 9. Não inclua as perguntas feitas a quem divide o quarto." },
  { chave: "bristol", nome: "Escala de Bristol", perfil: "Consistência das fezes", dono: "a confirmar com a Mapi Research Trust", itens: 1, maximo: null,
    pedir: "Confirme com a Mapi quem autoriza e se há custo. Não foi possível conferir os termos.", onde: "https://eprovide.mapi-trust.org/instruments/bristol-stool-form-scale", dica: "Uma pergunta só, com as sete opções, sem pontos." },
];
const PONTOS = /\((\d+(?:[.,]\d+)?)\)\s*$/;
const valor = (o: string) => { const m = PONTOS.exec(o); return m ? Number(m[1]!.replace(",", ".")) : NaN; };
/** Posições do PSQI: horário, minutos, horário, horas, 5a a 5i, descrição e frequência de 5j, e 6 a 9. */
const PSQI = ["1", "2", "3", "4", ..."abcdefghi".split("").map((l) => `5${l}`), "5j_qual", "5j", "6", "7", "8", "9"];
const PSQI_LIVRES: Record<string, Pergunta["tipo"]> = { "1": "texto", "2": "numero", "3": "texto", "4": "numero", "5j_qual": "texto" };

/** Uma pergunta por linha. Opções logo abaixo, com hífen. As que vierem antes da primeira pergunta valem para todas as que não tiverem as suas. */
export function montarLicenciado(l: Licenciado, texto: string): { perguntas: Pergunta[] } | { erro: string } {
  const padrao: string[] = [], lidas: { texto: string; opcoes: string[] }[] = []; let faixas = l.faixas ?? "";
  for (const linha of texto.split(/\r?\n/).map((x) => x.trim()).filter(Boolean)) {
    if (/^faixas:/i.test(linha)) { if (!l.faixas) faixas = linha.replace(/^faixas:\s*/i, ""); continue; }
    if (/^[-–•]\s*/.test(linha)) (lidas.at(-1)?.opcoes ?? padrao).push(linha.replace(/^[-–•]\s*/, "")); else lidas.push({ texto: linha, opcoes: [] });
  }
  if (lidas.length !== l.itens) return { erro: `${l.nome} tem ${l.itens} ${l.itens === 1 ? "pergunta" : "perguntas"}, e o texto colado tem ${lidas.length}. Deixe cada pergunta em uma linha.` };
  const perguntas: Pergunta[] = [];
  for (const [i, q] of lidas.entries()) {
    const id = l.chave === "psqi" ? `psqi_${PSQI[i]}` : `${l.chave}_${i + 1}`, livre = l.chave === "psqi" ? PSQI_LIVRES[PSQI[i]!] : undefined;
    if (q.texto.length > 600) return { erro: `A pergunta ${i + 1} passa de 600 letras.` };
    if (livre) { perguntas.push({ id, tipo: livre, texto: q.texto }); continue; }
    const opcoes = q.opcoes.length ? q.opcoes : padrao;
    if (opcoes.length < 2 || opcoes.length > 30 || opcoes.some((o) => o.length > 160)) return { erro: `Confira as opções da pergunta ${i + 1}: escreva uma por linha, começando com hífen.` };
    if (new Set(opcoes).size !== opcoes.length) return { erro: `A pergunta ${i + 1} tem opções repetidas.` };
    if (l.chave !== "bristol" && opcoes.some((o) => Number.isNaN(valor(o)))) return { erro: `Na pergunta ${i + 1}, termine cada opção com os pontos entre parênteses. Exemplo: opção (1)` };
    if (l.chave === "psqi" && opcoes.map(valor).sort().join() !== "0,1,2,3") return { erro: `Na pergunta ${i + 1}, as opções precisam valer 0, 1, 2 e 3.` };
    if (l.chave === "bristol" && opcoes.length !== 7) return { erro: "A escala tem sete opções." };
    perguntas.push({ id, tipo: "unica", texto: q.texto, opcoes });
  }
  if (l.maximo !== null) {
    const total = perguntas.reduce((t, p) => t + Math.max(...p.opcoes!.map(valor)), 0);
    if (Math.abs(total - l.maximo) > 0.001) return { erro: `A soma dos pontos mais altos deu ${String(total).replace(".", ",")}, e o oficial é ${l.maximo}. Confira os pontos das opções.` };
    if (!/^\s*\d+(?:[.,]\d+)?\s*-\s*\d/.test(faixas) || faixas.length > 590) return { erro: "Falta a linha com as faixas do formulário oficial, começando com Faixas:" };
    perguntas.push({ id: `${l.chave}_faixas`, tipo: "titulo", texto: `Faixas: ${faixas}` });
  }
  return { perguntas };
}

const relogio = (v: unknown) => { const m = /^\s*(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?\s*(?:h|min)?\s*$/i.exec(String(v ?? "")); if (!m) return NaN; const h = Number(m[1]), n = Number(m[2] ?? 0); return h < 24 && n < 60 ? h * 60 + n : NaN; };
const degrau = (v: number, cortes: [number, number, number]) => cortes.filter((c) => v > c).length;
/** Regras oficiais, de "Form Administration Instructions, References, and Scoring", da universidade. Faltou resposta, não há resultado. */
export function psqi(r: Respostas): { total: number; partes: [string, number][] } | { falta: string } | null {
  const n = (k: string) => { const v = r[`psqi_${k}`]; return typeof v === "number" ? v : v === null || v === undefined || v === "" ? NaN : Number(v); }, o = (k: string) => valor(String(r[`psqi_${k}`] ?? ""));
  if (!Object.entries(r).some(([k, v]) => k.startsWith("psqi_") && v !== null && v !== "")) return null;
  const deitou = relogio(r.psqi_1), levantou = relogio(r.psqi_3), demora = n("2"), dormiu = n("4");
  if (Number.isNaN(deitou) || Number.isNaN(levantou)) return { falta: "Escreva os horários de deitar e de levantar como 23:00." };
  const fixas = ["5a", "5b", "5c", "5d", "5e", "5f", "5g", "5h", "5i", "6", "7", "8", "9"];
  if (!(demora >= 0) || !(dormiu >= 0 && dormiu <= 24) || fixas.some((k) => Number.isNaN(o(k)))) return { falta: "Responda as perguntas 1 a 9 para ver o resultado." };
  // Sem descrição ou sem frequência, 5j vale zero.
  const outro = String(r.psqi_5j_qual ?? "").trim() && !Number.isNaN(o("5j")) ? o("5j") : 0;
  const cama = ((levantou - deitou + 1440) % 1440 || 1440) / 60, eficiencia = (dormiu / cama) * 100;
  if (eficiencia > 100) return { falta: "As horas de sono passam do tempo na cama. Confira os horários." };
  const abaixo = (v: number, a: number, b: number, c: number) => (v >= a ? 0 : v >= b ? 1 : v >= c ? 2 : 3);
  const partes: [string, number][] = [
    ["Qualidade", o("6")], ["Demora para dormir", degrau(degrau(demora, [15, 30, 60]) + o("5a"), [0, 2, 4])], ["Duração", abaixo(dormiu, 7, 6, 5)], ["Eficiência", abaixo(eficiencia, 85, 75, 65)],
    ["Interrupções", degrau(["5b", "5c", "5d", "5e", "5f", "5g", "5h", "5i"].reduce((t, k) => t + o(k), 0) + outro, [0, 9, 18])], ["Remédio para dormir", o("7")], ["Efeito no dia", degrau(o("8") + o("9"), [0, 2, 4])],
  ];
  return { total: partes.reduce((t, p) => t + p[1], 0), partes };
}
