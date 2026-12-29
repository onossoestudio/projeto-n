import { notFound } from "next/navigation";
import { Formulario } from "@/componentes/Formulario";
import { arquivarDemonstracao, criarDemonstracao } from "@/servidor/acoes-dados";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Dados" };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const n = await dados(async (tx) => Number((await tx.query<{ n: string }>("select count(*) n from app.paciente where demonstracao and arquivado_em is null")).rows[0]!.n));
  return <><section className="bloco"><h2>Exportar tudo</h2><p className="suave">Baixa um pacote com fichas, agenda, planos, financeiro e anexos em formato aberto, que outros sistemas leem. Você pode sair do app quando quiser e levar tudo.</p><p className="aviso">O pacote tem dados de saúde de todos os pacientes. Guarde em lugar protegido.</p>
      <form method="post" action="/api/exportar"><button className="botao">Exportar tudo</button></form></section>
    <section className="bloco"><h2>Pacientes de demonstração</h2><p className="suave">Duas fichas fictícias, com consultas passadas, avaliações, exames e plano, para testar e aprender sem mexer em ninguém real.</p>
      {n ? <Formulario acao={arquivarDemonstracao} botao="Arquivar demonstração" tipo="discreto" confirmar="Arquivar fichas fictícias" /> : <Formulario acao={criarDemonstracao} botao="Criar demonstração" tipo="discreto" />}</section></>;
}
