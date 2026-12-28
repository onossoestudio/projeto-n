import { dataISO } from "@/comum";
import { pagar } from "@/servidor/acoes-gestao";
import { EnviarLink } from "./EnviarLink";
import { Formulario } from "./Formulario";
export const FORMA: Record<string, string> = { pix: "Pix", cartao: "Cartão", dinheiro: "Dinheiro", transferencia: "Transferência", boleto: "Boleto", outro: "Outro" };
export const Formas = () => <label className="campo">Forma<select name="forma">{Object.entries(FORMA).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>;
export function Receber({ id, saida, paciente }: { id: string; saida?: boolean; paciente?: string | null }) {
  return <>{paciente && <EnviarLink paciente={paciente} tipo="pagamento" alvo={id} botao="Link de pagamento" />}<details><summary>{saida ? "Marcar como paga" : "Marcar como recebido"}</summary><Formulario acao={pagar} botao="Marcar pagamento" className="campos"><input type="hidden" name="id" value={id} />
    <div className="par"><label className="campo">Dia<input name="dia" type="date" required defaultValue={dataISO(new Date())} /></label><Formas /></div></Formulario></details></>;
}
export function EscolherPaciente({ lista, nome = "paciente", vazio }: { lista: { id: string; nome: string }[]; nome?: string; vazio?: string }) {
  return <select name={nome} defaultValue="" required={!vazio}><option value="" disabled={!vazio}>{vazio ?? "Escolha"}</option>{lista.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>;
}
