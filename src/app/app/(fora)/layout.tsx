import type { ReactNode } from "react";
import { Entrada } from "@/componentes/Entrada";
export default function Fora({ children }: { children: ReactNode }) { return <Entrada para="paciente">{children}</Entrada>; }
