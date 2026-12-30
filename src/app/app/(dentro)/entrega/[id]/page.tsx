import { notFound } from "next/navigation";
import { z } from "zod";
import { diaCurto } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { Abrir } from "@/componentes/paciente/Abrir";
import { FolhaNaTela } from "@/componentes/paciente/FolhaNaTela";
import { citaPeso } from "@/nucleo/alergia";
import type { Bloco } from "@/nucleo/folha";
import { CAMPOS } from "@/nucleo/medidas";
import { doPaciente, entregue, inicio } from "@/servidor/paciente";
export const metadata = { title: "Detalhes" };
const VOLTA: Record<string, [string, string]> = { avaliacao: ["/app/avaliacoes", "Voltar para as avaliações"], exame: ["/app/exames", "Voltar para os exames"], orientacao: ["/app/prescricoes", "Voltar para as prescrições"], substituicao: ["/app/substituicoes", "Voltar para a lista"], receita: ["/app/receitas", "Voltar para as receitas"], plano: ["/app/plano", "Voltar para o plano"] };
const PESO = new Set(["peso", "peso_usual", "bio_massa_magra", "bio_muscular", "dxa_massa_magra"].map((k) => CAMPOS[k]![0]).concat("IMC", "Massa magra", "Massa gorda"));
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const c = await doPaciente((tx) => entregue(tx, id)), i = await inicio();
  if (!c?.folha) notFound();
  const relatorio = c.tipo === "relatorio";
  // Avaliação ou relatório liberado antes do combinado de não falar de peso: a tela esconde e o PDF não é oferecido.
  const esconde = (relatorio || c.tipo === "avaliacao") && i.sem_peso && c.folha.blocos.some((b) => (b.t === "tabela" && b.linhas.some((l) => PESO.has(l[0]!))) || (b.t === "grafico" && b.titulo === "Peso") || (relatorio && "texto" in b && citaPeso(b.texto)) || (relatorio && b.t === "lista" && b.itens.some(citaPeso)));
  const blocos = esconde ? c.folha.blocos.flatMap((b): Bloco[] => (b.t === "tabela" ? [{ ...b, linhas: b.linhas.filter((l) => !PESO.has(l[0]!)) }] : b.t === "titulo" ? [b] : !relatorio ? [] : b.t === "grafico" ? (b.titulo === "Peso" ? [] : [b]) : b.t === "lista" ? [{ ...b, itens: b.itens.filter((x) => !citaPeso(x)) }] : "texto" in b && citaPeso(b.texto) ? [] : [b])) : c.folha.blocos;
  return <><Cabeca titulo={c.titulo} nota={`Liberado em ${diaCurto(new Date(c.criado_em))}`} voltar={VOLTA[c.tipo] ?? ["/app/materiais", "Voltar para os materiais"]} /><section className="cartela"><FolhaNaTela blocos={blocos} /></section>{!esconde && <p className="acoes"><Abrir url={`/api/app/folha/${id}`} nome={c.titulo} /></p>}</>;
}
