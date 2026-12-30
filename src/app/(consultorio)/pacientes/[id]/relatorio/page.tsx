import { FileText, Plus } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dataBR, diaCurto } from "@/comum";
import { AcaoItem } from "@/componentes/AcaoItem";
import { Cabeca, Cartao, Fila, Vazia } from "@/componentes/Cabeca";
import { Entregar } from "@/componentes/Entregar";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { FolhaNaTela } from "@/componentes/paciente/FolhaNaTela";
import { citaPeso } from "@/nucleo/alergia";
import { salvarRelatorio } from "@/servidor/acoes-cuidado";
import { dados } from "@/servidor/contexto";
import { cuidadoDe } from "@/servidor/cuidados";
import { ficha } from "@/servidor/ficha";
import { montarRelatorio, periodoSugerido, type Relatorio } from "@/servidor/relatorio";
export const metadata = { title: "Relatório de evolução" };
const Campos = ({ paciente, r }: { paciente: string; r: Omit<Relatorio, "id"> & { id?: string } }) => <><input type="hidden" name="paciente" value={paciente} />{r.id && <input type="hidden" name="id" value={r.id} />}
  <div className="par"><label className="campo">De<input name="inicio" type="date" required defaultValue={r.inicio} /></label><label className="campo">Até<input name="fim" type="date" required defaultValue={r.fim} /></label></div>
  <label className="campo">Mensagem de abertura<textarea name="mensagem" rows={4} maxLength={3000} defaultValue={r.mensagem} /><small>Opcional. É a primeira coisa que a pessoa lê.</small></label>
  <label className="campo">Conquistas, uma por linha<textarea name="conquistas" rows={5} maxLength={3000} defaultValue={r.conquistas} placeholder={"Café da manhã todos os dias\nMais disposição à tarde"} /><small>Consultas, diário, medidas e gráficos do período entram sozinhos.</small></label></>;
export default async function P({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ver?: string }> }) {
  const { id } = await params, { ver } = await searchParams, { p, nutri } = await ficha(id);
  if (!nutri) notFound();
  const d = await dados(async (tx) => {
    const l = (await tx.query<Relatorio & { criado_em: Date; entregue: Date | null }>("select r.id, r.inicio::text, r.fim::text, r.conquistas, r.mensagem, r.criado_em, (select max(e.criado_em) from app.entrega e where e.tipo = 'relatorio' and e.origem_id = r.id and e.retirado_em is null) entregue from app.relatorio r where r.paciente_id = $1 and r.arquivado_em is null order by r.criado_em desc limit 30", [id])).rows, r = l.find((x) => x.id === ver) ?? l[0];
    return { l, r, folha: r && (await montarRelatorio(tx, r.id)), periodo: await periodoSugerido(tx, id), semPeso: !!(await cuidadoDe(tx, id))?.sem_peso };
  });
  const novo = (classe?: string) => <BotaoJanela botao={<><Plus size={16} aria-hidden />Novo relatório</>} classe={classe ?? "botao"} sobre="Relatório de evolução" titulo="Novo relatório" larga><Formulario acao={salvarRelatorio} botao="Montar relatório" className="campos"><Campos paciente={id} r={{ ...d.periodo, conquistas: "", mensagem: "" }} /></Formulario></BotaoJanela>;
  const { r, folha } = d;
  return <><Cabeca sobre="Relatório de evolução" titulo={p.nome}>{r && <><a className="botao discreto" href={`/api/folha/relatorio/${r.id}`} target="_blank" rel="noreferrer">Abrir PDF</a><a className="botao discreto" href={`/api/folha/relatorio/${r.id}?formato=word`}>Baixar Word</a>{novo()}</>}</Cabeca>
    {!r || !folha ? <section className="cartela"><Vazia icone={<FileText size={24} />} titulo="Nenhum relatório ainda" acoes={novo()}>Reúne gráficos, medidas e conquistas de um período, com a sua marca. Bom para fechar um programa.</Vazia></section> : <>
      {d.l.length > 1 && <Fila>{d.l.map((x) => <Cartao key={x.id} href={`?ver=${x.id}`} atual={x.id === r.id} sobre={`Feito em ${diaCurto(x.criado_em)}`} titulo={`${dataBR(x.inicio)} a ${dataBR(x.fim)}`}>{x.entregue ? "Entregue" : "Ainda não entregue"}</Cartao>)}</Fila>}
      {d.semPeso && citaPeso(`${r.mensagem} ${r.conquistas}`) && <p className="aviso">O combinado é não falar de peso, e seu texto cita peso ou calorias.</p>}
      <section className="cartela"><div className="linha titulo"><div><p className="sobre">{folha.data}</p><h2>{folha.titulo}</h2></div><span className="acoes"><BotaoJanela botao="Editar" classe="botao discreto" sobre="Relatório de evolução" titulo="Editar" larga><Formulario key={JSON.stringify(r)} acao={salvarRelatorio} botao="Salvar" className="campos"><Campos paciente={id} r={r} /></Formulario></BotaoJanela>
          <Entregar paciente={id} tipo="relatorio" item={r.id} /><AcaoItem fazer={{ que: "arquivar", tabela: "relatorio", id: r.id }} botao="Excluir" confirmar="Mover para a lixeira" /></span></div>
        {r.entregue && <p className="suave pequeno">Entregue em {diaCurto(r.entregue)}. Mudar aqui não muda o que já saiu.</p>}
        {folha.blocos.length ? <FolhaNaTela blocos={folha.blocos} /> : <p className="vazio">Não há consulta, diário nem medida neste período. Mude as datas ou escreva as conquistas.</p>}</section>
      {!folha.blocos.some((b) => b.t === "grafico") && <p className="suave pequeno">Os gráficos aparecem com duas avaliações ou mais no período. <Link href={`/pacientes/${id}/avaliacoes`}>Abrir avaliações</Link></p>}</>}</>;
}
