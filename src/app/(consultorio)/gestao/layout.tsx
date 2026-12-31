import { notFound } from "next/navigation";
import { MenuFicha, type ItemMenu } from "@/componentes/MenuFicha";
import { acesso } from "@/servidor/contexto";
import { falaCom, permite, type Area } from "@/nucleo/equipe";
export default async function L({ children }: { children: React.ReactNode }) {
  const q = await acesso(), { funcao } = q;
  const contato = falaCom(q), cobra = permite(q, "recebimentos");
  if (!contato && !cobra) notFound();
  const nutri = funcao === "nutricionista", se = (a: Area, ...l: ItemMenu[]) => (permite(q, a) ? l : []);
  return (
    <><header className="topo"><div><h1>Gestão</h1><p className="suave">{nutri ? "Dinheiro do mês, serviços e quem precisa de contato." : !contato ? "Recebimentos, cobranças e serviços." : cobra ? "Recebimentos e quem precisa de contato." : "Quem precisa de contato."}</p></div></header>
      <div className="ficha"><MenuFicha base="/gestao" grupos={[...(!contato ? [] : [["Contato", [...se("agenda", ["retornos", "Retornos"]), ["aniversarios", "Aniversários"], ...se("agenda", ["espera", "Lista de espera"]), ...se("cadastro", ["contatos", "Primeiro contato"]), ["mensagens", "Mensagens"], ...(nutri ? [["satisfacao", "Satisfação"] as ItemMenu] : [])]] as [string, ItemMenu[]]]), ...(!cobra ? [] : [["Dinheiro", [["", nutri ? "Mês" : "Recebimentos", "mes"], ["cobrancas", "Cobranças"], ["programas", "Serviços e programas"], ...(nutri ? [["relatorio", "Relatório"] as [string, string]] : [])]] as [string, ItemMenu[]]])]} /><div className="conteudo">{children}</div></div></>
  );
}
