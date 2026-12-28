import { redirect } from "next/navigation";
import { semEstagiaria } from "@/servidor/contexto";
/** Endereço antigo: hoje isto é uma janela da agenda. */
export default async function P({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await semEstagiaria();
  const p = await searchParams, u = new URLSearchParams({ novo: "consulta" });
  for (const k of ["dia", "hora", "paciente"]) if (typeof p[k] === "string") u.set(k, p[k]);
  redirect(`/agenda?${u}`);
}
