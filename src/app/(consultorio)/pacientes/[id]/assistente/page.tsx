import { PaginaAssistente } from "@/componentes/PaginaAssistente";
export const metadata = { title: "Assistente" };
export const maxDuration = 300;
export default async function P({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ conversa?: string }> }) { return <PaginaAssistente paciente={(await params).id} conversa={(await searchParams).conversa} />; }
