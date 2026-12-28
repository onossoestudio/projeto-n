import { Smartphone } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { diaCurto } from "@/comum";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { EnviarArquivo } from "@/componentes/EnviarArquivo";
import { Formulario } from "@/componentes/Formulario";
import { apagarArquivo } from "@/servidor/acoes-ficha";
import { dados } from "@/servidor/contexto";
import { SITUACAO_APP, SQL_ACESSO, type AcessoApp } from "@/servidor/espaco";
export const metadata = { title: "Aplicativo" };
export default async function P() {
  const d = await dados(async (tx, q) => q.funcao !== "nutricionista" ? null : {
    l: (await tx.query<Partial<AcessoApp> & { id: string; nome: string }>(`select p.id, p.nome, x.situacao, x.visto_em, x.email from app.paciente p left join (${SQL_ACESSO}) x on x.paciente_id = p.id where p.arquivado_em is null order by x.aceito_em is null, x.situacao is null, lower(p.nome)`)).rows,
    materiais: (await tx.query<{ id: string; nome: string; criado_em: Date; n: number }>("select a.id, a.nome, a.criado_em, (select count(distinct e.paciente_id)::int from app.entrega e where e.arquivo_id = a.id and e.retirado_em is null) n from app.arquivo a where a.categoria = 'material' and a.paciente_id is null and a.arquivado_em is null order by lower(a.nome)")).rows });
  if (!d) notFound();
  const n = (s: string) => d.l.filter((x) => x.situacao === s).length;
  return <><Cabeca titulo="Aplicativo" nota="O espaço do paciente, pelo navegador do celular." />
    <div className="pilha"><dl className="resumo cartela sem-margem"><div><dt>Usando</dt><dd>{n("ativo")}</dd></div><div><dt>Convites enviados</dt><dd>{n("convidado")}</dd></div><div><dt>Convites vencidos</dt><dd>{n("vencido")}</dd></div><div><dt>Sem acesso</dt><dd>{d.l.filter((x) => !x.situacao).length}</dd></div></dl>
      <section className="cartela"><h2>Pacientes</h2>{d.l.length ? <ul className="lista">{d.l.map((x) => <li key={x.id} className="linha"><div><Link className="nome" href={`/pacientes/${x.id}/aplicativo`}>{x.nome}</Link><p className="suave">{SITUACAO_APP[x.situacao ?? "sem"]}{x.visto_em && `, último uso em ${diaCurto(x.visto_em)}`}</p></div><Link className="botao discreto" href={`/pacientes/${x.id}/aplicativo`}>{x.situacao === "ativo" ? "Abrir" : "Convidar"}</Link></li>)}</ul> : <Vazia icone={<Smartphone size={22} />} titulo="Nenhum paciente">Cadastre um paciente para convidar.</Vazia>}</section>
      <section className="cartela" id="materiais"><h2>Materiais de apoio</h2><p className="suave">PDFs e imagens seus, para entregar a vários pacientes. Não coloque dado de paciente aqui.</p>
        {d.materiais.length > 0 && <ul className="lista">{d.materiais.map((a) => <li key={a.id} className="linha"><div><a className="nome" href={`/api/arquivos/${a.id}`}>{a.nome}</a><p className="suave">{diaCurto(a.criado_em)}, entregue a {a.n} {a.n === 1 ? "paciente" : "pacientes"}</p></div><Formulario acao={apagarArquivo} botao="Apagar" tipo="discreto" confirmar="Apagar para todos"><input type="hidden" name="id" value={a.id} /></Formulario></li>)}</ul>}
        <EnviarArquivo categoria="material" rotulo="Adicionar materiais" aceita="application/pdf,image/jpeg,image/png,image/webp" /></section></div></>;
}
