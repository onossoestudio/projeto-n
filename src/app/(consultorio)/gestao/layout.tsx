import { notFound } from "next/navigation";
import { MenuFicha } from "@/componentes/MenuFicha";
import { acesso } from "@/servidor/contexto";
export default async function L({ children }: { children: React.ReactNode }) {
  const { funcao } = await acesso();
  if (funcao === "estagiaria") notFound();
  const nutri = funcao === "nutricionista";
  return (
    <><header className="topo"><div><h1>Gestão</h1><p className="suave">{nutri ? "Dinheiro do mês, serviços e quem precisa de contato." : "Recebimentos e quem precisa de contato."}</p></div></header>
      <div className="ficha"><MenuFicha base="/gestao" grupos={[["Contato", [["retornos", "Retornos"], ["espera", "Lista de espera"], ["contatos", "Primeiro contato"], ["mensagens", "Mensagens"]]], ["Dinheiro", [["", nutri ? "Mês" : "Recebimentos", "mes"], ["cobrancas", "Cobranças"], ["programas", "Serviços e programas"], ...(nutri ? [["relatorio", "Relatório"] as [string, string]] : [])]]]} /><div className="conteudo">{children}</div></div></>
  );
}
