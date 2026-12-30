import { notFound } from "next/navigation";
import { diaCurto } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { Entregar } from "@/componentes/Entregar";
import { EnviarArquivo } from "@/componentes/EnviarArquivo";
import { Formulario } from "@/componentes/Formulario";
import { apagarArquivo } from "@/servidor/acoes-ficha";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Anexos e fotos" };
type L = { id: string; nome: string; mime: string; categoria: string; criado_em: Date; tamanho: number };
const NOME: Record<string, string> = { anexo: "Anexo", exame: "Exame", laudo: "Laudo", foto_avaliacao: "Foto de avaliação", foto_refeicao: "Foto de refeição" };
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p, clinica, nutri, pode } = await ficha(id);
  const fotografias = clinica || pode("avaliacoes"), laudos = clinica || pode("exames");
  if (!fotografias && !laudos) notFound();
  const l = await dados(async (tx) => (await tx.query<L>("select a.id, a.nome, a.mime, a.categoria, a.criado_em, a.tamanho from app.arquivo a where a.paciente_id = $1 and a.categoria not in ('audio', 'rotulo', 'documento_assinado', 'comprovante') and not exists (select 1 from app.registro_diario r where r.arquivo_id = a.id) order by criado_em desc", [id])).rows);
  const fotos = l.filter((a) => a.categoria === "foto_avaliacao"), resto = l.filter((a) => a.categoria !== "foto_avaliacao");
  const Apagar = ({ a }: { a: L }) => nutri && <Formulario acao={apagarArquivo} botao="Excluir" tipo="discreto" confirmar="Mover para a lixeira"><input type="hidden" name="id" value={a.id} /></Formulario>;
  return (
    <>
      <Cabeca sobre={clinica ? "Anexos e fotos" : "Fotos e laudos"} titulo={p.nome} />
      <div className="pilha">{fotografias && <section className="cartela"><h2>Fotos de avaliação</h2><p className="suave">Só a nutricionista e quem ela autoriza veem. Não há opção de publicar.</p>
        {fotos.length > 0 && <ul className="fotos">{fotos.map((a) => <li key={a.id}><a href={`/api/arquivos/${a.id}`} target="_blank" rel="noreferrer"><img src={`/api/arquivos/${a.id}`} alt={`Foto de ${diaCurto(a.criado_em)}`} loading="lazy" /></a><p className="suave">{diaCurto(a.criado_em)}</p><Apagar a={a} /></li>)}</ul>}
        {!clinica && !fotos.length && <p className="vazio">Nenhuma foto.</p>}
        {clinica && <EnviarArquivo categoria="foto_avaliacao" paciente={id} rotulo="Adicionar fotos" aceita="image/jpeg,image/png,image/webp" />}</section>}
      {laudos && <section className="cartela"><h2>{clinica ? "Anexos" : "Laudos"}</h2>
        {resto.length ? <ul className="lista">{resto.map((a) => <li key={a.id} className="linha"><div><a className="nome" href={`/api/arquivos/${a.id}`}>{a.nome}</a><p className="suave">{NOME[a.categoria]}, {diaCurto(a.criado_em)}, {Math.max(1, Math.round(a.tamanho / 1024))} KB</p></div><span className="acoes">{nutri && a.categoria === "anexo" && <Entregar paciente={id} tipo="material" item={a.id} />}<Apagar a={a} /></span></li>)}</ul> : <p className="vazio">{clinica ? "Nenhum anexo." : "Nenhum laudo."}</p>}
        {clinica && <EnviarArquivo categoria="anexo" paciente={id} rotulo="Adicionar anexos" aceita="application/pdf,image/jpeg,image/png,image/webp" />}</section>}</div>
    </>
  );
}
