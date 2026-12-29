import { History } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FUSO, TIPO, dataBR, maiuscula } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Linha do tempo" };
type L = { que: string; rota: string; titulo: string; data: string };
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p, clinica, nutri, pode } = await ficha(id);
  if (!clinica) notFound();
  const partes = [`select 'Consulta' que, '?consulta=' || id rota, tipo titulo, (inicio at time zone '${FUSO}')::date::text data from app.consulta where paciente_id = $1 and situacao = 'realizada'`,
    pode("anamnese") && "select case tipo when 'anamnese' then 'Anamnese' else 'Questionário' end, case tipo when 'anamnese' then '/anamnese/' else '/questionarios/' end || id, titulo, data::text from app.formulario where paciente_id = $1 and arquivado_em is null",
    pode("prontuario") && "select 'Prontuário', '/prontuario/' || id, titulo, data::text from app.registro_clinico where paciente_id = $1",
    pode("avaliacoes") && "select 'Avaliação física', '/avaliacoes/' || id, coalesce(replace(medidas ->> 'peso', '.', ',') || ' kg', 'Medidas'), data::text from app.avaliacao where paciente_id = $1 and arquivado_em is null",
    pode("exames") && "select 'Exames', '/exames/' || id, coalesce(laboratorio, 'Coleta'), data::text from app.coleta where paciente_id = $1 and arquivado_em is null",
    pode("planos") && `select 'Plano liberado', '/planos/' || id, nome, (liberado_em at time zone '${FUSO}')::date::text from app.plano where paciente_id = $1 and liberado_em is not null and arquivado_em is null`,
    nutri && `select 'Documento emitido', '/documentos/' || id, titulo, (emitido_em at time zone '${FUSO}')::date::text from app.documento where paciente_id = $1 and estado = 'emitido'`].filter(Boolean);
  const l = await dados(async (tx) => (await tx.query<L>(`select * from (${partes.join(" union all ")}) x order by data desc limit 300`, [id])).rows);
  const meses = [...new Set(l.map((x) => x.data.slice(0, 7)))], nome = (m: string) => maiuscula(new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${m}-15T12:00:00Z`)));
  return <><Cabeca sobre="Linha do tempo" titulo={p.nome} /><section className="cartela">{l.length ? meses.map((m) => <div key={m} className="mes-linha"><h2>{nome(m)}</h2><ol className="linha-tempo">{l.filter((x) => x.data.startsWith(m)).map((x) => <li key={x.que + x.rota}><span className="suave numero">{dataBR(x.data).slice(0, 5)}</span><div><Link className="nome" href={`/pacientes/${id}${x.rota}`}>{x.que === "Consulta" ? TIPO[x.titulo] : x.titulo}</Link><p className="suave pequeno">{x.que}</p></div></li>)}</ol></div>)
    : <Vazia icone={<History size={24} />} titulo="A história começa aqui">Consultas, avaliações, exames e planos liberados entram nesta linha, do mais novo ao mais antigo.</Vazia>}</section></>;
}
