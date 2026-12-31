import { FileText } from "lucide-react";
import { notFound } from "next/navigation";
import { diaCurto } from "@/comum";
import { Cabeca, Mais, Vazia } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { ListaDocumentos } from "@/componentes/ListaDocumentos";
import { CATEGORIAS, type Categoria } from "@/nucleo/documentos";
import { novoDocumento } from "@/servidor/acoes-documento";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Documentos" };
const ESTADO: Record<string, string> = { rascunho: "Rascunho", emitido: "Emitido", anulado: "Anulado" };
export default async function P({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ categoria?: string }> }) {
  const { id } = await params, { categoria = "" } = await searchParams, { p, nutri, pode } = await ficha(id);
  if (!pode("documentos")) notFound();
  const d = await dados(async (tx) => ({
    docs: (await tx.query<{ id: string; titulo: string; categoria: Categoria; estado: string; emitido_em: Date | null; criado_em: Date }>("select id, titulo, categoria, estado, emitido_em, criado_em from app.documento where paciente_id = $1 order by criado_em desc", [id])).rows,
    modelos: (await tx.query<{ id: string; nome: string }>("select id, nome from app.modelo where tipo in ('documento','pedido_exames') and arquivado_em is null order by nome")).rows,
  }));
  const filtro = Object.hasOwn(CATEGORIAS, categoria) ? categoria : "";
  const novo = (classe: string) => nutri && <BotaoJanela key={classe} botao={<>{Mais}Novo documento</>} classe={classe} sobre="Documentos" titulo="Novo documento" icone={<FileText size={20} />}><Formulario acao={novoDocumento} botao="Criar documento" className="campos"><input type="hidden" name="paciente" value={id} />
    <fieldset className="limpo"><legend className="rotulo">Categoria</legend><div className="cartoes-escolha"><label><input type="radio" name="comeco" value="atendimento" defaultChecked={filtro === "termo"} /><span>Termo de atendimento<small>Tudo em um só</small></span></label>{Object.entries(CATEGORIAS).map(([k, n]) => <label key={k}><input type="radio" name="comeco" value={k} defaultChecked={k === (filtro === "termo" ? "" : filtro || "atestado")} /><span>{k === "termo" ? "Outro termo" : n}</span></label>)}{d.modelos.map((m) => <label key={m.id}><input type="radio" name="comeco" value={m.id} /><span>{m.nome}<small>Seu modelo</small></span></label>)}</div></fieldset></Formulario></BotaoJanela>;
  return <><Cabeca sobre="Documentos" titulo={p.nome} />
    {d.docs.length ? <ListaDocumentos base={`/pacientes/${id}/documentos`} inicial={filtro} categorias={CATEGORIAS} novo={novo("")} docs={d.docs.map((x) => ({ id: x.id, titulo: x.titulo, categoria: x.categoria, nota: `${ESTADO[x.estado]} em ${diaCurto(x.emitido_em ?? x.criado_em)}` }))} />
      : <section className="cartela"><Vazia icone={<FileText size={24} />} titulo="Nenhum documento ainda" acoes={novo("botao")}>{nutri ? "Atestado, relatório, encaminhamento, pedido de exames, recibo e contrato. Você revisa antes de emitir." : "O que a nutricionista emitir para esta pessoa aparece aqui."}</Vazia></section>}</>;
}
