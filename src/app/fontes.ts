import { Inter, Montserrat, Tinos } from "next/font/google";
/** Os arquivos entram no próprio app na hora de montar: o navegador não busca nada no Google. A Inter é a letra padrão e já vem com a página; as outras só quando a clássica está em uso. */
const inter = Inter({ subsets: ["latin"], variable: "--f-inter", display: "swap" });
const montserrat = Montserrat({ subsets: ["latin"], variable: "--f-montserrat", preload: false, display: "swap" });
// A Times New Roman é do aparelho e não pode ser distribuída. Onde ela não existe, como no Android, entra a Tinos, livre e com as mesmas medidas.
const tinos = Tinos({ subsets: ["latin"], weight: ["400", "700"], variable: "--f-tinos", preload: false, display: "swap" });
export const FAMILIAS = `${inter.variable} ${montserrat.variable} ${tinos.variable}`;
