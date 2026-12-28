import { criarLink } from "@/servidor/acoes-conexoes";
import { Formulario } from "./Formulario";
export function EnviarLink({ paciente, tipo, alvo, botao, opcoes }: { paciente: string; tipo: "pre_consulta" | "documento" | "chamada" | "pagamento"; alvo?: string; botao: string; opcoes?: { id: string; nome: string }[] }) {
  return <Formulario acao={criarLink} botao={botao} tipo="discreto" className={opcoes ? "campos" : undefined}><input type="hidden" name="paciente" value={paciente} /><input type="hidden" name="tipo" value={tipo} />
    {opcoes ? <label className="campo">Perguntas<select name="alvo" required>{opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></label> : <input type="hidden" name="alvo" value={alvo} />}</Formulario>;
}
