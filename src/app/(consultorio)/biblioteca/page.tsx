import { permite } from "@/nucleo/equipe";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { FaltaFinalizar } from "@/componentes/FaltaFinalizar";
import { Prontos } from "@/componentes/Prontos";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Biblioteca" };
type Parte = [chave: string, nome: string, onde: string, href: string];
const PARTES: [string, Parte[]][] = [
  ["Plano", [["plano", "Planos prontos", "Entram em Novo plano, na ficha", "tipo/plano"], ["refeicao", "Refeições", "Entram dentro de um plano", "tipo/refeicao"], ["receita", "Receitas", "Entram no plano e saem em PDF", "receitas"], ["grupo", "Equivalentes", "Viram trocas no plano", "equivalentes"], ["alimento", "Alimentos", "A TACO inteira e os seus", "alimentos"]]],
  ["Conduta", [["orientacao", "Orientações", "Entram em Orientações, na ficha", "tipo/orientacao"], ["suplemento", "Suplementação", "Entra em Suplementação, na ficha", "tipo/suplemento"], ["pedido_exames", "Listas de exames", "Viram pedido em Documentos", "tipo/pedido_exames"], ["documento", "Documentos", "Começam um documento na ficha", "tipo/documento"], ["mensagem", "Mensagens", "Saem pelo WhatsApp, na ficha", "tipo/mensagem"]]],
  ["Avaliação", [["anamnese", "Anamneses", "Começam uma anamnese na ficha", "tipo/anamnese"], ["pre_consulta", "Pré-consulta", "Vão por link para a pessoa", "tipo/pre_consulta"], ["questionario", "Questionários", "Na ficha ou por link, com pontuação", "tipo/questionario"]]],
];
export default async function P() {
  const d = await dados(async (tx, q) => !permite(q, "biblioteca") ? null : { nutri: q.funcao === "nutricionista", n: Object.fromEntries((await tx.query<{ tipo: string; n: number }>(`select case when tipo in ('manipulado', 'fitoterapico') then 'suplemento' else tipo end tipo, count(*)::int n from app.modelo where arquivado_em is null group by 1
    union all select 'receita', count(*)::int from app.receita where arquivado_em is null union all select 'grupo', count(*)::int from app.grupo_equivalente where arquivado_em is null union all select 'alimento', count(*)::int from app.alimento where arquivado_em is null`)).rows.map((x) => [x.tipo, x.n])) as Record<string, number> });
  if (!d) redirect("/biblioteca/tipo/mensagem");
  return <>
    {d.nutri && <section className="cartela linha"><div><h2>Conteúdo pronto</h2><p className="suave">Planos, receitas, equivalentes, orientações e modelos para começar. Tudo pode ser mudado, e o que você já tem fica como está.</p></div><Prontos o="tudo" botao="Preencher a biblioteca" /></section>}
    {PARTES.map(([grupo, l]) => <section className="cartela" key={grupo}><h2>{grupo}</h2><ul className="estante">{l.map(([chave, nome, onde, href]) => <li key={chave}><Link href={`/biblioteca/${href}`}><b>{nome}</b><span className="suave pequeno">{onde}</span><span className="numero">{d.n[chave] ?? 0}</span><ChevronRight size={16} aria-hidden /></Link></li>)}</ul></section>)}
    <section className="cartela"><h2>Para o paciente</h2><ul className="estante"><li><Link href="/aplicativo"><b>Materiais</b><span className="suave pequeno">Arquivos que aparecem no espaço do paciente</span><ChevronRight size={16} aria-hidden /></Link></li></ul>
      <FaltaFinalizar>Fotos dos alimentos: o lugar já existe em cada refeição do plano. Falta escolher um banco de imagens com licença.</FaltaFinalizar></section></>;
}
