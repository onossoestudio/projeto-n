import { convitesDaEquipe, podeAbrir, sessao } from "@/servidor/contexto";
import { Convite } from "./Convite";
export const metadata = { title: "Convite" };
export default async function Pagina() {
  const u = await sessao();
  return <Convite logado={!!u} pendente={u ? (await convitesDaEquipe(u.id))[0] : undefined} abre={!!u && podeAbrir(u.email)} />;
}
