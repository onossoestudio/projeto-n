import Link from "next/link";
import { Formulario } from "@/componentes/Formulario";
import { salvarConsultorio } from "@/servidor/acoes";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Perfil" };
export default async function Perfil() {
  const { quem, c } = await dados(async (tx, quem) => ({ quem, c: (await tx.query<{ nome: string; registro_profissional: string }>("select nome, registro_profissional from app.consultorio")).rows[0]! }));
  if (quem.funcao !== "nutricionista") return <section className="bloco"><h2>Consultório</h2><p>{c.nome}<br /><span className="suave">{c.registro_profissional}</span></p></section>;
  return <><section className="bloco"><h2>Consultório</h2><Formulario acao={salvarConsultorio} botao="Salvar dados" className="campos">
      <label className="campo">Nome<input name="nome" required minLength={2} maxLength={120} defaultValue={c.nome} /></label>
      <label className="campo">Registro no conselho<input name="registro" required minLength={3} maxLength={30} defaultValue={c.registro_profissional} /><small>Inclua a sigla do regional, por exemplo CRN-2 12345.</small></label></Formulario></section>
    <section className="bloco"><div className="linha"><div><h2>Marca nos documentos</h2><p className="suave">Logo, assinatura, contato e formato da folha.</p></div><Link className="botao discreto" href="/personalizacao">Abrir personalização</Link></div></section></>;
}
