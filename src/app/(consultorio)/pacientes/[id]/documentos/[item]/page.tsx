import Link from "next/link";
import { notFound } from "next/navigation";
import { diaCurto } from "@/comum";
import { AnexarAssinado } from "@/componentes/AnexarAssinado";
import { Cabeca } from "@/componentes/Cabeca";
import { EditorDocumento } from "@/componentes/EditorDocumento";
import { Entregar } from "@/componentes/Entregar";
import { EnviarLink } from "@/componentes/EnviarLink";
import { TextoDocumento } from "@/componentes/TextoDocumento";
import { Formulario } from "@/componentes/Formulario";
import { CATEGORIAS, type Categoria } from "@/nucleo/documentos";
import { escolhas, type Autorizacao } from "@/nucleo/termos";
import { mudarDocumento } from "@/servidor/acoes-documento";
import { apagarArquivo } from "@/servidor/acoes-ficha";
import { ficha } from "@/servidor/ficha";
import { item } from "@/servidor/item";
export const metadata = { title: "Documento" };
type L = { titulo: string; texto: string; categoria: Categoria; estado: string; codigo: string | null; emitido_em: Date | null; com_ia: boolean; aceito_em: Date | null; aceito_nome: string | null; assinado_id: string | null; assinado_em: Date | null; autorizacoes: Autorizacao[] | null; aceito_autorizacoes: Autorizacao[] | null };
export default async function P({ params }: { params: Promise<{ id: string; item: string }> }) {
  const { id, item: i } = await params, { p, nutri, pode } = await ficha(id);
  if (!pode("documentos")) notFound();
  const { versao, estado, codigo, emitido_em, com_ia, titulo, texto, categoria, aceito_em, aceito_nome, assinado_id, assinado_em, autorizacoes, aceito_autorizacoes } = await item<L>("documento", id, i, "titulo, texto, categoria, estado, codigo, emitido_em, com_ia, aceito_em, aceito_nome, assinado_id, assinado_em, autorizacoes, aceito_autorizacoes");
  const passo = (nome: string, botao: string, confirmar: string) => <Formulario acao={mudarDocumento} botao={botao} confirmar={confirmar} tipo={nome === "emitir" ? "principal" : "discreto"}><input type="hidden" name="id" value={i} /><input type="hidden" name="passo" value={nome} /></Formulario>;
  return (
    <>
      <Cabeca sobre={CATEGORIAS[categoria]} titulo={p.nome} voltar={[`/pacientes/${id}/documentos`, "Voltar para os documentos"]}><a className="botao discreto" href={`/api/folha/documento/${i}`} target="_blank" rel="noreferrer">PDF</a><a className="botao discreto" href={`/api/folha/documento/${i}?formato=word`}>Word</a></Cabeca>
      <div className="com-painel">
        {estado === "rascunho" ? <div className="cartela papel"><EditorDocumento key={i} id={i} versao={versao} inicial={{ titulo, texto }} /></div> : <section className="cartela papel"><h2>{titulo}</h2><TextoDocumento texto={texto} /></section>}
        <aside className="painel"><h2>{{ rascunho: "Rascunho", emitido: "Emitido", anulado: "Anulado" }[estado]}</h2>
          {emitido_em && <p>Em {diaCurto(emitido_em)}.</p>}{com_ia && <p>Preparado com apoio de IA.</p>}
          {codigo && <p className="suave">Código de conferência: <span className="numero">{codigo}</span></p>}
          {autorizacoes && !aceito_em && <p className="suave">Pelo link, a pessoa escolhe cada autorização e a ficha se atualiza sozinha. Assinado em papel, registre em <Link href={`/pacientes/${id}/cadastro#termos`}>Dados cadastrais</Link>.</p>}
          {estado === "rascunho" && <><p className="suave">Depois de emitido, o texto não muda mais. Se precisar corrigir, anule e faça outro.</p>{passo("emitir", "Emitir documento", "Emitir agora")}</>}
          {aceito_em ? <p>Aceito por {aceito_nome} em {diaCurto(aceito_em)}.{escolhas(autorizacoes, aceito_autorizacoes)}</p> : nutri && estado === "emitido" && <EnviarLink paciente={id} tipo="documento" alvo={i} botao="Enviar para aceite" />}
          {assinado_id && <><h3 className="secao">Assinatura digital</h3><p>PDF assinado guardado{assinado_em && ` em ${diaCurto(assinado_em)}`}.</p><p className="acoes"><a className="botao discreto" href={`/api/arquivos/${assinado_id}`}>Baixar assinado</a>{nutri && <Formulario acao={apagarArquivo} botao="Apagar" tipo="discreto" confirmar="Apagar de vez"><input type="hidden" name="id" value={assinado_id} /></Formulario>}</p><p className="suave pequeno">O app confere que há assinatura, não se ela vale. Para isso, use <a href="https://validar.iti.gov.br" target="_blank" rel="noreferrer">validar.iti.gov.br</a>.</p></>}
          {nutri && estado === "emitido" && !assinado_id && <details><summary>Assinar com certificado</summary><ol className="passos"><li>Baixe o PDF, no alto desta tela.</li><li>Assine no programa do seu certificado ou no assinador do gov.br.</li><li>Envie aqui o PDF que ele devolver.</li></ol><AnexarAssinado paciente={id} documento={i} /></details>}
          {nutri && estado === "emitido" && <Entregar paciente={id} tipo="documento" item={i} />}
          {nutri && estado === "emitido" && passo("anular", "Anular", "Anular de vez")}</aside></div>
    </>
  );
}
