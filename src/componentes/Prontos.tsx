import { trazerProntos } from "@/servidor/acoes-prontos";
import { Formulario } from "./Formulario";
/** Botão que copia o conteúdo pronto de uma parte da Biblioteca. */
export function Prontos({ o, botao = "Trazer os prontos", tipo = "discreto" }: { o: string; botao?: string; tipo?: "discreto" }) {
  return <Formulario acao={trazerProntos} botao={botao} tipo={tipo}><input type="hidden" name="o" value={o} /></Formulario>;
}
