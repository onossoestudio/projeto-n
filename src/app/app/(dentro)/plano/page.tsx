import { Utensils } from "lucide-react";
import Link from "next/link";
import { diaCurto } from "@/comum";
import { Vazia } from "@/componentes/Cabeca";
import { Abrir } from "@/componentes/paciente/Abrir";
import { BotaoRegistrar } from "@/componentes/paciente/Registrar";
import { FolhaNaTela } from "@/componentes/paciente/FolhaNaTela";
import { semRepetir } from "@/nucleo/diario";
import { partesDoPlano, proxima } from "@/nucleo/paciente";
import { agora, doPaciente, entregue, entregues, inicio, planosDe } from "@/servidor/paciente";
export const metadata = { title: "Plano" };
export default async function P({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams, i = await inicio();
  const d = await doPaciente(async (tx) => { const l = await planosDe(tx), qual = [...l.atuais, ...l.antigos].find((p) => p.id === ver) ?? l.hoje ?? l.atuais[0] ?? l.antigos[0]; return { ...l, trocas: (await entregues(tx, ["substituicao"])).length > 0, qual, c: qual && (await entregue(tx, qual.id)) }; });
  if (!d.qual || !d.c?.folha) return <><h1>Plano</h1><section className="cartela"><Vazia icone={<Utensils size={24} />} titulo="Seu plano ainda não chegou">Ele aparece aqui quando {i.profissional} liberar.</Vazia></section></>;
  const p = partesDoPlano(d.c.folha.blocos, d.c.refeicoes, i.calorias), antigo = !d.atuais.some((x) => x.id === d.qual!.id), r = !antigo && d.qual.id === d.hoje?.id ? proxima(p.refeicoes, agora().hora) : null;
  return <><header className="pac-ola"><h1>{d.qual.titulo}</h1><p className="suave">{antigo ? "Plano anterior, liberado" : "Liberado"} em {diaCurto(d.qual.criado_em)}</p></header>
    {d.atuais.length > 1 && <div className="alternar largo rola" role="group" aria-label="Qual plano">{d.atuais.map((x) => <Link key={x.id} href={`/app/plano?ver=${x.id}`} aria-current={x.id === d.qual!.id ? "true" : undefined}>{x.titulo}</Link>)}</div>}
    {d.qual.resumo && !antigo && <section className="cartela"><h2>O que mudou</h2><p className="suave quebra">{d.qual.resumo}</p></section>}
    {p.antes.length > 0 && <FolhaNaTela blocos={p.antes} />}
    {semRepetir(p.refeicoes).map((x, n) => <details key={n} className="cartela recolhe" open={r ? r === p.refeicoes[n] : n === 0}><summary><h2>{x.nome}</h2>{x.hora && <span className="numero suave">{x.hora}</span>}</summary><FolhaNaTela blocos={x.blocos} />{!antigo && <p className="acoes"><BotaoRegistrar refeicao={x.nome} rotulo="Registrar refeição" /></p>}</details>)}
    {p.resto.map((x, n) => <details key={n} className="cartela recolhe"><summary><h2>{x.nome}</h2></summary><FolhaNaTela blocos={x.blocos} /></details>)}
    <p className="acoes">{!antigo && !!d.c.compras?.length && <Link className="botao" href="/app/compras">Lista de compras</Link>}{d.trocas && <Link className="botao discreto" href="/app/substituicoes">Lista de substituição</Link>}<Abrir url={`/api/app/folha/${d.qual.id}`} nome={d.qual.titulo} /></p>
    {d.c.folha.comIA && <p className="suave pequeno">Preparado com apoio de inteligência artificial e revisado por {i.profissional}.</p>}
    {d.antigos.length > 0 && <details className="cartela recolhe"><summary><h2>Planos anteriores</h2></summary><ul className="lista">{d.antigos.map((x) => <li key={x.id}><Link href={`/app/plano?ver=${x.id}`}>{x.titulo}</Link><p className="suave">{diaCurto(x.criado_em)}</p></li>)}</ul></details>}</>;
}
