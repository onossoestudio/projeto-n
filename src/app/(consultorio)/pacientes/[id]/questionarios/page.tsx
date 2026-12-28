import { ListaFormularios } from "@/componentes/ListaFormularios";
export const metadata = { title: "Questionários" };
export default async function P({ params }: { params: Promise<{ id: string }> }) { return <ListaFormularios paciente={(await params).id} tipo="questionario" />; }
