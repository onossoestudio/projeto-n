import { Plus, Scale } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dataBR, num } from "@/comum";
import { AcaoItem } from "@/componentes/AcaoItem";
import { Cabeca, Cartao, Fila, Vazia } from "@/componentes/Cabeca";
import { Curvas } from "@/componentes/Curvas";
import { Grafico, type Ponto } from "@/componentes/Grafico";
import { EstimarFoto, LerArquivo } from "@/componentes/LerArquivo";
import { BotaoJanela } from "@/componentes/Janela";
import { Novo } from "@/componentes/Novo";
import { CAMPOS, METODOS, comparavel, imc, type Medidas, type Metodo } from "@/nucleo/medidas";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const maxDuration = 300;
export const metadata = { title: "Avaliação física" };
type L = { id: string; data: string; medidas: Medidas; metodo: Metodo; protocolo: string | null; gordura: string | null };
const delta = (a: number, b: number, c = 1) => { const d = a - b; return `${d > 0 ? "+" : ""}${num(d, c)}`; };
export default async function P({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ comparar?: string }> }) {
  const { id } = await params, { comparar } = await searchParams, { p, pode, nutri } = await ficha(id);
  if (!pode("avaliacoes")) notFound();
  const l = await dados(async (tx) => (await tx.query<L>("select id, data::text, medidas, metodo, protocolo, gordura from app.avaliacao where paciente_id = $1 and arquivado_em is null order by data desc, criado_em desc", [id])).rows);
  const x = (d: string) => Date.parse(`${d}T12:00:00Z`), serie = (f: (a: L) => number | null | undefined): Ponto[] => l.flatMap((a) => { const y = f(a); return y ? [{ x: x(a.data), y, rotulo: dataBR(a.data) }] : []; }).reverse();
  const atual = l[0], outra = comparar === "inicio" ? l.at(-1) : l[1];
  const iguais = atual && outra && comparavel(atual, outra);
  // Só liga no gráfico as medidas feitas do mesmo jeito que a mais recente.
  const mesmas = (a: L) => (atual && comparavel(a, atual) && a.gordura ? Number(a.gordura) : null);
  const ler = <BotaoJanela botao="Ler laudo ou foto" classe="botao discreto" sobre="Avaliação física" titulo="Ler de um laudo ou foto"><LerArquivo que="laudo" paciente={id} ir={`/pacientes/${id}/avaliacoes`} />
    {nutri && <><p className="suave">A estimativa por foto usa as fotos dos últimos 30 dias e devolve uma faixa. Ela nunca vale como medida e só é feita para adultos.</p><EstimarFoto paciente={id} /></>}</BotaoJanela>;
  return (
    <>
      <Cabeca sobre="Avaliação física" titulo={p.nome}>{l.length > 0 && <>{atual && nutri && <a className="botao discreto" href={`/api/folha/avaliacao/${atual.id}`} target="_blank" rel="noreferrer">Gerar PDF</a>}{ler}<Novo paciente={id} que="avaliacoes" botao="Nova avaliação" icone={<Plus size={16} aria-hidden />} /></>}</Cabeca>
      {l.length ? <>
        <div className="abas"><span aria-current="page">Medidas</span><Link href={`/pacientes/${id}/arquivos`}>Fotos</Link></div>
        <Fila>{l.map((a) => { const i = imc(a.medidas); return <Cartao key={a.id} href={`/pacientes/${id}/avaliacoes/${a.id}`} sobre={i ? `IMC ${num(i)}` : "Avaliação"} titulo={dataBR(a.data)} acao={<AcaoItem fazer={{ que: "arquivar", tabela: "avaliacao", id: a.id }} botao="Excluir" confirmar="Mover para a lixeira" />}>{[a.medidas.peso && `${num(a.medidas.peso)} kg`, a.gordura && `${num(Number(a.gordura))}% de gordura por ${METODOS[a.metodo].toLowerCase()}`].filter(Boolean).join(", ") || "Sem medidas"}</Cartao>; })}</Fila></>
        : <section className="cartela"><Vazia icone={<Scale size={24} />} titulo="Nenhuma avaliação ainda" acoes={<><Novo paciente={id} que="avaliacoes" botao="Nova avaliação" icone={<Plus size={16} aria-hidden />} />{ler}</>}>Registre só o que mediu. O restante fica em branco.</Vazia></section>}
      {atual && outra && outra !== atual && (
        <section className="cartela"><div className="linha titulo"><div><p className="sobre">{dataBR(outra.data)} e {dataBR(atual.data)}</p><h2>Comparação</h2></div>{l.length > 2 && <span className="alternar" role="group" aria-label="Comparar com"><Link href="?" scroll={false} aria-current={comparar !== "inicio" ? "true" : undefined}>Anterior</Link><Link href="?comparar=inicio" scroll={false} aria-current={comparar === "inicio" ? "true" : undefined}>Tempo total</Link></span>}</div>
          {!iguais && atual.gordura && outra.gordura && <p className="aviso">A gordura corporal foi medida por métodos diferentes. A diferença pode ser do aparelho, não do corpo, e por isso não aparece na tabela.</p>}
          <div className="rolagem"><table><thead><tr><th>Medida</th><th>Antes</th><th>Agora</th><th>Diferença</th></tr></thead><tbody>
            {iguais && atual.gordura && outra.gordura && <tr><td>Gordura corporal (%)</td><td>{num(Number(outra.gordura))}</td><td>{num(Number(atual.gordura))}</td><td>{delta(Number(atual.gordura), Number(outra.gordura))}</td></tr>}
            {Object.entries(CAMPOS).filter(([k]) => !(k === "bio_gordura" && iguais && atual.metodo === "bioimpedancia") && atual.medidas[k] !== undefined && outra.medidas[k] !== undefined).map(([k, c]) => <tr key={k}><td>{c[0]}{c[1] && ` (${c[1]})`}</td><td>{num(outra.medidas[k]!)}</td><td>{num(atual.medidas[k]!)}</td><td>{delta(atual.medidas[k]!, outra.medidas[k]!)}</td></tr>)}
          </tbody></table></div>
        </section>
      )}
      {p.idade !== null && p.idade < 20 && <section className="cartela"><h2>Curvas de crescimento</h2>
        <Curvas sexo={p.sexo} nascimento={p.nascimento!} avaliacoes={l} /></section>}
      {l.length > 0 && <section className="cartela graficos"><Grafico titulo="Peso" unidade="kg" series={[{ nome: "Peso", pontos: serie((a) => a.medidas.peso) }]} eixo="data" />
        <Grafico titulo={`Gordura corporal${atual ? ` por ${METODOS[atual.metodo].toLowerCase()}` : ""}`} unidade="%" series={[{ nome: "Gordura", pontos: serie(mesmas) }]} eixo="data" />
        <Grafico titulo="Cintura" unidade="cm" series={[{ nome: "Cintura", pontos: serie((a) => a.medidas.c_cintura) }]} eixo="data" /></section>}
    </>
  );
}
