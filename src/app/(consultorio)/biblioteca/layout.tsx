import { notFound } from "next/navigation";
import { MenuFicha, type ItemMenu } from "@/componentes/MenuFicha";
import { acesso } from "@/servidor/contexto";
import { falaCom, permite } from "@/nucleo/equipe";
const GRUPOS: [string, ItemMenu[]][] = [
  ["Biblioteca", [["", "Tudo", "modelos"]]],
  ["Plano", [["tipo/plano", "Planos prontos", "planos"], ["tipo/refeicao", "Refeições", "refeicoes"], ["receitas", "Receitas", "preparo"], ["equivalentes", "Equivalentes"], ["alimentos", "Alimentos"]]],
  ["Conduta", [["tipo/orientacao", "Orientações", "orientacoes"], ["tipo/suplemento", "Suplementação", "suplementacao"], ["tipo/pedido_exames", "Listas de exames", "exames"], ["tipo/documento", "Documentos", "documentos"], ["tipo/mensagem", "Mensagens", "mensagens"]]],
  ["Avaliação", [["tipo/anamnese", "Anamneses", "anamnese"], ["tipo/pre_consulta", "Pré-consulta", "prontuario"], ["tipo/questionario", "Questionários", "questionarios"]]],
];
export default async function L({ children }: { children: React.ReactNode }) {
  const q = await acesso(), tudo = permite(q, "biblioteca");
  // Mensagem pronta serve a quem fala com paciente. O resto da biblioteca pede a chave.
  if (!tudo && !falaCom(q)) notFound();
  return (
    <><header className="topo"><div><h1>Biblioteca</h1><p className="suave">{tudo ? "O que você monta uma vez e usa em qualquer paciente." : "Mensagens prontas para enviar."}</p></div></header>
      <div className="ficha"><MenuFicha base="/biblioteca" grupos={tudo ? GRUPOS : [["Modelos", [["tipo/mensagem", "Mensagens", "mensagens"]]]]} /><div className="conteudo">{children}</div></div></>
  );
}
