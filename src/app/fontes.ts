import { Lora, Nunito, Outfit, Source_Sans_3 } from "next/font/google";
// Vão junto com o app na publicação. O aparelho só baixa a que o consultório usa.
const lora = Lora({ subsets: ["latin"], variable: "--f-lora", preload: false, display: "swap" });
const source = Source_Sans_3({ subsets: ["latin"], variable: "--f-source", preload: false, display: "swap" });
const nunito = Nunito({ subsets: ["latin"], variable: "--f-nunito", preload: false, display: "swap" });
const outfit = Outfit({ subsets: ["latin"], variable: "--f-outfit", preload: false, display: "swap" });
export const FAMILIAS = [lora, source, nunito, outfit].map((f) => f.variable).join(" ");
