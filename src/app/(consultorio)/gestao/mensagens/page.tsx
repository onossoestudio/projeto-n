import Link from "next/link";
import { diaCurto, hora } from "@/comum";
import { FaltaFinalizar } from "@/componentes/FaltaFinalizar";
import { Formulario } from "@/componentes/Formulario";
import { cancelarMensagem, enviarFila, ligarLembretes, ligarRenovacao, prepararLembretes } from "@/servidor/acoes-conexoes";
import { dados, exigirContato } from "@/servidor/contexto";
import { emailLigado } from "@/servidor/email";
import { whatsappLigado } from "@/servidor/whatsapp";
export const metadata = { title: "Mensagens" };
const SIT: Record<string, [string, string]> = { na_fila: ["Na fila", "agendada"], enviada: ["Enviada", "realizada"], simulada: ["Envio simulado", "confirmada"], falhou: ["Falhou", "faltou"], cancelada: ["Cancelada", "cancelada"] };
const CANAL: Record<string, string> = { whatsapp: "WhatsApp", email: "E-mail" };
export default async function P() {
  await exigirContato();
  const d = await dados(async (tx, q) => ({
    nutri: q.funcao === "nutricionista",
    ligado: (await tx.query<{ v: boolean }>("select coalesce(regras ->> 'lembrete_automatico' = 'true', false) v from app.consultorio")).rows[0]!.v,
    renova: (await tx.query<{ v: boolean }>("select coalesce(regras ->> 'aviso_renovacao' = 'true', false) v from app.consultorio")).rows[0]!.v,
    volta: (await tx.query<{ em: Date | null; falhou: boolean }>("select * from app.ultima_rotina()")).rows[0],
    l: (await tx.query<{ id: string; paciente_id: string; nome: string; texto: string; canal: string; situacao: string; criado_em: Date; entregue_em: Date | null }>("select m.id, m.paciente_id, p.nome, m.texto, m.canal, m.situacao, m.criado_em, m.entregue_em from app.mensagem m join app.paciente p on p.id = m.paciente_id order by m.situacao <> 'na_fila', m.criado_em desc limit 100")).rows,
  }));
  const zap = whatsappLigado();
  return <><section className="bloco"><h2>Lembrete automático</h2>
      <p className="suave">Na véspera, o app prepara um lembrete para cada consulta. Só recebe quem autorizou no cadastro, e nenhum texto leva dado de saúde.</p>
      {d.nutri ? <Formulario acao={ligarLembretes} botao={d.ligado ? "Desligar lembrete automático" : "Ligar lembrete automático"} tipo="discreto"><input type="hidden" name="ligar" value={d.ligado ? "nao" : "sim"} /></Formulario> : <p>{d.ligado ? "Ligado pela nutricionista." : "Desligado. Só a nutricionista liga."}</p>}
      <p className="suave pequeno">{d.volta?.em ? `Última verificação em ${diaCurto(d.volta.em)}, às ${hora(d.volta.em)}.` : "Ainda não houve verificação."}{d.volta?.falhou && " A última tentativa falhou e será repetida."} {emailLigado() ? "Os e-mails saem de verdade." : "Os e-mails ainda são só simulados, porque falta a chave do serviço de envio."}</p></section>
    <section className="bloco"><h2>Aviso de fim do serviço</h2><p className="suave">Uma semana antes do fim, o paciente é avisado no espaço dele e por e-mail, se autorizou. Vale para serviço de um mês ou mais, e quem já tem outro em seguida não recebe.</p>
      {d.nutri ? <Formulario acao={ligarRenovacao} botao={d.renova ? "Desligar aviso de fim do serviço" : "Ligar aviso de fim do serviço"} tipo="discreto"><input type="hidden" name="ligar" value={d.renova ? "nao" : "sim"} /></Formulario> : <p>{d.renova ? "Ligado pela nutricionista." : "Desligado. Só a nutricionista liga."}</p>}</section>
    <section className="bloco"><h2>Mensagens</h2>{zap ? <p className="suave">Os lembretes por WhatsApp saem de verdade. Quem responde SIM tem a consulta confirmada na agenda. Quem responde SAIR não recebe mais.</p> : <FaltaFinalizar>O envio automático por WhatsApp depende da conta comercial da Meta. Aqui ele é só simulado e nada sai do app. Os botões que abrem a mensagem pronta no seu WhatsApp já funcionam.</FaltaFinalizar>}
    <div className="acoes"><Formulario acao={prepararLembretes} botao="Preparar lembretes agora" tipo="discreto" /><Formulario acao={enviarFila} botao={zap ? "Enviar por WhatsApp agora" : "Simular envio por WhatsApp"} tipo="discreto" /></div>
    {d.l.length ? <ul className="lista">{d.l.map((m) => <li key={m.id} className="linha"><div><Link className="nome" href={`/pacientes/${m.paciente_id}`}>{m.nome}</Link><p className="quebra">{m.texto}</p><p className="suave">{CANAL[m.canal]}, {diaCurto(m.criado_em)}, {hora(m.criado_em)}</p><span className={`situacao ${SIT[m.situacao]![1]}`}>{m.situacao === "enviada" && m.entregue_em ? "Entregue" : SIT[m.situacao]![0]}</span></div>
      {m.situacao === "na_fila" && <Formulario acao={cancelarMensagem} botao="Cancelar" tipo="discreto"><input type="hidden" name="id" value={m.id} /></Formulario>}</li>)}</ul> : <p className="vazio">Nenhuma mensagem ainda.</p>}</section></>;
}
