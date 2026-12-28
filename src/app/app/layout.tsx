import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./paciente.css";
export const metadata: Metadata = { title: { default: "Seu espaço", template: "%s | Seu espaço" }, manifest: "/paciente.webmanifest", appleWebApp: { capable: true, title: "Seu espaço", statusBarStyle: "default" } };
export default function EspacoDoPaciente({ children }: { children: ReactNode }) { return children; }
