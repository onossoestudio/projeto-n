import { redirect } from "next/navigation";
import { dispensada, sessao } from "@/servidor/contexto";
import { Proteger, Seguir } from "./Proteger";
export const metadata = { title: "Proteger conta" };
export default async function Pagina() {
  const u = await sessao();
  if (!u) redirect("/entrar");
  if (u.twoFactorEnabled) redirect("/");
  if (await dispensada(u.id)) return <Seguir />;
  return <Proteger />;
}
