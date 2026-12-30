import { FileText } from "lucide-react";
import Link from "next/link";
import { diaCurto } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { Abrir } from "@/componentes/paciente/Abrir";
import { doPaciente, entregues, inicio, type Entregue } from "@/servidor/paciente";
export const metadata = { title: "Materiais" };
const PARTES: [string, string][] = [["relatorio", "Relatórios de evolução"], ["orientacao", "Orientações e suplementos"], ["material", "Materiais de apoio"], ["documento", "Documentos"]];
export default async function P() {
  const l = await doPaciente((tx) => entregues(tx, PARTES.map(([k]) => k))), i = await inicio();
  const linha = (e: Entregue) => <li key={e.id} className="linha"><div>{e.arquivo && e.tipo === "material" ? <span className="nome">{e.titulo}</span> : <Link className="nome" href={`/app/entrega/${e.id}`}>{e.titulo}</Link>}<p className="suave">{diaCurto(e.criado_em)}</p></div>{e.tipo === "material" && (e.arquivo ? <Abrir url={`/api/app/arquivo/${e.arquivo}`} nome={e.titulo}>Abrir</Abrir> : <span className="suave">Não está mais disponível</span>)}{e.tipo === "documento" && e.arquivo && <Abrir url={`/api/app/arquivo/${e.arquivo}`} nome={`${e.titulo}, assinado`}>Abrir assinado</Abrir>}</li>;
  return <><Cabeca titulo="Materiais" voltar={["/app/mais", "Voltar"]} />{l.length ? PARTES.map(([k, n]) => { const x = l.filter((e) => e.tipo === k); return x.length > 0 && <section key={k} className="cartela"><h2>{n}</h2><ul className="lista">{x.map(linha)}</ul></section>; }) : <section className="cartela"><Vazia icone={<FileText size={24} />} titulo="Nenhum material ainda">Orientações, documentos e materiais que {i.profissional} enviar ficam aqui.</Vazia></section>}</>;
}
