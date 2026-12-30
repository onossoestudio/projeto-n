import { GRUPOS, type Alergia } from "@/nucleo/alergia";
import { FONTES, REMEDIOS, conhecido, orientacoesDe, type Medicamento } from "@/nucleo/interacoes";
import { salvarCuidado } from "@/servidor/acoes-cuidado";
import { Formulario } from "./Formulario";
import { BotaoJanela } from "./Janela";
export type Cuidado = { alergias: Alergia[]; sem_alergia: boolean; sem_peso: boolean; observar: string; medicamentos: Medicamento[]; sem_medicamento: boolean };
export const SEM_CUIDADO: Cuidado = { alergias: [], sem_alergia: false, sem_peso: false, observar: "", medicamentos: [], sem_medicamento: false };
export const LIMITE = "A lista é curta e não cobre tudo. Não substitui a bula nem quem prescreveu o remédio.";
export const Fonte = ({ id }: { id: keyof typeof FONTES }) => <a className="suave" href={FONTES[id][1]} target="_blank" rel="noopener noreferrer">Fonte: {FONTES[id][0]}</a>;
/** Alergias, remédios e o combinado sobre peso. Só a nutricionista muda; a estagiária lê. */
export function Cuidados({ paciente, c, nutri, naAnamnese }: { paciente: string; c: Cuidado; nutri: boolean; naAnamnese: string | null }) {
  const falta = !c.alergias.length && !c.sem_alergia, ids = new Set(c.alergias.map((a) => a.id)), dicas = orientacoesDe(c.medicamentos), semRegra = c.medicamentos.filter((m) => !conhecido(m));
  return <section className="cartela" id="cuidados"><h2>Alergias e cuidados</h2>
    <p>{c.alergias.length ? <><b>Alergias e intolerâncias:</b> {c.alergias.map((a) => a.nome).join(", ")}.</> : c.sem_alergia ? "Sem alergias conhecidas." : <b>Alergias ainda não informadas.</b>}</p>
    {falta && naAnamnese && <p className="aviso">Na anamnese, a pessoa respondeu: “{naAnamnese}”. {nutri ? "Registre aqui para o plano avisar." : "A nutricionista precisa registrar aqui para o plano avisar."}</p>}
    <p>{c.medicamentos.length ? <><b>Remédios em uso:</b> {c.medicamentos.map((m) => m.nome).join(", ")}.</> : c.sem_medicamento ? "Não usa remédios." : "Remédios em uso ainda não informados."}</p>
    {(dicas.length > 0 || semRegra.length > 0) && <details><summary>Remédio e alimentação</summary><ul className="itens">{dicas.map((d) => <li key={d.remedio + d.texto}><b>{d.remedio}:</b> {d.texto} <Fonte id={d.fonte} /></li>)}{semRegra.length > 0 && <li>Sem regra cadastrada para {semRegra.map((m) => m.nome).join(", ")}. Confira a bula.</li>}</ul><p className="suave pequeno">{LIMITE}</p></details>}
    {c.sem_peso && <p>Acompanhar sem falar de peso.{c.observar && ` Observar no lugar: ${c.observar}.`}</p>}
    {nutri && <BotaoJanela botao={falta ? "Informar alergias e remédios" : "Mudar"} classe="botao discreto" sobre="Ficha" titulo="Alergias e cuidados" larga><Formulario key={JSON.stringify(c)} acao={salvarCuidado} botao="Salvar cuidados" className="campos"><input type="hidden" name="paciente" value={paciente} />
      <fieldset className="limpo"><legend>Alergias e intolerâncias</legend><div className="opcoes-alergia">{Object.entries(GRUPOS).map(([k, g]) => <label key={k} className="marcar"><input type="checkbox" name="alergia" value={k} defaultChecked={ids.has(k)} /><span>{g.nome}</span></label>)}</div></fieldset>
      <label className="campo">Outras, separadas por vírgula<input name="outras" maxLength={600} defaultValue={c.alergias.filter((a) => !Object.hasOwn(GRUPOS, a.id)).map((a) => a.nome).join(", ")} /><small>Escreva o nome do alimento, como morango ou kiwi. O plano procura por ele.</small></label>
      <label className="marcar"><input type="checkbox" name="sem_alergia" defaultChecked={c.sem_alergia} /><span>Perguntei e não há alergias conhecidas</span></label>
      <label className="campo">Remédios em uso, separados por vírgula<input name="medicamentos" maxLength={1500} defaultValue={c.medicamentos.map((m) => m.nome).join(", ")} placeholder="Losartana, metformina" /><small>O plano avisa sobre alimentos que pedem cuidado com: {Object.values(REMEDIOS).map((r) => r.nome.toLowerCase()).join(", ")}.</small></label>
      <label className="marcar"><input type="checkbox" name="sem_medicamento" defaultChecked={c.sem_medicamento} /><span>Perguntei e não usa remédios</span></label>
      <label className="marcar"><input type="checkbox" name="sem_peso" defaultChecked={c.sem_peso} /><span>Acompanhar sem falar de peso<small>Peso, IMC e calorias somem do plano, da avaliação e do relatório que a pessoa recebe. Continuam na ficha. O prontuário em PDF sai completo.</small></span></label>
      <label className="campo">O que observar no lugar<input name="observar" maxLength={300} defaultValue={c.observar} placeholder="Sono, disposição, fome" /></label></Formulario></BotaoJanela>}</section>;
}
