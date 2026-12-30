import { z } from "zod";
import { marca, norm, tem } from "./alergia";
import type { Conteudo, Despensa } from "./plano";

/**
 * Remédio e alimento. Só entram regras lidas na fonte citada, em dezembro de 2026.
 * O app avisa para conferir. Não trava o plano, não muda remédio e não substitui quem prescreveu.
 */
type Regra = { id: string; termos: string[]; fora?: string[]; texto: string; fonte: Fonte };
type Remedio = { nome: string; nomes: string[]; regras: Regra[]; /** Vale sempre, sem depender do que está no plano. */ geral?: [string, Fonte][] };
export const FONTES = {
  fda: ["FDA, toranja e remédios", "https://www.fda.gov/consumers/consumer-updates/grapefruit-juice-and-some-drugs-dont-mix"],
  varfarina: ["NHS, varfarina", "https://www.nhs.uk/medicines/warfarin/"], levotiroxina: ["NHS, levotiroxina", "https://www.nhs.uk/medicines/levothyroxine/"],
  metformina: ["NHS, metformina", "https://www.nhs.uk/medicines/metformin/"], metronidazol: ["NHS, metronidazol", "https://www.nhs.uk/medicines/metronidazole/common-questions-about-metronidazole/"],
  doxiciclina: ["NHS, doxiciclina", "https://www.nhs.uk/medicines/doxycycline/"], ciprofloxacino: ["NHS, ciprofloxacino", "https://www.nhs.uk/medicines/ciprofloxacin/"],
  litio: ["NHS, lítio", "https://www.nhs.uk/medicines/lithium/"], espironolactona: ["NHS, espironolactona", "https://www.nhs.uk/medicines/spironolactone/"], losartana: ["NHS, losartana", "https://www.nhs.uk/medicines/losartan/"],
  alendronato: ["NHS, ácido alendrônico", "https://www.nhs.uk/medicines/alendronic-acid/how-and-when-to-take-alendronic-acid/"], ferro: ["NHS, sulfato ferroso", "https://www.nhs.uk/medicines/ferrous-sulfate/"],
  sinvastatina: ["NHS, sinvastatina", "https://www.nhs.uk/medicines/simvastatin/"], atorvastatina: ["NHS, atorvastatina", "https://www.nhs.uk/medicines/atorvastatin/"], omeprazol: ["NHS, omeprazol", "https://www.nhs.uk/medicines/omeprazole/"],
} as const satisfies Record<string, readonly [string, string]>;
export type Fonte = keyof typeof FONTES;
/** O mesmo efeito vale para laranja-azeda, pomelo e tangelo, segundo a FDA. */
const TORANJA = ["toranja", "grapefruit", "pomelo", "tangelo", "laranja azeda", "laranja sevilha"];
const ALCOOL = ["alcool", "vinho", "cerveja", "cachaca", "caipirinha", "vodca", "vodka", "whisky", "uisque", "espumante", "licor", "chope"], SEM_ALCOOL = ["cerveja sem alcool", "vinagre de vinho"];
const LEITES = ["leite", "queijo", "iogurte", "requeijao", "ricota", "coalhada", "kefir", "mucarela", "mussarela", "parmesao"], SEM_LEITE = ["leite de coco", "queijo de soja"];
const SAL = ["sal light", "sal de potassio", "cloreto de potassio", "substituto de sal", "sal sem sodio"];
const toranja = (fonte: Fonte, texto = "A toranja pode aumentar os efeitos indesejados do remédio. Troque a fruta ou o suco."): Regra => ({ id: "toranja", termos: TORANJA, texto, fonte });
const potassio = (fonte: Fonte): Regra => ({ id: "sal", termos: SAL, texto: "Sal com potássio pode elevar o potássio no sangue junto com este remédio. Evite sem aval de quem prescreveu.", fonte });
export const REMEDIOS: Record<string, Remedio> = {
  varfarina: { nome: "Varfarina", nomes: ["varfarina", "marevan", "coumadin"], geral: [["Mantenha parecida, de uma semana para outra, a quantidade de verduras verde-escuras. Mudança grande no plano pede aviso a quem acompanha a coagulação.", "varfarina"]], regras: [
    { id: "vitamina-k", termos: ["brocolis", "espinafre", "couve", "couve manteiga", "rucula", "agriao", "acelga", "almeirao", "escarola", "mostarda folha", "taioba"], fora: ["couve flor"], texto: "Rico em vitamina K, que mexe com o efeito da varfarina. Pode comer: o que importa é não variar muito a quantidade.", fonte: "varfarina" },
    { id: "cranberry", termos: ["cranberry", "oxicoco"], texto: "Cranberry não combina com varfarina. Retire do plano.", fonte: "varfarina" }, toranja("varfarina", "Suco de toranja não combina com varfarina. Troque."),
    { id: "alcool", termos: ALCOOL, fora: SEM_ALCOOL, texto: "Bebida alcoólica em grande quantidade não combina com varfarina.", fonte: "varfarina" }] },
  levotiroxina: { nome: "Levotiroxina", nomes: ["levotiroxina", "puran", "puran t4", "euthyrox", "synthroid", "levoid"], regras: [], geral: [["Tomar em jejum, de 30 a 60 minutos antes da primeira refeição e de café ou chá.", "levotiroxina"], ["Suplemento de cálcio ou de ferro e antiácido atrapalham o remédio. Combine os horários com quem prescreveu.", "levotiroxina"]] },
  metformina: { nome: "Metformina", nomes: ["metformina", "glifage"], geral: [["Pode baixar a vitamina B12. Vale acompanhar nos exames.", "metformina"]], regras: [{ id: "alcool", termos: ALCOOL, fora: SEM_ALCOOL, texto: "Álcool aumenta o risco de efeito grave da metformina. Limite.", fonte: "metformina" }] },
  sinvastatina: { nome: "Sinvastatina", nomes: ["sinvastatina", "zocor"], regras: [toranja("sinvastatina", "Evite suco de toranja com sinvastatina.")] },
  atorvastatina: { nome: "Atorvastatina", nomes: ["atorvastatina", "lipitor"], regras: [toranja("atorvastatina", "Evite grande quantidade de suco de toranja com atorvastatina.")] },
  losartana: { nome: "Losartana", nomes: ["losartana", "losartan", "cozaar"], regras: [toranja("losartana", "Suco de toranja pode atrapalhar o efeito da losartana. Troque."), potassio("losartana")] },
  espironolactona: { nome: "Espironolactona", nomes: ["espironolactona", "aldactone"], regras: [{ id: "potassio", termos: ["banana", "abacate"], texto: "Rico em potássio, que este remédio já tende a elevar. Confira a quantidade e o exame de potássio.", fonte: "espironolactona" }, potassio("espironolactona")] },
  nifedipino: { nome: "Nifedipino", nomes: ["nifedipino", "nifedipina", "adalat"], regras: [toranja("fda")] },
  amiodarona: { nome: "Amiodarona", nomes: ["amiodarona", "ancoron"], regras: [toranja("fda")] },
  ciclosporina: { nome: "Ciclosporina", nomes: ["ciclosporina", "sandimmun"], regras: [toranja("fda")] },
  buspirona: { nome: "Buspirona", nomes: ["buspirona"], regras: [toranja("fda")] },
  budesonida: { nome: "Budesonida oral", nomes: ["budesonida", "entocort"], regras: [toranja("fda")] },
  fexofenadina: { nome: "Fexofenadina", nomes: ["fexofenadina", "allegra"], regras: [], geral: [["Tomar com água. Suco de toranja, laranja ou maçã diminui o efeito.", "fda"]] },
  metronidazol: { nome: "Metronidazol", nomes: ["metronidazol", "flagyl"], regras: [{ id: "alcool", termos: ALCOOL, fora: SEM_ALCOOL, texto: "Nada de álcool durante o tratamento e até 2 dias depois do fim.", fonte: "metronidazol" }] },
  ciprofloxacino: { nome: "Ciprofloxacino", nomes: ["ciprofloxacino", "ciprofloxacina", "cipro"], regras: [{ id: "calcio", termos: LEITES, fora: SEM_LEITE, texto: "Leite, queijo e bebida com cálcio adicionado ficam a pelo menos 2 horas do remédio.", fonte: "ciprofloxacino" }] },
  doxiciclina: { nome: "Doxiciclina", nomes: ["doxiciclina"], geral: [["Suplemento de ferro ou de zinco e antiácido atrapalham o remédio. Combine os horários com quem prescreveu.", "doxiciclina"]], regras: [{ id: "alcool", termos: ALCOOL, fora: SEM_ALCOOL, texto: "O álcool pode impedir a doxiciclina de funcionar.", fonte: "doxiciclina" }] },
  ferro: { nome: "Sulfato ferroso", nomes: ["sulfato ferroso", "ferro oral"], geral: [["Longe de café, chá, leite e ovo. De preferência em jejum, com água ou suco de laranja.", "ferro"]], regras: [] },
  alendronato: { nome: "Ácido alendrônico", nomes: ["alendronato", "acido alendronico", "alendronato de sodio", "fosamax"], regras: [], geral: [["Em jejum, só com água comum, 30 minutos antes de comer, beber ou tomar outro remédio.", "alendronato"]] },
  litio: { nome: "Lítio", nomes: ["litio", "carbonato de litio", "carbolitium"], regras: [], geral: [["Não reduza o sal de repente e mantenha a água em dia. Mudança na dieta pede aviso a quem prescreveu.", "litio"]] },
  omeprazol: { nome: "Omeprazol", nomes: ["omeprazol", "losec"], regras: [], geral: [["Com um ano ou mais de uso, a vitamina B12 pode cair. Vale acompanhar nos exames.", "omeprazol"]] },
};
export const Medicamento = z.object({ id: z.string().regex(/^[a-z0-9-]{1,60}$/), nome: z.string().trim().min(2).max(80) });
export const Medicamentos = z.array(Medicamento).max(30);
export type Medicamento = z.infer<typeof Medicamento>;
/** Remédio escrito à mão. "Puran T4 50 mcg" cai na levotiroxina e mantém o que a pessoa escreveu. */
export function lerRemedio(nome: string): Medicamento {
  const n = norm(nome), achado = Object.entries(REMEDIOS).find(([, r]) => r.nomes.some((x) => tem(n, x)));
  return { id: achado?.[0] ?? `x-${n.replace(/ /g, "-").slice(0, 56)}`, nome: nome.trim().slice(0, 80) };
}
export const conhecido = (m: Medicamento) => Object.hasOwn(REMEDIOS, m.id);
export type Aviso = { chave: string; remedio: string; alimento: string; onde: string; texto: string; fonte: Fonte };
export const orientacoesDe = (ms: Medicamento[]) => ms.flatMap((m) => (REMEDIOS[m.id]?.geral ?? []).map(([texto, fonte]) => ({ remedio: m.nome, texto, fonte })));
const limpa = (t: string, fora: string[] = []) => fora.reduce((x, f) => ` ${x} `.replaceAll(` ${f} `, " ").trim(), norm(t)).replace(/\b(?:sem|evite|evitar|zero|nada de) (?:o |a )?[a-z]+/g, " ").replace(/ +/g, " ").trim();
const casa = (r: Regra, nomes: string[]) => nomes.some((n) => { const t = limpa(n, r.fora); return r.termos.some((x) => tem(t, x)); });
/** A chave leva o alimento ou o texto: item novo no plano volta a avisar, mesmo com a conferência anterior. */
export function interacoesDoPlano(ms: Medicamento[], c: Conteudo, d: Despensa, condutas: { titulo: string; texto: string }[] = []): Aviso[] {
  const l: Aviso[] = [], textos: [string, string, string][] = [...c.refeicoes.flatMap((r) => r.opcoes.flatMap((o): [string, string, string][] => [[`${o.nome}. ${o.texto}`, "texto da refeição", r.nome || "Refeição sem nome"], [o.observacao, "observação", r.nome || "Refeição sem nome"]])),
    [c.observacoes, "observações gerais", "Plano"], ...condutas.map((x): [string, string, string] => [`${x.titulo}. ${x.texto}`, x.titulo, "Prescrições"])];
  for (const m of ms) for (const r of REMEDIOS[m.id]?.regras ?? []) {
    const base = { remedio: m.nome, texto: r.texto, fonte: r.fonte }, inicio = `remedio|${m.id}|${r.id}`;
    for (const x of c.refeicoes) for (const i of x.opcoes.flatMap((o) => o.itens.flatMap((y) => [y, ...y.subs]))) {
      const comida = d[i.id];
      if (comida && casa(r, [comida.nome, ...(comida.dentro ?? [])])) l.push({ ...base, chave: `${inicio}|${i.id}`, alimento: comida.nome, onde: x.nome || "Refeição sem nome" });
    }
    for (const [t, alimento, onde] of textos) if (t.trim() && casa(r, [t])) l.push({ ...base, chave: `${inicio}|texto|${marca(t)}`, alimento, onde });
  }
  return [...new Map(l.map((x) => [x.chave, x])).values()];
}
