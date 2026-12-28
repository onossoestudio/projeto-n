import { notFound } from "next/navigation";
import { diaCurto, hora } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { arquivarDemonstracao, criarDemonstracao } from "@/servidor/acoes-dados";
import { acesso, dados } from "@/servidor/contexto";
import { copiaLigada } from "@/servidor/copia";
export const metadata = { title: "Dados" };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const { n, copia } = await dados(async (tx) => ({ n: Number((await tx.query<{ n: string }>("select count(*) n from app.paciente where demonstracao and arquivado_em is null")).rows[0]!.n),
    copia: (await tx.query<{ em: Date | null; falhou: boolean }>("select * from app.ultima_copia()")).rows[0] }));
  return <><section className="bloco"><h2>Exportar tudo</h2><p className="suave">Baixa um pacote com fichas, agenda, planos, financeiro e anexos em formato aberto, que outros sistemas leem. Você pode sair do app quando quiser e levar tudo.</p><p className="aviso">O pacote tem dados de saúde de todos os pacientes. Guarde em lugar protegido. A exportação fica no histórico.</p>
      <form method="post" action="/api/exportar"><button className="botao">Exportar tudo</button></form></section>
    <section className="bloco"><h2>Cópia de segurança</h2><p className="suave">Toda semana, tudo vai cifrado para o Google Drive. Ficam as oito cópias mais novas.</p>
      <p className={copiaLigada() && !copia?.falhou ? "" : "aviso"}>{!copiaLigada() ? "Desligada nesta instalação." : copia?.em ? `Última cópia completa: ${diaCurto(copia.em)}, ${hora(copia.em)}.${copia.falhou ? " A mais recente falhou." : ""}` : copia?.falhou ? "A primeira cópia falhou." : "Ainda não rodou. A primeira sai no domingo."}</p></section>
    <section className="bloco"><h2>Pacientes de demonstração</h2><p className="suave">Duas fichas fictícias, com consultas passadas, avaliações, exames e plano, para testar e aprender sem mexer em ninguém real.</p>
      {n ? <Formulario acao={arquivarDemonstracao} botao="Arquivar demonstração" tipo="discreto" confirmar="Arquivar fichas fictícias" /> : <Formulario acao={criarDemonstracao} botao="Criar demonstração" tipo="discreto" />}</section></>;
}
