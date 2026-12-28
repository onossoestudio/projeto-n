import { notFound } from "next/navigation";
import { diaCurto, hora } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { lerAgendaGoogle, mudarAgendaExterna } from "@/servidor/acoes-conexoes";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Google Agenda" };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const a = await dados(async (tx) => (await tx.query<{ ligada: boolean; mostra_nome: boolean; le: boolean; lida_em: Date | null }>("select saida_hash is not null ligada, mostra_nome, entrada_url is not null le, lida_em from app.agenda_externa")).rows[0]);
  return <><section className="bloco"><h2>Ver as consultas no Google Agenda</h2><p className="suave">Crie um endereço e, no Google Agenda, use Outras agendas, Do URL. Funciona também no Apple Calendário e no Outlook. O Google atualiza em algumas horas. Só funciona com o app publicado.</p>
      <Formulario acao={mudarAgendaExterna} botao={a?.ligada ? "Trocar endereço" : "Criar endereço"} className="campos"><input type="hidden" name="que" value="criar" /><label className="marcar"><input type="checkbox" name="mostra_nome" defaultChecked={a?.mostra_nome} />Mostrar o nome do paciente</label><p className="suave pequeno">Sem marcar, cada horário aparece só como Consulta. Com o nome, quem tiver o endereço sabe quem é seu paciente, e o Google também guarda essa informação.</p></Formulario>
      {a?.ligada && <Formulario acao={mudarAgendaExterna} botao="Desligar endereço" tipo="discreto" confirmar="Desligar agora"><input type="hidden" name="que" value="desligar" /></Formulario>}</section>
    <section className="bloco"><h2>Bloquear aqui o que está no Google</h2><p className="suave">No Google Agenda, abra Configurações da agenda, Integrar agenda, e copie o endereço secreto no formato iCal. O app lê só os horários, nunca títulos.{a?.lida_em && ` Última leitura em ${diaCurto(a.lida_em)}, ${hora(a.lida_em)}.`}</p>
      <Formulario acao={lerAgendaGoogle} botao={a?.le ? "Ler de novo" : "Ligar e ler"} className="campos"><input type="hidden" name="que" value="ler" /><label className="campo">Endereço secreto<input name="url" type="password" autoComplete="off" required={!a?.le} placeholder={a?.le ? "Guardado. Preencha só para trocar" : ""} /></label></Formulario>
      {a?.le && <Formulario acao={lerAgendaGoogle} botao="Desligar leitura" tipo="discreto" confirmar="Desligar e tirar bloqueios"><input type="hidden" name="que" value="remover" /></Formulario>}</section></>;
}
