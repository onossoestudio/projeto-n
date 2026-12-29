/** Preço na tela: pontos de milhar, vírgula e até dois centavos. O R$ fica fora do texto. */
const agrupar = (n: string) => n.replace(/\B(?=(\d{3})+$)/g, ".");
export const precoTexto = (v: number | string | null | undefined) => {
  if (v === null || v === undefined || v === "" || !Number.isFinite(Number(v))) return "";
  const [i, c] = Number(v).toFixed(2).split(".") as [string, string];
  return agrupar(i) + (c === "00" ? "" : `,${c}`);
};
/** Ponto seguido de até dois números, como em 12.50: pode ser centavo ou milhar ainda no meio. */
const NO_MEIO = /^\d{1,7}\.\d{0,2}$/;
/** O que fica no campo depois de cada tecla ou colagem. Letra e símbolo não entram. */
export function digitarPreco(antes: string, agora: string) {
  let t = agora.replace(/[^\d.,]/g, "");
  if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(t)) t = t.replace(/,/g, "").replace(".", ",");
  if (NO_MEIO.test(t)) {
    if (NO_MEIO.test(antes) || t === `${antes}.`) return t;
    if (t.length > antes.length + 1) return digitarPreco("", t.replace(".", ","));
  }
  t = t.replace(/\./g, "");
  const v = t.indexOf(","), inteiro = (v < 0 ? t : t.slice(0, v)).replace(/^0+(?=\d)/, "").slice(0, 7);
  return v < 0 ? agrupar(inteiro) : `${agrupar(inteiro || "0")},${t.slice(v + 1).replace(/,/g, "").slice(0, 2)}`;
}
/** Ao sair do campo: 12.5 e 12,5 viram 12,50. */
export const fecharPreco = (t: string) => { const v = precoNumero(t); return Number.isNaN(v) ? "" : precoTexto(v); };
/** NaN quando está vazio, para não confundir com zero. */
export const precoNumero = (t: string) => (/\d/.test(t) ? Number(NO_MEIO.test(t) ? t : t.replace(/\./g, "").replace(",", ".")) : NaN);
