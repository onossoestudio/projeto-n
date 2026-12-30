import Link from "next/link";
import { MODALIDADE, SITUACAO, TIPO, diaLongo, hora, maiuscula, type Funcao } from "@/comum";
import { mudarConsulta } from "@/servidor/acoes";
import { EnviarLink } from "./EnviarLink";
import { Formulario } from "./Formulario";

export type LinhaConsulta = {
  id: string; paciente_id: string; nome: string; como_chamar: string | null; telefone: string | null; aceita_whatsapp: boolean;
  tipo: string; modalidade: string; inicio: Date; fim: Date; situacao: string; link_chamada: string | null; liberada: boolean; observacao: string | null; servico_id: string | null; servico: string | null;
};
export const SQL_CONSULTAS = `select c.id, c.paciente_id, p.nome, p.como_chamar, p.telefone, p.aceita_whatsapp, c.tipo, c.modalidade, c.inicio, c.fim, c.situacao,
  c.link_chamada, c.observacao, c.servico_id, s.nome servico, app.teleconsulta_liberada(p.id) as liberada from app.consulta c join app.paciente p on p.id = c.paciente_id left join app.programa s on s.id = c.servico_id`;

function Botao({ id, situacao, texto, confirmar }: { id: string; situacao: string; texto: string; confirmar?: string }) {
  return <Formulario acao={mudarConsulta} botao={texto} tipo="discreto" confirmar={confirmar}><input type="hidden" name="id" value={id} /><input type="hidden" name="situacao" value={situacao} /></Formulario>;
}
export function AcoesConsulta({ c, funcao, pode }: { c: LinhaConsulta; funcao: Funcao; pode: boolean }) {
  const aberta = c.situacao === "agendada" || c.situacao === "confirmada", comecou = c.inicio.getTime() < Date.now(), podeMexer = pode && aberta;
  // Mensagem administrativa: nada de motivo, tipo de consulta ou dado de saúde.
  const texto = `Olá, ${c.como_chamar || c.nome.split(" ")[0]}! Podemos confirmar seu horário de ${diaLongo(c.inicio)}, às ${hora(c.inicio)}?`;
  if (!aberta) return null;
  return <div className="acoes" suppressHydrationWarning>
    {c.modalidade === "online" && c.liberada && !c.link_chamada && funcao === "nutricionista" && <Link className="botao" href={`/agenda/chamada/${c.id}`}>Entrar na chamada</Link>}
    {podeMexer && c.modalidade === "online" && c.liberada && !c.link_chamada && <EnviarLink paciente={c.paciente_id} tipo="chamada" alvo={c.id} botao="Link para o paciente" />}
    {c.modalidade === "online" && c.liberada && c.link_chamada && <a className="botao" href={c.link_chamada} target="_blank" rel="noopener noreferrer">Abrir chamada</a>}
    {podeMexer && c.situacao === "agendada" && c.telefone && c.aceita_whatsapp && <a className="botao discreto" href={`https://wa.me/${c.telefone}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer">Pedir confirmação</a>}
    {podeMexer && c.situacao === "agendada" && <Botao id={c.id} situacao="confirmada" texto="Confirmar" />}
    {podeMexer && comecou && funcao === "nutricionista" && <Botao id={c.id} situacao="realizada" texto="Encerrar" confirmar="Encerrar de vez" />}
    {podeMexer && comecou && <Botao id={c.id} situacao="faltou" texto="Faltou" confirmar="Registrar falta" />}
    {podeMexer && <Botao id={c.id} situacao="cancelada" texto="Cancelar consulta" confirmar="Cancelar de vez" />}
    {c.modalidade === "online" && !c.liberada && <p className="suave pequeno">Para abrir a chamada, registre na ficha o termo de teleconsulta.</p>}
  </div>;
}
export function Consulta({ c, funcao, pode }: { c: LinhaConsulta; funcao: Funcao; pode: boolean }) {
  return (
    <div className="linha">
      <div>
        <span className={`nome ${c.situacao === "cancelada" ? "riscado" : ""}`}>{maiuscula(diaLongo(c.inicio))}, {hora(c.inicio)}</span>
        <p className="suave">{TIPO[c.tipo]}, {MODALIDADE[c.modalidade]!.toLowerCase()}, até {hora(c.fim)}{c.servico && `. ${c.servico}`}</p>
        {c.observacao && <p>{c.observacao}</p>}
        <span className={`situacao ${c.situacao}`}>{SITUACAO[c.situacao]}</span>
      </div>
      <AcoesConsulta c={c} funcao={funcao} pode={pode} />
    </div>
  );
}
