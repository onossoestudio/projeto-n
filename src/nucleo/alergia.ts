import { z } from "zod";
import type { Conteudo, Despensa } from "./plano";

/**
 * Compara a ficha de alergias com o que foi prescrito. É um apoio por nome de alimento: não substitui a leitura do rótulo.
 * contem e pode travam a aprovação até a nutricionista confirmar. conferir só avisa.
 */
export type Nivel = "contem" | "pode" | "conferir";
export const NIVEL: Record<Nivel, string> = { contem: "Contém", pode: "Pode conter", conferir: "Vale conferir por" };
type Grupo = { nome: string; contem: string[]; pode?: string[]; conferir?: string[]; /** Expressões que parecem, mas não são. */ fora?: string[] };
const VEGETAIS = ["leite de coco", "leite de soja", "leite de amendoa", "leite de amendoas", "leite de aveia", "leite de arroz", "leite de castanha", "leite de castanhas", "manteiga de amendoim", "manteiga de cacau", "manteiga de castanha", "couve manteiga", "soja queijo", "queijo de soja", "iogurte de soja", "iogurte de coco"];
const MASSAS = ["pao", "paes", "biscoito", "bolacha", "bolo", "torrada", "panqueca", "pizza", "torta", "lasanha", "nhoque", "macarrao", "pastel", "empada", "coxinha", "croquete", "milanesa", "wafer", "waffle"];
const EMBUTIDOS = ["presunto", "apresuntado", "mortadela", "salsicha", "linguica", "salame", "hamburguer", "almondega", "nugget"];
const MOLUSCOS = ["mexilhao", "ostra", "lula", "polvo", "marisco", "vieira", "sururu", "berbigao", "caramujo", "escargot"];
const CRUSTACEOS = ["camarao", "camaroes", "caranguejo", "siri", "lagosta", "lagostim", "vatapa", "tacaca", "cuxa", "acaraje", "paella", "frutos do mar"];
const CASTANHAS = ["castanha", "castanha de caju", "castanha do brasil", "castanha do para", "amendoa", "avela", "noz", "nozes", "macadamia", "pistache", "pinoli", "nutella", "marzipa", "praline"];
/** "Torrada" e "chocolate" também descrevem outras coisas. Vale para todos os grupos. */
const ENGANOS = ["mandioca torrada", "farinha torrada", "amendoa torrada", "castanha torrada", "caju torrada", "soja torrada", "quinoa torrada", "aveia torrada", "semente torrada", "caqui chocolate", "fruta pao", "tomate pure", "pure de tomate"];
export const GRUPOS: Record<string, Grupo> = {
  leite: { nome: "Leite de vaca", contem: ["leite", "lactea", "lacteo", "queijo", "iogurte", "requeijao", "ricota", "mucarela", "mussarela", "mozarela", "parmesao", "provolone", "gorgonzola", "manteiga", "ghee", "coalhada", "kefir", "whey", "caseina", "caseinato", "lactoalbumina", "creme de leite", "nata", "petit suisse", "cream cheese", "milkshake", "sorvete", "brigadeiro", "pudim", "estrogonofe", "strogonoff", "molho branco"],
    pode: [...MASSAS, ...EMBUTIDOS, "chocolate", "achocolatado", "capuccino", "cappuccino", "margarina", "chantilly", "pure", "mingau", "curau", "canjica", "omelete", "vitamina de", "granola", "barra de cereal", "maria mole", "quindim", "baiao de dois", "salpicao"], fora: VEGETAIS },
  lactose: { nome: "Lactose (intolerância)", contem: ["leite", "lactea", "iogurte", "requeijao", "ricota", "creme de leite", "queijo minas", "petit suisse", "coalhada", "sorvete", "milkshake", "pudim", "brigadeiro", "estrogonofe", "strogonoff", "molho branco"],
    pode: ["chocolate", "achocolatado", "capuccino", "cappuccino", "pure", "mingau", "curau", "canjica", "whey", "vitamina de", "bolo"], conferir: ["sem lactose", "zero lactose", "queijo", "manteiga", "kefir", "parmesao", "chantilly", "margarina"], fora: VEGETAIS },
  ovo: { nome: "Ovo", contem: ["ovo", "gema", "omelete", "maionese", "quindim", "merengue", "suspiro", "albumina", "gemada", "milanesa", "bife a cavalo", "feijao tropeiro", "virado a paulista", "pudim", "salpicao"],
    pode: [...MASSAS.filter((m) => m !== "milanesa"), "hamburguer", "almondega", "nugget", "sorvete", "maria mole", "marshmallow", "yakisoba", "cuscuz paulista", "bolinho", "mousse"] },
  trigo: { nome: "Trigo ou glúten", contem: [...MASSAS, "trigo", "gluten", "centeio", "cevada", "malte", "farinha de rosca", "farinha lactea", "semola", "semolina", "triguilho", "seitan", "quibe", "kibe", "esfiha", "empadao", "tabule", "cerveja", "shoyu", "yakisoba", "cuscuz marroquino", "cream cracker"],
    pode: ["aveia", "granola", "barra de cereal", "cereal matinal", "mingau", "achocolatado", "almondega", "hamburguer", "nugget", "salsicha", "linguica", "caldo de carne", "caldo de galinha", "vatapa", "acaraje", "molho"],
    fora: ["pao de queijo", "biscoito polvilho", "biscoito de polvilho", "biscoito de arroz", "macarrao de arroz", "sem gluten"] },
  amendoim: { nome: "Amendoim", contem: ["amendoim", "pacoca", "pe de moleque", "vatapa", "satay"], pode: ["tremoco", "granola", "barra de cereal", "chocolate", ...CASTANHAS], conferir: ["soja", "lentilha", "ervilha", "grao de bico"], fora: ["pacoca de carne"] },
  castanhas: { nome: "Castanhas, nozes e amêndoas", contem: CASTANHAS, pode: ["granola", "barra de cereal", "chocolate", "panetone", "pesto", "vatapa", "amendoim"], conferir: ["pinhao", "gergelim", "coco"], fora: ["noz moscada"] },
  soja: { nome: "Soja", contem: ["soja", "shoyu", "tofu", "misso", "edamame", "tempeh", "natto", "yakisoba"], pode: [...MASSAS, ...EMBUTIDOS, "margarina", "maionese", "chocolate", "achocolatado", "caldo de carne", "caldo de galinha", "barra de cereal"], conferir: ["oleo de soja", "amendoim", "tremoco"], fora: ["oleo de soja"] },
  peixe: { nome: "Peixe", contem: ["peixe", "abadejo", "anchova", "aliche", "atum", "bacalhau", "cacao posta", "corimba", "corimbata", "corvina", "dourada de agua", "lambari", "linguado", "manjuba", "merluza", "panga", "pescada", "pescadinha", "pintado", "porquinho", "robalo", "salmao", "sardinha", "tainha", "tilapia", "truta", "tucunare", "caviar", "sushi", "sashimi", "surimi", "kani", "omega 3", "oleo de peixe"], pode: ["cuscuz paulista", "frutos do mar", "paella", "molho ingles"] },
  crustaceos: { nome: "Crustáceos, como camarão", contem: CRUSTACEOS, pode: ["cuscuz paulista", "yakisoba", "kani", "surimi"], conferir: MOLUSCOS },
  moluscos: { nome: "Moluscos, como lula e marisco", contem: [...MOLUSCOS, "frutos do mar", "paella"], conferir: ["camarao", "caranguejo", "siri", "lagosta"] },
  gergelim: { nome: "Gergelim", contem: ["gergelim", "tahine", "tahini", "homus", "hummus", "halva", "cuxa"], pode: ["pao", "granola", "barra de cereal", "biscoito"], conferir: ["castanha", "amendoim"] },
  latex: { nome: "Látex", contem: [], conferir: ["banana", "abacate", "kiwi", "castanha", "mamao", "maracuja", "figo", "manga", "abacaxi", "tomate", "batata inglesa"] },
};
export const Alergia = z.object({ id: z.string().regex(/^[a-z0-9-]{1,40}$/), nome: z.string().trim().min(2).max(60) });
export const Alergias = z.array(Alergia).max(30);
export type Alergia = z.infer<typeof Alergia>;
export const norm = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Alergia fora da lista entra pelo nome. */
export const outraAlergia = (nome: string): Alergia => ({ id: `x-${norm(nome).replace(/ /g, "-").slice(0, 36)}`, nome: nome.trim().slice(0, 60) });
function grupoDe(a: Alergia): Grupo {
  if (Object.hasOwn(GRUPOS, a.id)) return GRUPOS[a.id]!;
  const n = norm(a.nome), um = n.replace(/s$/, "");
  // "Camarão" escrito à mão também avisa sobre os outros do mesmo grupo.
  const irmaos = Object.values(GRUPOS).filter((g) => g.contem.includes(n) || g.contem.includes(um)).flatMap((g) => g.contem);
  return { nome: a.nome, contem: [...new Set([n, um])], conferir: irmaos.filter((t) => t !== n && t !== um) };
}
export const tem = (texto: string, termo: string) => new RegExp(`(?:^| )${termo}(?:s|es)?(?= |$)`).test(texto);
/** Primeiro termo que casa, do mais grave para o mais leve. */
export function conflito(a: Alergia, nomes: string[]): { nivel: Nivel; termo: string } | null {
  const g = grupoDe(a), ts = nomes.map(norm);
  for (const nivel of ["contem", "pode", "conferir"] as const) for (const inteiro of ts) {
    if (nivel !== "conferir" && a.id === "lactose" && /\b(?:sem|zero) lactose\b/.test(inteiro)) continue;
    // "Sem leite" no texto livre não é leite. Os nomes parecidos saem só da busca grave.
    const t = nivel === "conferir" ? inteiro : [...(g.fora ?? []), ...ENGANOS].reduce((x, f) => ` ${x} `.replaceAll(` ${f} `, " ").trim(), inteiro).replace(/\b(?:sem|zero|livre de|isento de|isenta de) (?:o |a )?[a-z]+/g, " ").replace(/ +/g, " ").trim();
    // Entre termos do mesmo nível, o mais específico dá o nome mais claro.
    const termo = (g[nivel] ?? []).filter((x) => tem(t, x)).sort((x, y) => y.length - x.length)[0];
    if (termo) return { nivel, termo };
  }
  return null;
}
export type Conflito = { chave: string; alergia: string; nivel: Nivel; termo: string; alimento: string; onde: string };
export const trava = (c: Conflito) => c.nivel !== "conferir";
export const marca = (t: string) => { let h = 5381; for (const c of norm(t)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };
/** Alimento, receita e o que há dentro dela. */
export const conflitosDaComida = (as: Alergia[], c: { id: string; nome: string; dentro?: string[] }, onde = ""): Conflito[] =>
  as.flatMap((a) => { const x = conflito(a, [c.nome, ...(c.dentro ?? [])]); return x ? [{ chave: `${a.id}|${c.id}|${x.nivel}|${x.termo}`, alergia: a.nome, ...x, alimento: c.nome, onde }] : []; });
/** Texto livre: a chave muda quando o texto muda, então a confirmação antiga deixa de valer. */
const doTexto = (as: Alergia[], texto: string, alimento: string, onde: string): Conflito[] => !texto.trim() ? [] :
  as.flatMap((a) => { const x = conflito(a, [texto]); return x ? [{ chave: `${a.id}|texto|${marca(texto)}|${x.termo}`, alergia: a.nome, ...x, alimento, onde }] : []; });
export function conflitosDoPlano(as: Alergia[], c: Conteudo, d: Despensa, condutas: { titulo: string; texto: string }[] = []): Conflito[] {
  if (!as.length) return [];
  const l = [...c.refeicoes.flatMap((r) => { const onde = r.nome || "Refeição sem nome"; return r.opcoes.flatMap((o) => [
    ...o.itens.flatMap((i) => [i, ...i.subs]).flatMap((i) => (d[i.id] ? conflitosDaComida(as, d[i.id]!, onde) : [])),
    ...doTexto(as, `${o.nome}. ${o.texto}`, "texto da refeição", onde), ...doTexto(as, o.observacao, "observação", onde)]); }),
    ...doTexto(as, c.observacoes, "observações gerais", "Plano"), ...condutas.flatMap((x) => doTexto(as, `${x.titulo}. ${x.texto}`, x.titulo, "Prescrições"))];
  return [...new Map(l.map((x) => [x.chave, x])).values()].sort((a, b) => ["contem", "pode", "conferir"].indexOf(a.nivel) - ["contem", "pode", "conferir"].indexOf(b.nivel));
}
export const frase = (c: Conflito) => `${NIVEL[c.nivel]} ${c.nivel === "conferir" ? "alergia a " : ""}${c.alergia.toLowerCase()}`;

/** Para quem acompanha sem falar de peso: o texto que sai para a pessoa não deveria citar estes números. */
export const citaPeso = (t: string) => /\b(?:peso|imc|calorias?|kcal|emagre\w*|engord\w*|balan[çc]a|\d+(?:[.,]\d+)? ?(?:kg|quilos?))(?![\p{L}])/iu.test(t);
