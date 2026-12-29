import { redirect } from "next/navigation";
import { Formulario } from "@/componentes/Formulario";
import { comoUsuario } from "@/db/conexao";
import { criarConsultorio } from "@/servidor/acoes";
import { banco } from "@/servidor/banco";
import { convitesDaEquipe, pessoa, podeAbrir } from "@/servidor/contexto";
export const metadata = { title: "Seu consultório" };
export default async function Pagina({ searchParams }: { searchParams: Promise<{ proprio?: string }> }) {
  const u = await pessoa();
  const tem = await comoUsuario(await banco(), { usuarioId: u.id }, async (tx) => (await tx.query("select 1 from app.meus_acessos()")).rows.length);
  if (tem) redirect("/");
  if (!(await searchParams).proprio && (await convitesDaEquipe(u.id)).length) redirect("/convite");
  if (!podeAbrir(u.email)) return <div><h1>Nenhum convite para esta conta</h1><p className="suave">Você entrou como {u.email}. Peça à nutricionista um convite para este e-mail.</p></div>;
  return (
    <>
      <div><h1>Seu consultório</h1><p className="suave">Para quem é nutricionista. Se você faz parte de uma equipe, abra o link do convite que recebeu.</p></div>
      <Formulario acao={criarConsultorio} botao="Criar consultório">
        <label className="campo">Nome do consultório<input name="nome" required minLength={2} maxLength={120} /></label>
        <label className="campo">Registro no conselho<input name="registro" required minLength={3} maxLength={30} placeholder="CRN-2 00000" /></label>
      </Formulario>
    </>
  );
}
