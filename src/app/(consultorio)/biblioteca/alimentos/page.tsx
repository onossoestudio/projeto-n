import { permite } from "@/nucleo/equipe";
import Link from "next/link";
import { notFound } from "next/navigation";
import { num } from "@/comum";
import { AcaoItem } from "@/componentes/AcaoItem";
import { BotaoJanela } from "@/componentes/Janela";
import { LerArquivo } from "@/componentes/LerArquivo";
import { NUTRIENTES } from "@/nucleo/nutrientes";
import { buscar } from "@/servidor/comidas";
import { dados } from "@/servidor/contexto";
export const maxDuration = 300;
export const metadata = { title: "Alimentos" };
export default async function P({ searchParams }: { searchParams: Promise<{ busca?: string }> }) {
  const termo = String((await searchParams).busca ?? "").slice(0, 80);
  const d = await dados(async (tx, q) => !permite(q, "biblioteca") ? null : { achados: termo ? await buscar(tx, termo, "alimento") : [], meus: (await tx.query<{ id: string; nome: string; fonte: string }>("select id, nome, fonte from app.alimento where consultorio_id is not null and arquivado_em is null order by nome")).rows });
  if (!d) notFound();
  return (
    <>
      <section className="bloco"><h2>Consultar tabela</h2><form className="busca"><input type="search" name="busca" defaultValue={termo} aria-label="Nome do alimento" placeholder="Nome do alimento" /><button className="botao discreto">Buscar</button></form>
        {termo && (d.achados.length ? <div className="rolagem"><table className="numero"><thead><tr><th>Em 100 g</th>{(["kcal", "ptn", "cho", "lip", "fib"] as const).map((k) => <th key={k}>{NUTRIENTES[k][0]}</th>)}</tr></thead><tbody>{d.achados.map((a) => <tr key={a.id}><td>{a.nome}<small>{a.fonte}</small></td>{(["kcal", "ptn", "cho", "lip", "fib"] as const).map((k) => <td key={k}>{a.n[k] === undefined ? "Sem dado" : `${num(a.n[k], k === "kcal" ? 0 : 1)} ${NUTRIENTES[k][1]}`}</td>)}</tr>)}</tbody></table></div> : <p className="vazio">Nada encontrado.</p>)}
        <p className="suave pequeno">Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição, NEPA/UNICAMP, 2011.</p></section>
      <section className="bloco"><h2>Cadastrados por você</h2>{d.meus.length ? <ul className="lista">{d.meus.map((a) => <li key={a.id} className="linha"><div><Link className="nome" href={`/biblioteca/alimentos/${a.id}`}>{a.nome}</Link><p className="suave">{a.fonte}</p></div><AcaoItem fazer={{ que: "arquivar", tabela: "alimento", id: a.id }} botao="Excluir" confirmar="Mover para a lixeira" /></li>)}</ul> : <p className="vazio">Produtos de rótulo e alimentos que não estão na tabela entram aqui.</p>}
        <AcaoItem tipo="principal" botao="Novo alimento" fazer={{ que: "criar", tabela: "alimento", paciente: null, ir: "/biblioteca/alimentos", campos: { nome: "Novo alimento", grupo: null, fonte: "Rótulo", nutrientes: { kcal: 0 }, medidas: [] } }} />
        <BotaoJanela botao="Ler de um rótulo" classe="botao discreto" titulo="Ler de um rótulo"><LerArquivo que="rotulo" ir="/biblioteca/alimentos" /></BotaoJanela></section>
    </>
  );
}
