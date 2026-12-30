import Link from "next/link";
import { Cabeca } from "@/componentes/Cabeca";
import { AvisosAparelho, Instalar } from "@/componentes/paciente/Aparelho";
import { chavePublicaPush } from "@/servidor/push";
export const metadata = { title: "Instalar" };
export default function P() { return <><Cabeca titulo="No seu celular" voltar={["/app", "Voltar para o início"]} /><Instalar /><AvisosAparelho chave={chavePublicaPush()} /><p><Link className="botao" href="/app">Ir para o início</Link></p></>; }
