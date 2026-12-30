import { FlaskConical, Plus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dataBR, num } from "@/comum";
import { AcaoItem } from "@/componentes/AcaoItem";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { Entregar } from "@/componentes/Entregar";
import { Grafico } from "@/componentes/Grafico";
import { Imprimir } from "@/componentes/Imprimir";
import { BotaoJanela } from "@/componentes/Janela";
import { LerArquivo } from "@/componentes/LerArquivo";
import { Novo } from "@/componentes/Novo";
import { TabelaExames } from "@/componentes/TabelaExames";
import { posicao, type Resultado } from "@/nucleo/exames";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const maxDuration = 300;
export const metadata = { title: "Exames" };
type L = { id: string; data: string; laboratorio: string | null; estado: string; origem: string; resultados: Resultado[] };
export default async function P({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ exame?: string; coleta?: string }> }) {
  const { id } = await params, { exame, coleta } = await searchParams, { p, pode, nutri, clinica } = await ficha(id);
  if (!pode("exames")) notFound();
  const l = await dados(async (tx) => (await tx.query<L>("select id, data::text, laboratorio, estado, origem, resultados from app.coleta where paciente_id = $1 and arquivado_em is null order by data desc, criado_em desc", [id])).rows);
  const nomes = [...new Set(l.flatMap((c) => c.resultados.map((r) => r.nome)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt"));
  const escolhido = exame && nomes.includes(exame) ? exame : null;
  const historia = escolhido ? l.flatMap((c) => c.resultados.filter((r) => r.nome === escolhido && r.valor !== null).map((r) => ({ ...r, data: c.data }))).reverse() : [];
  const unidade = historia.at(-1)?.unidade ?? "", mesma = historia.filter((h) => h.unidade === unidade);
  const c = l.find((x) => x.id === coleta) ?? l[0], fora = c?.resultados.filter((r) => { const x = posicao(r); return x && x !== "Dentro da faixa"; }).length ?? 0;
  const nova = clinica && <Novo paciente={id} que="exames" botao="Nova coleta" icone={<Plus size={16} aria-hidden />} />;
  const ler = clinica && <BotaoJanela botao="Ler laudo" classe="botao discreto" sobre="Exames" titulo="Ler de um arquivo"><p className="suave">A IA copia os resultados e a faixa do laudo para um rascunho. Confira número por número antes de revisar. Precisa do termo de uso de IA.</p><LerArquivo que="exame" paciente={id} ir={`/pacientes/${id}/exames`} /></BotaoJanela>;
  return (
    <>
      <Cabeca sobre="Exames" titulo={p.nome}>{l.length > 0 && <>{ler}{nova}</>}</Cabeca>
      {nutri && <div className="abas"><span aria-current="page">Resultados</span><Link href={`/pacientes/${id}/documentos?categoria=pedido_exames`}>Pedidos</Link></div>}
      {!c ? <section className="cartela"><Vazia icone={<FlaskConical size={24} />} titulo="Nenhum exame ainda" acoes={<>{nova}{ler}</>}>Digite os resultados ou leia de um laudo. A faixa é sempre a do laboratório.</Vazia></section> : <>
        <nav className="pilulas" aria-label="Coletas">{l.map((x) => <Link key={x.id} scroll={false} href={`?coleta=${x.id}`} aria-current={x.id === c.id ? "true" : undefined}>{dataBR(x.data)}</Link>)}</nav>
        <section className="cartela"><div className="linha titulo"><div><p className="sobre">{c.laboratorio ?? "Coleta"}. {c.estado === "revisado" ? "Revisada" : "Rascunho"}{c.origem === "documento" && ", lida de documento"}</p><h2>{c.resultados.length} {c.resultados.length === 1 ? "marcador" : "marcadores"}{fora > 0 && `, ${fora} fora da faixa`}</h2></div>
          <span className="acoes"><Imprimir />{nutri && c.estado === "revisado" && <Entregar paciente={id} tipo="exame" item={c.id} />}<Link className="botao discreto" href={`/pacientes/${id}/exames/${c.id}`}>{c.estado === "revisado" || !clinica ? "Abrir coleta" : "Editar e revisar"}</Link>{clinica && c.estado === "rascunho" && <AcaoItem fazer={{ que: "arquivar", tabela: "coleta", id: c.id }} botao="Excluir" confirmar="Mover para a lixeira" />}</span></div>
          <TabelaExames key={c.id} resultados={c.resultados} /></section></>}
      {nomes.length > 0 && <section className="cartela"><h2>Evolução de um exame</h2>
        <form className="busca"><select name="exame" defaultValue={escolhido ?? ""} aria-label="Exame"><option value="">Escolha</option>{nomes.map((n) => <option key={n}>{n}</option>)}</select><button className="botao discreto">Ver</button></form>
        {escolhido && <>{mesma.length < historia.length && <p className="aviso">Há resultados em outra unidade. Eles aparecem na tabela, mas não no gráfico.</p>}
          <Grafico titulo={escolhido} unidade={unidade} casas={2} eixo="data" series={[{ nome: escolhido.slice(0, 12), pontos: mesma.map((h) => ({ x: Date.parse(`${h.data}T12:00:00Z`), y: h.valor!, rotulo: dataBR(h.data) })) }]} />
          <table><thead><tr><th>Data</th><th>Valor</th><th>Faixa do laudo</th><th>Posição</th></tr></thead><tbody>{historia.map((h) => <tr key={h.data + h.id}><td>{dataBR(h.data)}</td><td>{num(h.valor!, 3)} {h.unidade}</td><td>{h.minimo ?? "–"} a {h.maximo ?? "–"}</td><td>{posicao(h) ?? "Sem faixa"}</td></tr>)}</tbody></table></>}
      </section>}
    </>
  );
}
