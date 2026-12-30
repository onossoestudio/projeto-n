import { redirect } from "next/navigation";
import { exigir } from "@/servidor/contexto";
export default async function Novo() { await exigir("cadastro"); redirect("/pacientes?novo=1"); }
