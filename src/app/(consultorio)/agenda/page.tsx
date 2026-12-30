import { Agenda } from "@/componentes/Agenda";
import { abrirPelo, agendaDe } from "@/servidor/agenda";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Agenda" };
export default async function P({ searchParams }: { searchParams: Promise<{ dia?: string; ver?: string; novo?: string; hora?: string; paciente?: string }> }) {
  const p = await searchParams, a = await dados((tx, q) => agendaDe(tx, q, p)), abrir = a.pode ? abrirPelo(p) : null;
  return <><h1 className="armadilha">Agenda</h1><Agenda key={abrir ? "abrir" : "agenda"} a={a} base="/agenda" completa abrir={abrir} /></>;
}
