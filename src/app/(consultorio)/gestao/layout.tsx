import { notFound } from "next/navigation";
import { MenuFicha, type ItemMenu } from "@/componentes/MenuFicha";
import { acesso } from "@/servidor/contexto";
import { permite, type Area } from "@/nucleo/equipe";
export default async function L({ children }: { children: React.ReactNode }) {
  const q = await acesso(), { funcao } = q;
  const estagio = funcao === "estagiaria";
  if (estagio && !permite(q, "recebimentos")) notFound();
  const nutri = funcao === "nutricionista", se = (a: Area, ...l: ItemMenu[]) => (permite(q, a) ? l : []);
  return (
    <><header className="topo"><div><h1>Gestão</h1><p className="suave">{nutri ? "Dinheiro do mês, serviços e quem precisa de contato." : estagio ? "Recebimentos, cobranças e serviços." : "Recebimentos e quem precisa de contato."}</p></div></header>
      <div className="ficha"><MenuFicha base="/gestao" grupos={[...(estagio ? [] : [["Contato", [["retornos", "Retornos"], ["aniversarios", "Aniversários"], ...se("agenda", ["espera", "Lista de espera"]), ...se("cadastro", ["contatos", "Primeiro contato"]), ["mensagens", "Mensagens"], ...(nutri ? [["satisfacao", "Satisfação"] as ItemMenu] : [])]] as [string, ItemMenu[]]]), ["Dinheiro", [...se("recebimentos", ["", nutri ? "Mês" : "Recebimentos", "mes"], ["cobrancas", "Cobranças"]), ["programas", "Serviços e programas"], ...(nutri ? [["relatorio", "Relatório"] as [string, string]] : [])]]]} /><div className="conteudo">{children}</div></div></>
  );
}
