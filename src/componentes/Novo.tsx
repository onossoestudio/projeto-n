import type { ReactNode } from "react";
import { novo } from "@/servidor/acoes-ficha";
import { Formulario } from "./Formulario";
export function Novo({ paciente, que, botao, icone, tipo }: { paciente: string; que: string; botao: string; icone?: ReactNode; tipo?: "principal" | "discreto" }) {
  return <Formulario acao={novo} botao={botao} icone={icone} tipo={tipo}><input type="hidden" name="paciente" value={paciente} /><input type="hidden" name="que" value={que} /></Formulario>;
}
