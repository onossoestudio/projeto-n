"use client";
import { Bell, Camera, Ellipsis, Home, LineChart, Utensils, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { iniciaisDe } from "@/comum";
const ITENS: [string, string, LucideIcon][] = [["/app", "Início", Home], ["/app/plano", "Plano", Utensils], ["/app/diario", "Diário", Camera], ["/app/evolucao", "Evolução", LineChart], ["/app/mais", "Mais", Ellipsis]];
const NO_MAIS = ["/app/consultas", "/app/monitoramento", "/app/materiais", "/app/receitas", "/app/conta", "/app/instalar", "/app/entrega"];
export function BarraPaciente({ consultorio, logo, nome, novos }: { consultorio: string; logo: string | null; nome: string; novos: number }) {
  const rota = usePathname(), aqui = rota.startsWith("/app/compras") ? "/app/plano" : NO_MAIS.some((x) => rota.startsWith(x)) ? "/app/mais" : ITENS.filter(([h]) => rota === h || (h !== "/app" && rota.startsWith(h)))[0]?.[0];
  return <>
    <header className="pac-topo"><Link href="/app" className="marca">{logo ? <img src={`/api/app/logo?v=${logo}`} alt={consultorio} /> : consultorio}</Link>
      <Link href="/app/avisos" className="icone" aria-label={novos ? `Avisos: ${novos} novos` : "Avisos"}><Bell size={19} aria-hidden />{novos > 0 && <span className="conta-sino">{novos > 9 ? "9+" : novos}</span>}</Link>
      <Link href="/app/conta" className="iniciais" aria-label="Sua conta">{iniciaisDe(nome)}</Link></header>
    <nav className="pac-nav" aria-label="Principal">{ITENS.map(([h, t, I]) => <Link key={h} href={h} aria-current={aqui === h ? "page" : undefined}><I size={20} aria-hidden /><span>{t}</span></Link>)}</nav>
  </>;
}
