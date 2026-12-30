import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Abertura } from "@/componentes/Abertura";
import { Aplicativo } from "@/componentes/Aplicativo";
import { FAMILIAS } from "./fontes";
import "./estilo.css";
import "./quadro.css";

export const metadata: Metadata = { title: { default: "Nutri App", template: "%s | Nutri App" }, icons: { icon: "/icone.svg", apple: "/icone-180.png" }, manifest: "/manifest.webmanifest", appleWebApp: { capable: true, title: "Nutri App", statusBarStyle: "default" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ececec" }, { media: "(prefers-color-scheme: dark)", color: "#060606" }], viewportFit: "cover" };
export const dynamic = "force-dynamic";

export default async function Raiz({ children }: { children: ReactNode }) {
  const c = await cookies(), t = c.get("tema")?.value;
  return <html lang="pt-BR" className={FAMILIAS} data-tema={t === "claro" || t === "escuro" ? t : undefined} data-privado={c.get("privado")?.value === "sim" ? "sim" : undefined}><body>{children}<Aplicativo /><Abertura /></body></html>;
}
