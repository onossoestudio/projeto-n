import localFont from "next/font/local";
/** Os arquivos ficam no próprio app: o navegador não busca nada no Google. A Inter é a letra padrão e já vem com a página; as outras só quando a clássica está em uso.
 *  Os nomes são só nossos (nInter, nMontserrat, nTinos). Há extensão de navegador que coloca a "Inter" do Google em toda página: com o mesmo nome, ela tomava o lugar da nossa, a segurança do app barrava o arquivo de fora e o texto caía para Arial. */
const nInter = localFont({ src: "./fontes/inter.woff2", weight: "100 900", variable: "--f-inter", display: "swap" });
const nMontserrat = localFont({ src: "./fontes/montserrat.woff2", weight: "100 900", variable: "--f-montserrat", preload: false, display: "swap" });
// Letras de outros idiomas, para nomes como Łucja. O navegador só busca se a página usar uma delas.
const nInterMais = localFont({ src: "./fontes/inter-ext.woff2", weight: "100 900", variable: "--f-inter-mais", preload: false, display: "swap", adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+100-130, U+132-151, U+154-2BA, U+1E00-1E9F, U+1EF2-1EFF" }] });
const nMontserratMais = localFont({ src: "./fontes/montserrat-ext.woff2", weight: "100 900", variable: "--f-montserrat-mais", preload: false, display: "swap", adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+100-130, U+132-151, U+154-2BA, U+1E00-1E9F, U+1EF2-1EFF" }] });
// A Times New Roman é do aparelho e não pode ser distribuída. Onde ela não existe, como no Android, entra a Tinos, livre e com as mesmas medidas.
const nTinos = localFont({ src: [{ path: "./fontes/tinos-400.woff2", weight: "400" }, { path: "./fontes/tinos-700.woff2", weight: "700" }], variable: "--f-tinos", preload: false, display: "swap", adjustFontFallback: "Times New Roman" });
export const FAMILIAS = [nInter, nInterMais, nMontserrat, nMontserratMais, nTinos].map((f) => f.variable).join(" ");
