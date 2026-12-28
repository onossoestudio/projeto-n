import { redirect } from "next/navigation";
import { semEstagiaria } from "@/servidor/contexto";
export default async function Novo() { await semEstagiaria(); redirect("/pacientes?novo=1"); }
