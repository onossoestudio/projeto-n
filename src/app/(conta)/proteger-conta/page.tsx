import { redirect } from "next/navigation";
import { sessao } from "@/servidor/contexto";
import { Proteger } from "./Proteger";
export const metadata = { title: "Proteger conta" };
export default async function Pagina() {
  const u = await sessao();
  if (!u) redirect("/entrar");
  if (u.twoFactorEnabled) redirect("/");
  return <Proteger />;
}
