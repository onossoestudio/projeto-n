import { MenuFicha } from "@/componentes/MenuFicha";
import { acesso } from "@/servidor/contexto";
export default async function L({ children }: { children: React.ReactNode }) {
  const nutri = (await acesso()).funcao === "nutricionista";
  return <><header className="topo"><h1>Ajustes</h1></header>
    {nutri ? <div className="ficha"><MenuFicha base="/ajustes" grupos={[["Consultório", [["", "Perfil", "perfil"], ["regras", "Preços e pagamentos"], ["voz", "Jeito de falar"], ["pagina", "Página pública"]]], ["Conexões", [["agenda", "Google Agenda"], ["ia", "Inteligência artificial"], ["claude", "Conexão com o Claude"], ["servicos", "Serviços"]]], ["Segurança", [["dados", "Exportar dados"], ["historico", "Histórico"]]]]} /><div className="conteudo">{children}</div></div> : children}</>;
}
