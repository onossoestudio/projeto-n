import { Bell, CalendarDays, ChefHat, FileText, ListChecks, ShoppingBasket, Smartphone, User } from "lucide-react";
import Link from "next/link";
import { inicio } from "@/servidor/paciente";
export const metadata = { title: "Mais" };
export default async function P() {
  const i = await inicio(), n = Number(i.pendentes);
  const itens = [["consultas", "Consultas", CalendarDays], ["monitoramento", n ? `Perguntas (${n} para responder)` : "Perguntas", ListChecks], ["materiais", "Materiais", FileText], ["receitas", "Receitas", ChefHat], ["compras", "Lista de compras", ShoppingBasket], ["avisos", "Avisos", Bell], ["conta", "Conta", User], ["instalar", "Ícone na tela de início", Smartphone]] as const;
  return <><header className="pac-ola"><h1>Mais</h1></header><ul className="cartela lista pac-lista">{itens.map(([h, t, I]) => <li key={h}><Link href={`/app/${h}`}><I size={20} aria-hidden />{t}</Link></li>)}</ul>
    <p className="suave pequeno">{i.profissional}, {i.registro}{i.contato && `. Contato: ${i.contato}`}</p></>;
}
