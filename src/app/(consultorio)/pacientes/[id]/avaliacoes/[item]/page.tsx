import { notFound } from "next/navigation";
import { Cabeca } from "@/componentes/Cabeca";
import { dataBR } from "@/comum";
import { Entregar } from "@/componentes/Entregar";
import { EditorAvaliacao } from "@/componentes/EditorAvaliacao";
import { textoAchado } from "@/componentes/Curvas";
import { INDICES, avaliar, diasDeVida } from "@/nucleo/crescimento";
import type { Medidas, Metodo } from "@/nucleo/medidas";
import { dados } from "@/servidor/contexto";
import { cuidadoDe } from "@/servidor/cuidados";
import { ficha } from "@/servidor/ficha";
import { item } from "@/servidor/item";
export const metadata = { title: "Avaliação física" };
type L = { data: string; medidas: Medidas; metodo: Metodo; protocolo: string | null; observacao: string | null; gordura: string | null };
export default async function P({ params }: { params: Promise<{ id: string; item: string }> }) {
  const { id, item: i } = await params, { p, nutri, clinica, pode } = await ficha(id);
  if (!pode("avaliacoes")) notFound();
  const { versao, gordura, ...v } = await item<L>("avaliacao", id, i, "data::text, medidas, metodo, protocolo, observacao, gordura");
  const idade = await dados(async (tx) => (await tx.query<{ i: number | null }>("select extract(year from age($2::date, nascimento))::int i from app.paciente where id = $1", [id, v.data])).rows[0]?.i ?? null);
  const semPeso = nutri && !!(await dados((tx) => cuidadoDe(tx, id)))?.sem_peso;
  // Conta do que está salvo. Ao mudar uma medida, a classificação se refaz ao reabrir.
  const achados = idade !== null && idade < 20 && p.sexo && p.nascimento ? avaliar(p.sexo, diasDeVida(p.nascimento, v.data), v.medidas) : [];
  return <><Cabeca sobre={`Avaliação de ${dataBR(v.data)}`} titulo={p.nome} voltar={[`/pacientes/${id}/avaliacoes`, "Voltar para as avaliações"]}>{nutri && <><a className="botao discreto" href={`/api/folha/avaliacao/${i}`} target="_blank" rel="noreferrer">PDF</a><a className="botao discreto" href={`/api/folha/avaliacao/${i}?formato=word`}>Word</a>{v.metodo !== "foto" && <Entregar paciente={id} tipo="avaliacao" item={i} />}</>}</Cabeca>{semPeso && <p className="aviso">O PDF e o Word saem sem peso, IMC, massa magra e massa gorda, e sem a observação se ela citar peso. É o combinado com esta pessoa.</p>}{achados.length > 0 && <ul className="aviso">{achados.map((a) => <li key={a.ind}><b>{INDICES[a.ind].nome}:</b> {textoAchado(a)}</li>)}</ul>}<EditorAvaliacao id={i} inicial={v} versao={versao} pessoa={{ sexo: p.sexo, idade }} editavel={clinica} gorduraFoto={gordura === null ? null : Number(gordura)} /></>;
}
