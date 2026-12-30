import type { ReactNode } from "react";
import { Entrada } from "@/componentes/Entrada";
export default function Conta({ children }: { children: ReactNode }) { return <Entrada para="equipe">{children}</Entrada>; }
