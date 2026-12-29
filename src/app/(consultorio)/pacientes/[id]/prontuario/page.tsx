import { ClipboardList, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dataBR, num } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { Imprimir } from "@/componentes/Imprimir";
import { Novo } from "@/componentes/Novo";
import { imc, type Medidas } from "@/nucleo/medidas";
import { resumirHistorico } from "@/servidor/acoes-ia";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const maxDuration = 300;
export const metadata = { title: "Prontuário" };
type L = { id: string; titulo: string; data: string; estado: string; origem: string; versao: number; relatado: string; medido: string; hipotese: string; conduta: string };
const PARTES = [["relatado", "Dito"], ["medido", "Medido"], ["hipotese", "Hipótese"], ["conduta", "Conduta"]] as const;
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p, pode, nutri } = await ficha(id);
  if (!pode("prontuario")) notFound();
  const d = await dados(async (tx) => ({
    itens: (await tx.query<L>("select id, titulo, data::text, estado, origem, versao, left(relatado, 1500) relatado, left(medido, 1500) medido, left(hipotese, 1500) hipotese, left(conduta, 1500) conduta from app.registro_clinico where paciente_id = $1 order by data desc, criado_em desc", [id])).rows,
    av: pode("avaliacoes") ? (await tx.query<{ data: string; medidas: Medidas }>("select data::text, medidas from app.avaliacao where paciente_id = $1 and arquivado_em is null order by data desc, criado_em desc limit 1", [id])).rows[0] : undefined,
    plano: pode("planos") ? (await tx.query<{ id: string; nome: string }>("select id, nome from app.plano where paciente_id = $1 and estado = 'liberado' and arquivado_em is null order by liberado_em desc limit 1", [id])).rows[0] : undefined,
  }));
  const i = d.av && imc(d.av.medidas), ultima = d.itens.find((x) => x.conduta.trim()), novo = nutri && <Novo paciente={id} que="prontuario" botao="Adicionar registro" icone={<Plus size={16} aria-hidden />} />;
  return (
    <><Cabeca sobre="Prontuário" titulo={p.nome}>{d.itens.length > 0 && <><Imprimir />{nutri && <Formulario acao={resumirHistorico} botao="Resumir histórico" icone={<Sparkles size={16} aria-hidden />} tipo="discreto" confirmar="Criar rascunho com IA"><input type="hidden" name="paciente" value={id} /></Formulario>}{novo}</>}</Cabeca>
      {d.itens.length ? <div className="com-painel"><ol className="registros">{d.itens.map((r) => <li key={r.id} className="cartela"><div className="linha titulo"><div><p className="sobre">{dataBR(r.data)}</p><h2><Link href={`/pacientes/${id}/prontuario/${r.id}`}>{r.titulo}</Link></h2></div><span className={r.estado === "revisado" ? "selo-estado" : "selo-estado cheio"}>{r.estado === "revisado" ? "Revisado" : "Rascunho"}</span></div>
          {PARTES.filter(([k]) => r[k].trim()).map(([k, t]) => <div key={k} className="parte"><h3>{t}</h3><p className="quebra">{r[k]}{r[k].length === 1500 && "…"}</p></div>)}
          {!PARTES.some(([k]) => r[k].trim()) && <p className="vazio">Em branco.</p>}{(r.origem === "ia" || r.versao > 1) && <p className="suave pequeno">{[r.origem === "ia" && "Feito com apoio de IA", r.versao > 1 && `Versão ${r.versao}`].filter(Boolean).join(". ")}</p>}</li>)}</ol>
        <aside className="cartela fixo"><h2>Resumo do paciente</h2><dl>
          <div><dt>Última avaliação</dt><dd>{d.av ? dataBR(d.av.data) : "Nenhuma"}</dd></div>{d.av?.medidas.peso && <div><dt>Peso</dt><dd>{num(d.av.medidas.peso)} kg</dd></div>}{i && <div><dt>IMC</dt><dd>{num(i)}</dd></div>}
          <div><dt>Plano em uso</dt><dd>{d.plano ? <Link href={`/pacientes/${id}/planos/${d.plano.id}`}>{d.plano.nome}</Link> : "Nenhum liberado"}</dd></div><div><dt>Registros</dt><dd>{d.itens.length}</dd></div></dl>
          {ultima && <><h3>Última conduta</h3><p className="quebra pequeno">{ultima.conduta.slice(0, 600)}</p></>}</aside></div>
        : <section className="cartela"><Vazia icone={<ClipboardList size={24} />} titulo="Nenhum registro ainda" acoes={novo}>Cada evolução separa o que foi dito, o que foi medido e o que é hipótese.</Vazia></section>}</>
  );
}
