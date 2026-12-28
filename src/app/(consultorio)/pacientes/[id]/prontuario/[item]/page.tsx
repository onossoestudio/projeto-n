import { MODALIDADE, TIPO, dataBR, diaCurto } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { EditorRegistro } from "@/componentes/EditorRegistro";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
import { item } from "@/servidor/item";
export const metadata = { title: "Prontuário" };
type L = { data: string; titulo: string; consulta_id: string | null; relatado: string; medido: string; hipotese: string; conduta: string; retomar: string; estado: string; origem: string; n: number; revisado_em: Date | null };
type Ver = { versao: number; criado_em: Date; conteudo: Record<string, string> };
export default async function P({ params }: { params: Promise<{ id: string; item: string }> }) {
  const { id, item: i } = await params, { p, nutri } = await ficha(id);
  const { versao, estado, origem, n, revisado_em, ...v } = await item<L>("registro_clinico", id, i, "data::text, titulo, consulta_id, relatado, medido, hipotese, conduta, retomar, estado, origem, versao n, revisado_em");
  const { consultas, antigas, antes, grava } = await dados(async (tx) => ({
    grava: nutri && (await tx.query<{ ok: boolean }>("select app.consentiu($1, 'gravacao_presencial') ok", [id])).rows[0]!.ok,
    // O combinado da consulta anterior abre a seguinte.
    antes: (await tx.query<{ retomar: string; data: string }>("select r.retomar, r.data::text from app.registro_clinico r, app.registro_clinico eu where eu.id = $1 and r.paciente_id = eu.paciente_id and r.id <> eu.id and (r.data, r.criado_em) < (eu.data, eu.criado_em) order by r.data desc, r.criado_em desc limit 1", [i])).rows[0],
    consultas: (await tx.query<{ id: string; tipo: string; modalidade: string; inicio: Date; situacao: string }>("select id, tipo, modalidade, inicio, situacao from app.consulta where paciente_id = $1 and situacao <> 'cancelada' order by inicio desc limit 40", [id])).rows,
    antigas: (await tx.query<Ver>("select versao, criado_em, conteudo from app.versao_registro where registro_id = $1 order by versao desc", [i])).rows,
  }));
  return (
    <>
      <Cabeca sobre="Prontuário" titulo={p.nome} voltar={[`/pacientes/${id}/prontuario`, "Voltar para o prontuário"]} nota={<>{estado === "revisado" ? `Versão ${n}, revisada em ${diaCurto(revisado_em!)}. Para mudar, abra uma nova versão.` : `Versão ${n}, em rascunho.`}{origem === "ia" && " Feito com apoio de IA. Confira cada trecho antes de revisar."}</>}>{nutri && <><a className="botao discreto" href={`/api/folha/registro/${i}`} target="_blank" rel="noreferrer">PDF</a><a className="botao discreto" href={`/api/folha/registro/${i}?formato=word`}>Word</a></>}</Cabeca>
      <EditorRegistro key={estado + n} id={i} inicial={v} versao={versao} estado={estado} nutri={nutri} paciente={{ id, nome: p.nome }} podeGravar={grava} retomar={antes?.retomar ? { quando: dataBR(antes.data), texto: antes.retomar } : null}
        consultas={consultas.map((c) => ({ id: c.id, aberta: (c.situacao === "agendada" || c.situacao === "confirmada") && c.inicio.getTime() <= Date.now(), futura: (c.situacao === "agendada" || c.situacao === "confirmada") && c.inicio.getTime() > Date.now(), texto: `${diaCurto(c.inicio)}, ${TIPO[c.tipo]!.toLowerCase()}, ${MODALIDADE[c.modalidade]!.toLowerCase()}` }))} />
      {antigas.length > 0 && <section className="cartela abaixo"><h2>Versões anteriores</h2>{antigas.map((a) => (
        <details key={a.versao}><summary>Versão {a.versao}, guardada em {diaCurto(a.criado_em)}</summary>
          {([["relatado", "O que foi dito"], ["medido", "O que foi medido"], ["hipotese", "Hipóteses e avaliação"], ["conduta", "Conduta"], ["retomar", "Retomar na próxima"]] as const).filter(([k]) => a.conteudo[k]).map(([k, t]) => <div key={k}><h3>{t}</h3><p className="quebra">{a.conteudo[k]}</p></div>)}</details>))}</section>}
    </>
  );
}
