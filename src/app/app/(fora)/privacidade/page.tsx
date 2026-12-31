import Link from "next/link";
import { Privacidade } from "@/componentes/Privacidade";
export const metadata = { title: "Política de privacidade" };
export default function P() { return <><Privacidade /><p className="suave"><Link href="/app">Voltar</Link></p></>; }
