import { PaginaAssistente } from "@/componentes/PaginaAssistente";
export const metadata = { title: "Assistente" };
export const maxDuration = 300;
export default async function P({ searchParams }: { searchParams: Promise<{ conversa?: string }> }) { return <PaginaAssistente paciente={null} conversa={(await searchParams).conversa} />; }
