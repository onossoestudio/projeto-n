import Link from "next/link";
import { redirect } from "next/navigation";
import { Formulario } from "@/componentes/Formulario";
import { Excluir, Sair } from "@/componentes/paciente/Conta";
import { Esquecer } from "@/componentes/paciente/SemInternet";
import { comoPaciente } from "@/db/conexao";
import { aceitarConviteApp, trocarPerfil } from "@/servidor/acoes-paciente";
import { banco } from "@/servidor/banco";
import { sessao } from "@/servidor/contexto";
import { perfis } from "@/servidor/paciente";
export const metadata = { title: "Seus acessos" };
export default async function P() {
  const u = await sessao();
  if (!u) redirect("/app/entrar");
  const l = await perfis(), c = await comoPaciente(await banco(), { usuarioId: u.id }, async (tx) => (await tx.query<{ id: string; consultorio: string; profissional: string; registro: string }>("select * from app.pac_convites()")).rows);
  return <><Esquecer /><div><h1>{c.length ? "Você tem um convite" : l.length ? "Seus acessos" : "Nenhum acesso ativo"}</h1>{!c.length && !l.length && <p className="suave">Peça um convite ao consultório para o e-mail {u.email}. Se o acesso acabou, os registros continuam guardados com o consultório.</p>}</div>
    {c.map((x) => <section key={x.id} className="cartela"><h2>{x.profissional}</h2><p className="suave">{x.registro}</p><Formulario acao={aceitarConviteApp} botao="Aceitar convite"><input type="hidden" name="id" value={x.id} /><label className="marcar"><input type="checkbox" name="politica" /><span>Li e concordo com a política de privacidade.</span></label><p><Link href="/app/privacidade" target="_blank">Ler a política</Link></p></Formulario></section>)}
    {l.map((x) => <section key={x.id} className="cartela"><h2>{x.nome}</h2><p className="suave">{x.consultorio}</p><Formulario acao={trocarPerfil} botao="Abrir"><input type="hidden" name="id" value={x.id} /></Formulario></section>)}
    <p><Sair /></p>{!l.length && !c.length && <details><summary>Excluir minha conta</summary><Excluir email={u.email} /></details>}</>;
}
