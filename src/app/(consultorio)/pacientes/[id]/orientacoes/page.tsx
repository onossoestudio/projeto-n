import { ListaConduta } from "@/componentes/ListaConduta";
export const metadata = { title: "Orientações" };
export default async function P({ params }: { params: Promise<{ id: string }> }) { return <ListaConduta paciente={(await params).id} qual="orientacoes" />; }
