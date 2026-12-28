import { Convite } from "@/componentes/paciente/Conta";
import { sessao } from "@/servidor/contexto";
export const metadata = { title: "Convite" };
export default async function P() { return <Convite logado={!!(await sessao())} />; }
