import { entregarItem } from "@/servidor/acoes-app";
import { Formulario } from "./Formulario";
/** Nada chega ao paciente sem este toque da nutricionista. */
export function Entregar({ paciente, tipo, item, tipoBotao = "discreto" }: { paciente: string; tipo: "avaliacao" | "documento" | "orientacao" | "material" | "relatorio" | "exame"; item: string; tipoBotao?: "principal" | "discreto" }) {
  return <Formulario acao={entregarItem} botao="Entregar ao paciente" confirmar="Entregar agora" tipo={tipoBotao}><input type="hidden" name="paciente" value={paciente} /><input type="hidden" name="item" value={`${tipo}:${item}`} /></Formulario>;
}
