import { redirect } from "next/navigation";
import { sessao } from "@/servidor/contexto";
import { Entrar } from "./Entrar";
export const metadata = { title: "Entrar" };
export default async function Pagina({ searchParams }: { searchParams: Promise<{ confirmado?: string }> }) {
  if (await sessao()) redirect("/");
  return <Entrar confirmado={(await searchParams).confirmado === "1"} />;
}
