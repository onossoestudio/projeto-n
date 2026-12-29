import type { Pergunta } from "./formulario";
import type { Valores } from "./nutrientes";
import type { Conteudo, Refeicao } from "./plano";
import type { TipoModelo } from "./biblioteca";

/** Conteúdo pronto da Biblioteca, escrito por nós. É ponto de partida: a nutricionista muda, exclui e assina o que usar. */
export type Base = Record<string, { id: string; n: Valores; medidas: { nome: string; gramas: number }[] }>;

const FRACAO: Record<string, string> = { "0.5": "½" };
/** "3 ½ colheres de sopa", a partir do peso. Vazio quando o alimento não tem medida ou quando a conta ficaria estranha. */
export function medidaDe(gramas: number, m?: { nome: string; gramas: number }): string {
  const n = m ? Math.round((gramas / m.gramas) * 2) / 2 : 0;
  if (!m || n < 0.5) return "";
  const [primeira, ...resto] = m.nome.split(" "), inteiro = Math.floor(n), quanto = [inteiro || "", FRACAO[String(n - inteiro)] ?? ""].filter(Boolean).join(" ");
  return `${quanto} ${n > 1 ? primeira + (/r$/.test(primeira!) ? "es" : "s") : primeira} ${resto.join(" ")}`.trim();
}
const redondo = (g: number) => (g < 20 ? Math.max(1, Math.round(g)) : Math.round(g / 5) * 5);

/** Grupos e energia por porção do Guia alimentar para a população brasileira, Ministério da Saúde, 2006, Anexos B e C. Os gramas igualam essa energia pela TACO. */
export const FONTE_GRUPOS = "Grupos, energia por porção e medidas caseiras: Guia alimentar para a população brasileira, Ministério da Saúde, 2006, com tabela de Sonia Tucunduva Philippi (FSP/USP). Gramas ajustados à energia da TACO.";
export const GRUPOS: { nome: string; kcal: number; itens: string[] }[] = [
  { nome: "Arroz, pães, massas, batata e mandioca", kcal: 150, itens: ["Arroz, tipo 1, cozido", "Arroz, integral, cozido", "Batata, inglesa, cozida", "Batata, doce, cozida", "Mandioca, cozida", "Cará, cozido", "Polenta, pré-cozida", "Pão, trigo, francês", "Pão, trigo, forma, integral", "Pão, de queijo, assado", "Torrada, pão francês", "Biscoito, salgado, cream cracker", "Biscoito, doce, maisena", "Aveia, flocos, crua", "Cereal matinal, milho", "Farinha, de mandioca, torrada", "Milho, verde, enlatado, drenado"] },
  { nome: "Verduras e legumes", kcal: 15, itens: ["Abóbora, cabotian, cozida", "Abobrinha, italiana, cozida", "Acelga, crua", "Agrião, cru", "Alface, crespa, crua", "Berinjela, cozida", "Beterraba, cozida", "Beterraba, crua", "Brócolis, cozido", "Cenoura, cozida", "Cenoura, crua", "Chuchu, cozido", "Couve-flor, cozida", "Pepino, cru", "Pimentão, verde, cru", "Rabanete, cru", "Repolho, branco, cru", "Repolho, roxo, cru", "Rúcula, crua", "Tomate, com semente, cru"] },
  { nome: "Frutas", kcal: 70, itens: ["Abacate, cru", "Abacaxi, cru", "Acerola, crua", "Ameixa, crua", "Banana, prata, crua", "Caju, cru", "Caqui, chocolate, cru", "Carambola, crua", "Goiaba, vermelha, com casca, crua", "Jabuticaba, crua", "Kiwi, cru", "Laranja, pêra, crua", "Maçã, Fuji, com casca, crua", "Mamão, Formosa, cru", "Mamão, Papaia, cru", "Manga, Haden, crua", "Melancia, crua", "Melão, cru", "Mexerica, Rio, crua", "Morango, cru", "Pêra, Williams, crua", "Pêssego, Aurora, cru", "Uva, Itália, crua"] },
  { nome: "Feijões", kcal: 55, itens: ["Feijão, carioca, cozido", "Feijão, preto, cozido", "Feijão, jalo, cozido", "Feijão, rajado, cozido", "Feijão, roxo, cozido", "Lentilha, cozida"] },
  { nome: "Leites, queijos e iogurtes", kcal: 120, itens: ["Iogurte, natural", "Iogurte, natural, desnatado", "Leite, de cabra", "Leite, de vaca, integral, pó", "Leite, de vaca, desnatado, pó", "Queijo, minas, frescal", "Queijo, mozarela", "Queijo, prato", "Queijo, parmesão", "Queijo, ricota", "Queijo, requeijão, cremoso"] },
  { nome: "Carnes e ovos", kcal: 190, itens: ["Carne, bovina, contra-filé, sem gordura, grelhado", "Carne, bovina, patinho, sem gordura, grelhado", "Carne, bovina, acém, moído, cozido", "Carne, bovina, fígado, grelhado", "Carne, bovina, seca, cozida", "Frango, peito, sem pele, grelhado", "Frango, sobrecoxa, sem pele, assada", "Merluza, filé, assado", "Ovo, de galinha, inteiro, cozido/10minutos", "Sardinha, conserva em óleo", "Atum, conserva em óleo", "Peru, congelado, assado"] },
  { nome: "Óleos e gorduras", kcal: 73, itens: ["Azeite, de oliva, extra virgem", "Azeite, de dendê", "Óleo, de canola", "Óleo, de girassol", "Óleo, de milho", "Óleo, de soja", "Manteiga, com sal"] },
  { nome: "Açúcares e doces", kcal: 110, itens: ["Açúcar, cristal", "Açúcar, refinado", "Açúcar, mascavo", "Mel, de abelha", "Melado", "Doce, de leite, cremoso", "Goiaba, doce em pasta"] },
];
/** Alimento que a tabela não tem fica fora, em vez de entrar com peso inventado. */
export const itensDoGrupo = (g: (typeof GRUPOS)[number], b: Base) => g.itens.flatMap((nome) => {
  const a = b[nome];
  if (!a?.n.kcal) return [];
  const gramas = redondo((g.kcal / a.n.kcal) * 100);
  return [{ id: a.id, tipo: "alimento" as const, gramas, medida: medidaDe(gramas, a.medidas[0]) }];
});

type Prato = [alimento: string, gramas: number];
type Cardapio = { nome: string; perfil: string; refeicoes: [nome: string, hora: string, modelo: string, pratos: Prato[]][] };
export const CARDAPIOS: Cardapio[] = [
  { nome: "Dia brasileiro", perfil: "Adultos, com carnes", refeicoes: [
    ["Café da manhã", "07:30", "Café da manhã com pão e ovo", [["Pão, trigo, francês", 50], ["Ovo, de galinha, inteiro, cozido/10minutos", 45], ["Mamão, Formosa, cru", 160]]],
    ["Lanche da manhã", "10:00", "Lanche de banana e castanha", [["Banana, prata, crua", 86], ["Castanha-do-Brasil, crua", 12]]],
    ["Almoço", "12:30", "Almoço com frango grelhado", [["Arroz, tipo 1, cozido", 125], ["Feijão, carioca, cozido", 86], ["Frango, peito, sem pele, grelhado", 100], ["Alface, crespa, crua", 40], ["Tomate, com semente, cru", 60], ["Azeite, de oliva, extra virgem", 7.6], ["Laranja, pêra, crua", 137]]],
    ["Lanche da tarde", "16:00", "Lanche de iogurte com aveia e morango", [["Iogurte, natural", 220], ["Aveia, flocos, crua", 15], ["Morango, cru", 96]]],
    ["Jantar", "19:30", "Jantar com carne e legumes", [["Arroz, integral, cozido", 99], ["Feijão, preto, cozido", 80], ["Carne, bovina, patinho, sem gordura, grelhado", 64], ["Brócolis, cozido", 53.2], ["Cenoura, crua", 38], ["Azeite, de oliva, extra virgem", 7.6]]],
  ] },
  { nome: "Dia ovolactovegetariano", perfil: "Adultos, sem carnes", refeicoes: [
    ["Café da manhã", "07:30", "Café da manhã com pão integral e queijo", [["Pão, trigo, forma, integral", 43], ["Queijo, minas, frescal", 40], ["Mamão, Papaia, cru", 141.5]]],
    ["Lanche da manhã", "10:00", "Lanche de maçã e castanha", [["Maçã, Fuji, com casca, crua", 130], ["Castanha-do-Brasil, crua", 12]]],
    ["Almoço", "12:30", "Almoço com ovos e feijão", [["Arroz, integral, cozido", 132], ["Feijão, preto, cozido", 160], ["Ovo, de galinha, inteiro, cozido/10minutos", 90], ["Couve, manteiga, refogada", 42], ["Tomate, com semente, cru", 60], ["Azeite, de oliva, extra virgem", 7.6], ["Abacaxi, cru", 130]]],
    ["Lanche da tarde", "16:00", "Lanche de iogurte com banana e aveia", [["Iogurte, natural", 220], ["Aveia, flocos, crua", 30], ["Banana, prata, crua", 86]]],
    ["Jantar", "19:30", "Jantar com lentilha e batata-doce", [["Batata, doce, cozida", 150], ["Lentilha, cozida", 144], ["Abobrinha, italiana, cozida", 81], ["Queijo, minas, frescal", 40], ["Azeite, de oliva, extra virgem", 7.6]]],
  ] },
];
export const FAIXAS = [1500, 1800, 2100];
export const AVISO_PLANO = "Ponto de partida para adultos sem restrição. Confira alergias, exames, rotina e a meta da pessoa antes de liberar.";
const energia = (r: Refeicao[], b: Base) => { const por = Object.fromEntries(Object.values(b).map((a) => [a.id, a.n.kcal ?? 0])); return r.reduce((t, x) => t + x.opcoes[0]!.itens.reduce((s, i) => s + ((por[i.id] ?? 0) * i.gramas) / 100, 0), 0); };
/** Uma refeição do cardápio, com cada alimento em meias medidas para a pessoa conseguir servir. */
export function montarRefeicao([nome, hora, , pratos]: Cardapio["refeicoes"][number], b: Base, fator = 1): Refeicao {
  const chave = nome.normalize("NFD").toLowerCase().replace(/[^a-z]/g, "").slice(0, 20);
  return { id: chave, nome, hora, opcoes: [{ id: "a", nome: "", texto: "", foto: null, observacao: "", itens: pratos.flatMap(([p, g], i) => {
    const a = b[p], m = a?.medidas[0];
    if (!a) return [];
    const gramas = m ? Math.round(Math.max(0.5, Math.round(((g * fator) / m.gramas) * 2) / 2) * m.gramas * 10) / 10 : redondo(g * fator);
    return [{ chave: `${chave}${i}`, tipo: "alimento" as const, id: a.id, gramas, medida: medidaDe(gramas, m), subs: [] }];
  }) }] };
}
/** O arredondamento em meias medidas tira o total do lugar, então procura o fator que chega mais perto da meta. */
export function montarPlano(c: Cardapio, kcal: number, b: Base): Conteudo {
  const base = energia(c.refeicoes.map((r) => montarRefeicao(r, b)), b);
  let melhor: Refeicao[] = [], perto = Infinity;
  for (let d = -30; d <= 30; d++) {
    const r = c.refeicoes.map((x) => montarRefeicao(x, b, (kcal / base) * (1 + d / 100))), longe = Math.abs(energia(r, b) - kcal);
    if (longe < perto) { perto = longe; melhor = r; }
  }
  // Sobra pequena: mexe meia medida em um alimento por vez, uma vez em cada.
  const itens = melhor.flatMap((r) => r.opcoes[0]!.itens), porId = Object.fromEntries(Object.values(b).map((a) => [a.id, a])), mexidos = new Set<string>();
  for (let falta = kcal - energia(melhor, b); Math.abs(falta) > kcal * 0.02; falta = kcal - energia(melhor, b)) {
    const troca = itens.flatMap((i) => { const a = porId[i.id]!, m = a.medidas[0]; if (!m || mexidos.has(i.chave)) return []; const g = i.gramas + (Math.sign(falta) * m.gramas) / 2; return g < m.gramas / 2 ? [] : [{ i, g, m, resta: Math.abs(falta - ((a.n.kcal ?? 0) * (g - i.gramas)) / 100) }]; }).sort((x, y) => x.resta - y.resta)[0];
    if (!troca || troca.resta >= Math.abs(falta)) break;
    mexidos.add(troca.i.chave); troca.i.gramas = Math.round(troca.g * 10) / 10; troca.i.medida = medidaDe(troca.g, troca.m);
  }
  return { refeicoes: melhor, agua: null, observacoes: "" };
}

export const RECEITAS: { nome: string; rendimento: number; porcao: string; tags: string[]; ingredientes: Prato[]; preparo: string }[] = [
  { nome: "Omelete de forno com legumes", rendimento: 2, porcao: "pedaço", tags: ["café da manhã", "jantar", "sem glúten"], ingredientes: [["Ovo, de galinha, inteiro, cru", 200], ["Tomate, com semente, cru", 80], ["Espinafre, Nova Zelândia, cru", 60], ["Cebola, crua", 30], ["Azeite, de oliva, extra virgem", 5]], preparo: "1. Aqueça o forno a 180 °C e unte uma forma pequena com o azeite.\n2. Pique os legumes e espalhe na forma.\n3. Bata os ovos com uma pitada de sal e despeje por cima.\n4. Asse por cerca de 20 minutos, até firmar no centro." },
  { nome: "Panqueca de banana e aveia", rendimento: 1, porcao: "unidade", tags: ["café da manhã", "sem lactose"], ingredientes: [["Banana, prata, crua", 86], ["Ovo, de galinha, inteiro, cru", 50], ["Aveia, flocos, crua", 30]], preparo: "1. Amasse a banana e misture com o ovo e a aveia.\n2. Despeje em frigideira antiaderente já quente, em fogo baixo.\n3. Vire quando as bordas soltarem e doure o outro lado." },
  { nome: "Aveia de geladeira com morango", rendimento: 1, porcao: "pote", tags: ["café da manhã", "lanche"], ingredientes: [["Iogurte, natural", 170], ["Aveia, flocos, crua", 30], ["Morango, cru", 100]], preparo: "1. Misture o iogurte e a aveia em um pote com tampa.\n2. Cubra com o morango picado.\n3. Deixe na geladeira da noite para a manhã. Consuma em até 2 dias." },
  { nome: "Frango desfiado cremoso", rendimento: 4, porcao: "porção", tags: ["almoço", "marmita", "sem glúten"], ingredientes: [["Frango, peito, sem pele, cru", 500], ["Tomate, com semente, cru", 160], ["Iogurte, natural", 100], ["Cebola, crua", 80], ["Azeite, de oliva, extra virgem", 8]], preparo: "1. Cozinhe o frango em água com sal até ficar macio e desfie.\n2. Refogue a cebola no azeite, junte o tomate picado e deixe apurar.\n3. Acrescente o frango. Desligue o fogo e misture o iogurte." },
  { nome: "Carne moída com legumes", rendimento: 5, porcao: "porção", tags: ["almoço", "marmita", "sem glúten"], ingredientes: [["Carne, bovina, patinho, sem gordura, cru", 500], ["Tomate, com semente, cru", 160], ["Cenoura, crua", 150], ["Chuchu, cru", 150], ["Cebola, crua", 80], ["Óleo, de canola", 8]], preparo: "1. Doure a cebola no óleo e junte a carne, soltando com a colher.\n2. Quando a carne secar, acrescente a cenoura e o chuchu em cubos pequenos.\n3. Some o tomate e meio copo de água. Tampe e cozinhe até os legumes ficarem macios." },
  { nome: "Peixe assado com batata", rendimento: 4, porcao: "prato", tags: ["almoço", "jantar", "sem glúten"], ingredientes: [["Merluza, filé, cru", 600], ["Batata, inglesa, crua", 600], ["Tomate, com semente, cru", 200], ["Cebola, crua", 100], ["Azeite, de oliva, extra virgem", 16]], preparo: "1. Corte a batata em rodelas finas e cozinhe por 5 minutos.\n2. Monte em camadas: batata, cebola, peixe temperado e tomate.\n3. Regue com o azeite e asse a 200 °C por cerca de 30 minutos." },
  { nome: "Arroz com lentilha", rendimento: 5, porcao: "porção", tags: ["almoço", "vegana", "sem glúten"], ingredientes: [["Arroz, tipo 1, cru", 150], ["Lentilha, crua", 100], ["Cebola, crua", 160], ["Azeite, de oliva, extra virgem", 16]], preparo: "1. Doure a cebola fatiada no azeite, em fogo baixo, e reserve metade.\n2. Junte a lentilha e 3 copos de água. Cozinhe por 10 minutos.\n3. Acrescente o arroz e o sal. Cozinhe até secar.\n4. Sirva com a cebola reservada." },
  { nome: "Salada de feijão-fradinho", rendimento: 4, porcao: "porção", tags: ["almoço", "vegana", "sem glúten"], ingredientes: [["Feijão, fradinho, cozido", 400], ["Tomate, com semente, cru", 160], ["Cebola, crua", 60], ["Limão, tahiti, cru", 30], ["Azeite, de oliva, extra virgem", 16], ["Salsa, crua", 10]], preparo: "1. Escorra bem o feijão já cozido e frio.\n2. Misture o tomate, a cebola e a salsa picados.\n3. Tempere com o suco do limão, o azeite e sal. Sirva gelada." },
  { nome: "Creme de abóbora", rendimento: 4, porcao: "prato fundo", tags: ["jantar", "vegana", "sem glúten"], ingredientes: [["Abóbora, cabotian, crua", 800], ["Cebola, crua", 80], ["Azeite, de oliva, extra virgem", 12], ["Alho, cru", 6]], preparo: "1. Refogue a cebola e o alho no azeite.\n2. Junte a abóbora em cubos, cubra com água e cozinhe até amaciar.\n3. Bata até ficar liso, ajuste a água e o sal." },
  { nome: "Legumes de forno", rendimento: 4, porcao: "porção", tags: ["acompanhamento", "vegana", "sem glúten"], ingredientes: [["Abobrinha, italiana, crua", 300], ["Berinjela, crua", 300], ["Cenoura, crua", 200], ["Pimentão, vermelho, cru", 100], ["Azeite, de oliva, extra virgem", 16]], preparo: "1. Corte tudo em pedaços do mesmo tamanho.\n2. Tempere com o azeite, sal e ervas, sem amontoar na forma.\n3. Asse a 200 °C por cerca de 35 minutos, virando na metade do tempo." },
  { nome: "Pasta de grão-de-bico", rendimento: 10, porcao: "porção", tags: ["lanche", "vegana", "sem glúten"], ingredientes: [["Grão-de-bico, cru", 200], ["Limão, tahiti, cru", 60], ["Gergelim, semente", 30], ["Azeite, de oliva, extra virgem", 16], ["Alho, cru", 6]], preparo: "1. Deixe o grão-de-bico de molho por 12 horas, troque a água e cozinhe até ficar bem macio.\n2. Bata com o suco do limão, o gergelim, o alho e o azeite.\n3. Ponha água do cozimento aos poucos, até virar creme. Guarde por até 4 dias na geladeira." },
  { nome: "Bolo de banana e aveia", rendimento: 12, porcao: "fatia", tags: ["lanche", "sem açúcar adicionado"], ingredientes: [["Banana, nanica, crua", 300], ["Aveia, flocos, crua", 200], ["Ovo, de galinha, inteiro, cru", 150], ["Óleo, de canola", 30], ["Fermento em pó, químico", 10]], preparo: "1. Bata as bananas maduras, os ovos e o óleo.\n2. Misture a aveia e, por último, o fermento.\n3. Asse em forma untada a 180 °C por cerca de 35 minutos." },
];

const p = (id: string, texto: string, tipo: Pergunta["tipo"] = "longo", opcoes?: string[]): Pergunta => ({ id, texto, tipo, ...(opcoes && { opcoes }) });
type Pronto = { tipo: TipoModelo; nome: string; perfil?: string; instrucoes?: string; conteudo: Record<string, unknown> };
const texto = (tipo: TipoModelo, nome: string, perfil: string, ...linhas: string[]): Pronto => ({ tipo, nome, perfil, conteudo: { texto: linhas.join("\n") } });
const suplemento = (nome: string, forma: string, objetivo: string, cuidado: string): Pronto => ({ tipo: "suplemento", nome, perfil: "Adultos", instrucoes: `A dose fica em branco de propósito: quem define é a nutricionista. ${cuidado}`, conteudo: { prescricao: { forma, via: "Oral", objetivo } } });
export const PRONTOS: Pronto[] = [
  texto("orientacao", "Como montar o prato", "Todos", "Use o prato como guia no almoço e no jantar.", "- Metade com verduras e legumes, crus e cozidos", "- Um quarto com arroz, batata, mandioca ou massa", "- Um quarto com feijão e uma porção de carne, peixe, ovo ou outra fonte de proteína", "- Fruta de sobremesa", "Comece pela salada e sirva-se uma vez, com calma."),
  texto("orientacao", "Água ao longo do dia", "Todos", "- Tome um copo ao acordar", "- Deixe uma garrafa à vista no trabalho", "- Beba entre as refeições, sem esperar a sede", "- Aumente nos dias quentes e de treino", "A cor da urina ajuda: clara costuma indicar boa hidratação."),
  texto("orientacao", "Compras e leitura de rótulos", "Todos", "- Vá com lista e sem fome", "- Comece por frutas, verduras, legumes, grãos e ovos", "- Leia os ingredientes: eles aparecem do maior para o menor", "- Olhe o selo de alto em açúcar, gordura saturada ou sódio na frente da embalagem", "- Compare produtos pela coluna de 100 g"),
  texto("orientacao", "Comer fora de casa", "Todos", "- Dê uma volta no bufê antes de se servir", "- Escolha uma fonte de carboidrato e uma de proteína", "- Prefira preparos grelhados, assados ou cozidos", "- Peça molhos à parte", "- Uma refeição diferente não estraga a semana: siga o plano na próxima"),
  texto("orientacao", "Intestino mais regular", "Adultos", "- Aumente as fibras aos poucos: frutas com bagaço, verduras, feijão e aveia", "- Beba mais água junto com esse aumento", "- Reserve um horário tranquilo para ir ao banheiro, sem segurar a vontade", "- Caminhe todos os dias, se puder", "Procure atendimento se houver sangue, dor forte ou mudança que não passa."),
  texto("orientacao", "Fome, vontade e saciedade", "Adultos", "Antes de comer, pare um instante e repare.", "- A fome cresce devagar e aceita vários alimentos", "- A vontade vem de repente e pede algo específico", "- Coma sentado, sem tela, e pouse o talher entre as garfadas", "- Pare quando estiver satisfeito, não cheio", "Comer por vontade também faz parte. O objetivo é perceber, não se cobrar."),
  texto("orientacao", "Sono e alimentação", "Adultos", "- Jante de 2 a 3 horas antes de deitar", "- Evite café, chá-preto, mate e energético a partir do meio da tarde", "- Reduza o álcool: ele piora a qualidade do sono", "- Mantenha horários parecidos, também no fim de semana"),
  texto("orientacao", "Antes e depois do treino", "Praticantes de atividade física", "- Antes: carboidrato de fácil digestão, com pouca gordura e pouca fibra", "- Quanto mais perto do treino, menor a porção", "- Depois: refeição com carboidrato e proteína", "- Beba água antes, durante e depois", "Teste no treino, nunca pela primeira vez no dia da prova."),
  texto("orientacao", "Marmita segura", "Todos", "- Lave as mãos, os utensílios e a bancada", "- Guarde a comida pronta na geladeira em até 2 horas", "- Use em até 3 dias ou congele, com a data no pote", "- Descongele na geladeira e aqueça até sair vapor", "- Leve em bolsa térmica com gelo"),
  texto("mensagem", "Confirmar consulta", "Todos", "Oi, {nome}! Passando para confirmar seu horário. Posso contar com você?"),
  texto("mensagem", "Convite para o retorno", "Todos", "Oi, {nome}! Já está na época do seu retorno. Quer que eu veja um horário para você?"),
  texto("mensagem", "Remarcar horário", "Todos", "Oi, {nome}! Vou precisar mudar nosso horário e peço desculpas pelo transtorno. Qual dia fica melhor para você?"),
  texto("mensagem", "Lembrar da pré-consulta", "Todos", "Oi, {nome}! Enviei um link com algumas perguntas para adiantar nossa conversa. Consegue responder antes do nosso horário?"),
  texto("mensagem", "Horário perdido", "Todos", "Oi, {nome}! Senti sua falta no horário de hoje. Está tudo bem? Quando quiser, marcamos outro."),
  texto("mensagem", "Aniversário", "Todos", "Oi, {nome}! Feliz aniversário! Desejo um ano leve e com saúde."),
  ...([["Rotina do adulto", ["Hemograma completo", "Glicemia de jejum", "Hemoglobina glicada", "Colesterol total e frações", "Triglicerídeos", "Ureia", "Creatinina", "TGO", "TGP", "TSH", "Vitamina D (25-hidroxi)", "Vitamina B12", "Ferritina"]],
    ["Ferro e anemia", ["Hemograma completo", "Ferritina", "Ferro sérico", "Transferrina", "Saturação de transferrina", "Vitamina B12", "Ácido fólico"]],
    ["Glicose e lipídios", ["Glicemia de jejum", "Hemoglobina glicada", "Insulina de jejum", "Colesterol total e frações", "Triglicerídeos"]],
    ["Fígado e rins", ["TGO", "TGP", "Gama GT", "Ureia", "Creatinina", "Ácido úrico", "Sódio", "Potássio"]],
    ["Vegetarianos", ["Hemograma completo", "Ferritina", "Vitamina B12", "Homocisteína", "Vitamina D (25-hidroxi)", "Zinco sérico"]]] as [string, string[]][]).map(([nome, l]) => texto("pedido_exames", nome, "Adultos", ...l)),
  texto("documento", "Declaração de acompanhamento", "Todos", "Declaro que {paciente} está em acompanhamento nutricional comigo desde [data de início].", "", "Documento emitido a pedido da pessoa interessada, em {data}."),
  texto("documento", "Orientação para a escola", "Crianças", "À equipe da escola,", "", "{paciente} está em acompanhamento nutricional. Peço atenção a estes pontos:", "", "- [cuidado ou restrição]", "- [substituição permitida]", "", "Em caso de dúvida ou reação, avisem a família no mesmo momento."),
  texto("documento", "Acordo de acompanhamento", "Todos", "# O que está incluído", "", "[consultas, retornos e canais de contato]", "", "# O que combinamos", "", "- Remarcações com [prazo] de antecedência", "- Respostas a mensagens em [dias e horários]", "", "# Limites", "", "Mensagem não substitui consulta nem atendimento de urgência."),
  { tipo: "pre_consulta", nome: "Primeira consulta", perfil: "Adultos", conteudo: { perguntas: [p("motivo", "O que você espera da consulta?"), p("saude", "Tem alguma doença ou diagnóstico? Qual?"), p("remedios", "Usa medicamentos ou suplementos? Quais e em que dose?"), p("alergias", "Tem alergia ou intolerância a algum alimento?"), p("rotina", "Como é a sua rotina, do acordar ao dormir?"), p("ontem", "O que comeu e bebeu ontem, com horários?"), p("naocome", "O que você não come de jeito nenhum?"), p("treino", "Pratica atividade física? Qual e quantas vezes por semana?"), p("sono", "Como avalia o seu sono?", "escala"), p("cozinha", "Quem cozinha na sua casa?", "texto")] } },
  { tipo: "pre_consulta", nome: "Antes do retorno", perfil: "Todos", conteudo: { perguntas: [p("bom", "O que funcionou bem desde a última consulta?"), p("dificil", "O que foi mais difícil?"), p("adesao", "Quanto conseguiu seguir do combinado?", "escala"), p("mudou", "Mudou algo na saúde, nos medicamentos ou na rotina?"), p("proximo", "O que você gostaria de ajustar?")] } },
  suplemento("Creatina", "Pó", "Apoio ao ganho de força e massa muscular", "Confira a função renal e a hidratação."),
  suplemento("Proteína do soro do leite", "Pó", "Completar a proteína do dia", "Confira alergia à proteína do leite, intolerância à lactose e função renal."),
  suplemento("Vitamina D", "Cápsula ou gotas", "Corrigir ou manter o nível de vitamina D", "Use a dosagem de 25-hidroxi vitamina D como base."),
  suplemento("Ômega 3", "Cápsula", "Completar o consumo de EPA e DHA", "Confira alergia a peixe e uso de anticoagulante."),
  suplemento("Vitamina B12", "Comprimido ou gotas", "Corrigir ou prevenir deficiência", "Atenção a vegetarianos, idosos e quem usa metformina."),
  suplemento("Fibras solúveis", "Pó", "Ajudar o funcionamento do intestino", "Aumente aos poucos, junto com a água."),
];
