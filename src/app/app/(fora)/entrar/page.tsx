import { redirect } from "next/navigation";
import { Entrar } from "@/app/(conta)/entrar/Entrar";
import { Esquecer } from "@/componentes/paciente/SemInternet";
import { sessao } from "@/servidor/contexto";
export const metadata = { title: "Entrar" };
export default async function P({ searchParams }: { searchParams: Promise<{ confirmado?: string; excluida?: string }> }) {
  const q = await searchParams;
  if (await sessao()) redirect("/app");
  return <><Esquecer />{q.excluida === "1" && <p className="aviso" role="status">Sua conta foi excluída.</p>}<Entrar confirmado={q.confirmado === "1"} destino="/app" criar="/app/criar-conta" /></>;
}
