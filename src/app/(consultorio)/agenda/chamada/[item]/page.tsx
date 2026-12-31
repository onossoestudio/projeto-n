import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { diaLongo, hora } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { Chamada } from "@/componentes/Chamada";
import { dados } from "@/servidor/contexto";
import { retransmissaoLigada } from "@/servidor/retransmissao";
export const metadata = { title: "Videochamada" };
export default async function P({ params }: { params: Promise<{ item: string }> }) {
  const { item } = await params;
  if (!z.uuid().safeParse(item).success) notFound();
  const c = await dados(async (tx, q) => q.funcao !== "nutricionista" ? null : (await tx.query<{ paciente_id: string; nome: string; inicio: Date; pode: boolean; grava: boolean; ia: boolean }>(`select c.paciente_id, p.nome, c.inicio, app.teleconsulta_liberada(p.id) pode, app.consentiu(p.id, 'gravacao_online') grava, app.consentiu(p.id, 'uso_de_ia') ia
    from app.consulta c join app.paciente p on p.id = c.paciente_id where c.id = $1 and c.modalidade = 'online' and c.situacao in ('agendada', 'confirmada')`, [item])).rows[0]);
  if (!c) notFound();
  return <><Cabeca sobre="Videochamada" titulo={c.nome} voltar={["/agenda", "Voltar para a agenda"]} nota={<>{diaLongo(c.inicio)}, {hora(c.inicio)}. <Link href={`/pacientes/${c.paciente_id}`} target="_blank">Abrir a ficha em outra aba</Link></>} />
    {c.pode ? <><Chamada consulta={item} paciente={{ id: c.paciente_id, nome: c.nome }} podeGravar={c.grava} />
      {(!c.grava || !c.ia) && <p className="aviso">{c.grava ? "A consulta será gravada, mas não transcrita nem resumida: falta o termo de uso de inteligência artificial." : "Esta consulta não será gravada: falta o termo de gravação online."} <Link href={`/pacientes/${c.paciente_id}/cadastro#termos`} target="_blank">Registrar o termo</Link></p>}</> : <p className="aviso">Registre na ficha o termo de teleconsulta para abrir a chamada.</p>}
    {!retransmissaoLigada() && <p className="suave pequeno">Sem o servidor de retransmissão configurado, a chamada pode não ligar quando cada lado está em uma rede diferente.</p>}</>;
}
