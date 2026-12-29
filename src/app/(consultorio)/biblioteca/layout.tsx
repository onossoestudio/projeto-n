import { MenuFicha } from "@/componentes/MenuFicha";
import { acesso } from "@/servidor/contexto";
export default async function L({ children }: { children: React.ReactNode }) {
  const { funcao } = await acesso();
  const clinica = funcao !== "secretaria";
  return (
    <><header className="topo"><div><h1>Biblioteca</h1><p className="suave">{clinica ? "Modelos, alimentos e receitas para reaproveitar." : "Mensagens prontas para enviar."}</p></div></header>
      <div className="ficha"><MenuFicha base="/biblioteca" grupos={[["Modelos", [["", "Todos", "modelos"]]], ...(clinica ? [["Alimentação", [["alimentos", "Alimentos"], ["receitas", "Receitas"], ["equivalentes", "Equivalentes"]]] as [string, [string, string][]]] : [])]} /><div className="conteudo">{children}</div></div></>
  );
}
