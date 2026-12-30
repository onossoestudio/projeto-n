/** Do peso pronto para o peso cru, e o contrário. O plano fala do que vai ao prato, e a compra é do que sai do mercado.
    Cada fator é peso pronto dividido por peso cru, calculado com os pares cru e pronto da TACO, 4ª edição: carboidrato em arroz e feijões, proteína em carnes e peixes, que quase não se perdem no preparo.
    É estimativa. Muda com a água, o ponto e o corte. Feijão e lentilha contam com o caldo. */
const FATOR: Record<string, number> = {
  "Carne, bovina, acém, moído, cozido": 0.73, "Carne, bovina, acém, sem gordura, cozido": 0.76, "Carne, bovina, bucho, cozido": 0.95, "Carne, bovina, capa de contra-filé, com gordura, grelhada": 0.63, 
  "Carne, bovina, capa de contra-filé, sem gordura, grelhada": 0.61, "Carne, bovina, charque, cozido": 0.62, "Carne, bovina, contra-filé de costela, grelhado": 0.66, 
  "Carne, bovina, contra-filé, com gordura, grelhado": 0.65, "Carne, bovina, contra-filé, sem gordura, grelhado": 0.67, "Carne, bovina, costela, assada": 0.58, 
  "Carne, bovina, coxão duro, sem gordura, cozido": 0.67, "Carne, bovina, coxão mole, sem gordura, cozido": 0.66, "Carne, bovina, cupim, assado": 0.68, "Carne, bovina, filé mingnon, sem gordura, grelhado": 0.66, 
  "Carne, bovina, flanco, sem gordura, cozido": 0.68, "Carne, bovina, fraldinha, com gordura, cozida": 0.73, "Carne, bovina, fígado, grelhado": 0.69, "Carne, bovina, lagarto, cozido": 0.63, 
  "Carne, bovina, língua, cozida": 0.8, "Carne, bovina, maminha, grelhada": 0.68, "Carne, bovina, miolo de alcatra, sem gordura, grelhado": 0.68, "Carne, bovina, músculo, sem gordura, cozido": 0.69, 
  "Carne, bovina, paleta, sem gordura, cozida": 0.71, "Carne, bovina, patinho, sem gordura, grelhado": 0.61, "Carne, bovina, peito, sem gordura, cozido": 0.79, 
  "Carne, bovina, picanha, com gordura, grelhada": 0.71, "Carne, bovina, picanha, sem gordura, grelhada": 0.67, "Carne, bovina, seca, cozida": 0.73, "Frango, coração, grelhado": 0.56, 
  "Frango, coxa, com pele, assada": 0.6, "Frango, coxa, sem pele, cozida": 0.66, "Frango, inteiro, sem pele, assado": 0.73, "Frango, inteiro, sem pele, cozido": 0.82, 
  "Frango, peito, com pele, assado": 0.62, "Frango, peito, sem pele, cozido": 0.68, "Frango, peito, sem pele, grelhado": 0.67, "Frango, sobrecoxa, com pele, assada": 0.54, 
  "Frango, sobrecoxa, sem pele, assada": 0.6, "Lingüiça, frango, frita": 0.78, "Lingüiça, frango, grelhada": 0.78, "Lingüiça, porco, frita": 0.79, "Lingüiça, porco, grelhada": 0.69, 
  "Peru, congelado, assado": 0.69, "Porco, bisteca, frita": 0.64, "Porco, bisteca, grelhada": 0.74, "Porco, costela, assada": 0.6, "Porco, lombo, assado": 0.63, 
  "Porco, pernil, assado": 0.63, "Arroz, integral, cozido": 3, "Arroz, tipo 1, cozido": 2.81, "Arroz, tipo 2, cozido": 2.8, "Feijão, carioca, cozido": 4.5, 
  "Feijão, fradinho, cozido": 4.54, "Feijão, jalo, cozido": 3.73, "Feijão, preto, cozido": 4.2, "Feijão, rajado, cozido": 4.12, "Feijão, rosinha, cozido": 5.26, 
  "Feijão, roxo, cozido": 4.65, "Lentilha, cozida": 3.8, "Abadejo, filé, congelado, assado": 0.56, "Abadejo, filé, congelado, grelhado": 0.47, "Abadejo, filé, congelado,cozido": 0.68, 
  "Camarão, Rio Grande, grande, cozido": 0.53, "Cação, posta, cozida": 0.7, "Lambari, congelado, frito": 0.59, "Merluza, filé, assado": 0.62, "Merluza, filé, frito": 0.62, 
  "Pescada, branca, frita": 0.59, "Pescada, filé, frito": 0.58, "Pintado, assado": 0.51, "Pintado, grelhado": 0.6, "Salmão, sem pele, fresco, grelhado": 0.74,
};
const PRONTO = /,?\s*\b(cozid[oa]s?|grelhad[oa]s?|assad[oa]s?|frit[oa]s?|refogad[oa]s?)(\/10minutos)?\b/i, CRU = /,?\s*\bcr(?:u|ua|us|uas)\b$/i;
/** Alimento cadastrado pela nutricionista não está na tabela: vale o fator do meio da família. */
const FAMILIA: [RegExp, number][] = [[/^arroz\b/i, 2.81], [/^feij(ão|ao|ões|oes)\b/i, 4.5], [/^lentilhas?\b/i, 3.8], [/^(carne|bife|patinho|alcatra|músculo|musculo)\b/i, 0.68], [/^(frango|peito de frango|filé de frango|sobrecoxa)\b/i, 0.66], [/^(porco|lombo|pernil)\b/i, 0.64], [/^(peixe|tilápia|tilapia|merluza|pescada|salmão|salmao)\b/i, 0.62]];
/** Mistura, empanado e prato pronto não têm um cru só. */
const MISTURA = /milanesa|empanad|farinha|recheio|recheado|carreteiro|tropeiro|bolinho|almôndega/i;
const base = (nome: string) => nome.replace(PRONTO, "").replace(CRU, "").trim();
const CRUS = new Map<string, number>();
for (const [nome, f] of Object.entries(FATOR)) if (!CRUS.has(base(nome))) CRUS.set(base(nome), f);
export function fatorDe(nome: string): number | null {
  if (FATOR[nome]) return FATOR[nome];
  if (MISTURA.test(nome)) return null;
  if (CRU.test(nome)) return CRUS.get(base(nome)) ?? FAMILIA.find(([r]) => r.test(nome))?.[1] ?? null;
  return PRONTO.test(nome) ? (FAMILIA.find(([r]) => r.test(nome))?.[1] ?? null) : null;
}
/** `cru` é o que comprar. `pronto` só existe quando o preparo muda o peso. */
export type ItemCompra = { nome: string; cru: number; pronto: number | null };
/** Junta o mesmo alimento, venha ele cru ou pronto no plano, e soma os dois pesos. */
export function paraComprar(itens: { nome: string; gramas: number }[]): ItemCompra[] {
  const m = new Map<string, ItemCompra>();
  for (const { nome, gramas } of itens) {
    const f = fatorDe(nome), k = f ? base(nome) : nome, x = m.get(k) ?? { nome: k, cru: 0, pronto: f ? 0 : null }, cru = f && !CRU.test(nome) ? gramas / f : gramas;
    m.set(k, { nome: k, cru: x.cru + cru, pronto: f ? (x.pronto ?? 0) + cru * f : x.pronto });
  }
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
}
