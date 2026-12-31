import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Privacidade } from "@/componentes/Privacidade";
import { BotaoTema } from "@/componentes/Tema";
export const metadata = { title: "Política de privacidade" };
export default function Pagina() {
  return <><header className="privacidade-topo"><Link className="icone" href="/entrar" aria-label="Voltar" title="Voltar"><ArrowLeft size={20} aria-hidden /></Link><p className="entrada-marca"><i aria-hidden />Nutri App</p><BotaoTema classe="icone" /></header>
    <article className="cartela privacidade-folha"><Privacidade /></article></>;
}
