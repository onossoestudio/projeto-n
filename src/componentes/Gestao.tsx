import { dataBR, dataISO } from "@/comum";
import { categorizar, pagar } from "@/servidor/acoes-gestao";
import { AnexarComprovante, ApagarComprovante, Cobrar } from "./Cobrar";
import { EnviarLink } from "./EnviarLink";
import { Formulario } from "./Formulario";
import { BotaoJanela } from "./Janela";
export const FORMA: Record<string, string> = { pix: "Pix", cartao: "Cartão", dinheiro: "Dinheiro", transferencia: "Transferência", boleto: "Boleto", outro: "Outro" };
export const Formas = () => <label className="campo">Forma<select name="forma">{Object.entries(FORMA).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>;
export function Receber({ id, saida, paciente, cobrado }: { id: string; saida?: boolean; paciente?: string | null; cobrado?: string | null }) {
  return <>{cobrado && <p className="suave">Cobrança enviada em {dataBR(cobrado)}</p>}{paciente && <div className="acoes"><Cobrar id={id} /><EnviarLink paciente={paciente} tipo="pagamento" alvo={id} botao="Link de pagamento" /></div>}<details><summary>{saida ? "Marcar como paga" : "Marcar como recebido"}</summary><Formulario acao={pagar} botao="Marcar pagamento" className="campos"><input type="hidden" name="id" value={id} />
    <div className="par"><label className="campo">Dia<input name="dia" type="date" required defaultValue={dataISO(new Date())} /></label><Formas /></div></Formulario></details></>;
}
export function EscolherPaciente({ lista, nome = "paciente", vazio }: { lista: { id: string; nome: string }[]; nome?: string; vazio?: string }) {
  return <select name={nome} defaultValue="" required={!vazio}><option value="" disabled={!vazio}>{vazio ?? "Escolha"}</option>{lista.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>;
}
export function Comprovante({ id, paciente, arquivo }: { id: string; paciente?: string | null; arquivo: string | null }) {
  return <BotaoJanela botao={arquivo ? "Ver comprovante" : "Anexar comprovante"} classe="botao discreto" titulo="Comprovante"><div className="campos">
    {arquivo && <><p><a className="botao discreto" href={`/api/arquivos/${arquivo}`} target="_blank" rel="noopener">Abrir arquivo</a></p><ApagarComprovante id={id} /></>}
    <AnexarComprovante id={id} paciente={paciente ?? undefined} troca={!!arquivo} /></div></BotaoJanela>;
}
const SUGERIDAS = ["Aluguel", "Cursos e eventos", "Divulgação", "Equipe", "Ferramentas e assinaturas", "Impostos e taxas", "Material de consultório"];
/** Escolhe uma categoria que já existe ou escreve outra. */
export function CampoCategoria({ usadas, valor, dica }: { usadas: string[]; valor?: string | null; dica?: string }) {
  const lista = [...new Set([...usadas, ...SUGERIDAS])].sort((a, b) => a.localeCompare(b, "pt-BR"));
  return <label className="campo">Categoria<input name="categoria" list="categorias" maxLength={60} defaultValue={valor ?? ""} placeholder="Sem categoria" autoComplete="off" /><datalist id="categorias">{lista.map((c) => <option key={c} value={c} />)}</datalist><small>{dica ?? "Escolha uma ou escreva a sua."}</small></label>;
}
export function Categorizar({ id, alvo, valor, usadas }: { id: string; alvo: "lancamento" | "fixo"; valor: string | null; usadas: string[] }) {
  return <BotaoJanela botao={valor ? "Trocar categoria" : "Pôr categoria"} classe="botao discreto" titulo="Categoria da despesa"><Formulario acao={categorizar} botao="Salvar categoria" className="campos"><input type="hidden" name="id" value={id} /><input type="hidden" name="alvo" value={alvo} /><CampoCategoria usadas={usadas} valor={valor} /></Formulario></BotaoJanela>;
}
