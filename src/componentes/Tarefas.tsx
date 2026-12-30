import { ListPlus } from "lucide-react";
import Link from "next/link";
import { NOME_FUNCAO, dataBR, type Funcao } from "@/comum";
import { concluirTarefa, criarTarefa } from "@/servidor/acoes";
import { Formulario } from "./Formulario";
import { BotaoJanela } from "./Janela";

export type LinhaTarefa = { id: string; titulo: string; destinada_a: Funcao; prazo: string | null; paciente_id: string | null; paciente: string | null };
export const SQL_TAREFAS = `select t.id, t.titulo, t.destinada_a, t.prazo::text, t.paciente_id, p.nome as paciente
  from app.tarefa t left join app.paciente p on p.id = t.paciente_id where t.concluida_em is null`;

export function Tarefas({ lista, vazio, mostrarFuncao }: { lista: LinhaTarefa[]; vazio: string; mostrarFuncao?: boolean }) {
  if (!lista.length) return <p className="vazio">{vazio}</p>;
  return (
    <ul className="lista">
      {lista.map((t) => (
        <li key={t.id} className="linha">
          <div>
            <span className="nome">{t.titulo}</span>
            <p className="suave pequeno">
              {t.paciente && <Link className="reservado" href={`/pacientes/${t.paciente_id}`}>{t.paciente}</Link>}
              {t.prazo && ` Até ${dataBR(t.prazo)}`}
              {mostrarFuncao && ` Com a ${NOME_FUNCAO[t.destinada_a].toLowerCase()}`}
            </p>
          </div>
          <Formulario acao={concluirTarefa} botao="Concluir" tipo="discreto"><input type="hidden" name="id" value={t.id} /></Formulario>
        </li>
      ))}
    </ul>
  );
}
export function NovaTarefa({ paciente, funcoes }: { paciente?: string; funcoes: Funcao[] }) {
  return (
    <BotaoJanela botao={<><ListPlus size={16} aria-hidden />Nova tarefa</>} classe="botao discreto" titulo="Nova tarefa" sobre="Equipe" icone={<ListPlus size={20} />}>
      <Formulario acao={criarTarefa} botao="Criar tarefa" className="campos">
        {paciente && <input type="hidden" name="paciente" value={paciente} />}
        <label className="campo">O que precisa ser feito<input name="titulo" required maxLength={160} autoFocus data-foco /><small>A secretária também pode ler. Não escreva dado clínico aqui.</small></label>
        <div className="par">
          <label className="campo">Para<select name="para">{funcoes.map((f) => <option key={f} value={f}>{NOME_FUNCAO[f]}</option>)}</select></label>
          <label className="campo">Prazo<input name="prazo" type="date" /></label>
        </div>
      </Formulario>
    </BotaoJanela>
  );
}
