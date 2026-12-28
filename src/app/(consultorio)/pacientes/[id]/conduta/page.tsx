import { redirect } from "next/navigation";
/** Endereço antigo: a tela virou Suplementação e Orientações. */
export default async function P({ params }: { params: Promise<{ id: string }> }) { redirect(`/pacientes/${(await params).id}/suplementacao`); }
