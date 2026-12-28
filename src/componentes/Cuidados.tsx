import { GRUPOS, type Alergia } from "@/nucleo/alergia";
import { salvarCuidado } from "@/servidor/acoes-cuidado";
import { Formulario } from "./Formulario";
import { BotaoJanela } from "./Janela";
export type Cuidado = { alergias: Alergia[]; sem_alergia: boolean; sem_peso: boolean; observar: string };
export const SEM_CUIDADO: Cuidado = { alergias: [], sem_alergia: false, sem_peso: false, observar: "" };
/** Alergias e o combinado sobre peso. Só a nutricionista muda; a estagiária lê. */
export function Cuidados({ paciente, c, nutri, naAnamnese }: { paciente: string; c: Cuidado; nutri: boolean; naAnamnese: string | null }) {
  const falta = !c.alergias.length && !c.sem_alergia, ids = new Set(c.alergias.map((a) => a.id));
  return <section className="cartela" id="cuidados"><h2>Alergias e cuidados</h2>
    <p>{c.alergias.length ? <><b>Alergias e intolerâncias:</b> {c.alergias.map((a) => a.nome).join(", ")}.</> : c.sem_alergia ? "Sem alergias conhecidas." : <b>Alergias ainda não informadas.</b>}</p>
    {falta && naAnamnese && <p className="aviso">Na anamnese, a pessoa respondeu: “{naAnamnese}”. {nutri ? "Registre aqui para o plano avisar." : "A nutricionista precisa registrar aqui para o plano avisar."}</p>}
    {c.sem_peso && <p>Acompanhar sem falar de peso.{c.observar && ` Observar no lugar: ${c.observar}.`}</p>}
    {nutri && <BotaoJanela botao={falta ? "Informar alergias" : "Mudar"} classe="botao discreto" sobre="Ficha" titulo="Alergias e cuidados" larga><Formulario key={JSON.stringify(c)} acao={salvarCuidado} botao="Salvar cuidados" className="campos"><input type="hidden" name="paciente" value={paciente} />
      <fieldset className="limpo"><legend>Alergias e intolerâncias</legend><div className="opcoes-alergia">{Object.entries(GRUPOS).map(([k, g]) => <label key={k} className="marcar"><input type="checkbox" name="alergia" value={k} defaultChecked={ids.has(k)} /><span>{g.nome}</span></label>)}</div></fieldset>
      <label className="campo">Outras, separadas por vírgula<input name="outras" maxLength={600} defaultValue={c.alergias.filter((a) => !Object.hasOwn(GRUPOS, a.id)).map((a) => a.nome).join(", ")} /><small>Escreva o nome do alimento, como morango ou kiwi. O plano procura por ele.</small></label>
      <label className="marcar"><input type="checkbox" name="sem_alergia" defaultChecked={c.sem_alergia} /><span>Perguntei e não há alergias conhecidas</span></label>
      <label className="marcar"><input type="checkbox" name="sem_peso" defaultChecked={c.sem_peso} /><span>Acompanhar sem falar de peso<small>Peso, IMC e calorias somem do plano e da avaliação que a pessoa recebe. Continuam na ficha. O prontuário em PDF sai completo.</small></span></label>
      <label className="campo">O que observar no lugar<input name="observar" maxLength={300} defaultValue={c.observar} placeholder="Sono, disposição, fome" /></label></Formulario></BotaoJanela>}</section>;
}
