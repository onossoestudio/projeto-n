"use client";
import { Baby, BookOpen, Bot, Building2, Cake, Camera, CalendarClock, CalendarDays, Calculator, ChefHat, ChevronLeft, ChevronRight, ClipboardList, CreditCard, Database, FileText, FlaskConical, Globe, History, IdCard, Layers, Lightbulb, ListChecks, ListTodo, MessageCircleHeart, MessageSquare, MessagesSquare, Mic, NotebookPen, Paperclip, Phone, Pill, Plug, Receipt, RotateCcw, Salad, Scale, ShieldCheck, Smartphone, Sparkles, Stethoscope, Utensils, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
/** Ícone pelo caminho do item, já que o servidor não envia componentes. */
const ICONE: Record<string, LucideIcon> = {
  cadastro: IdCard, agenda: CalendarDays, programa: CreditCard, anamnese: NotebookPen, consultas: Stethoscope, prontuario: ClipboardList, linha: History, questionarios: ListChecks, gravacoes: Mic, assistente: MessageSquare,
  gestacao: Baby, avaliacoes: Scale, calculo: Calculator, exames: FlaskConical, planos: Utensils, suplementacao: Pill, orientacoes: Lightbulb, documentos: FileText, arquivos: Paperclip,
  diario: Camera, conversa: MessagesSquare, monitoramento: ListChecks, aplicativo: Smartphone,
  perfil: Building2, regras: Receipt, voz: MessageSquare, pagina: Globe, google: CalendarDays, ia: Bot, claude: Sparkles, dados: Database, historico: ShieldCheck,
  cobrancas: Receipt, retornos: RotateCcw, espera: CalendarClock, contatos: Phone, mensagens: MessageSquare, mes: Wallet, servicos: Plug, programas: Layers, relatorio: FileText, modelos: BookOpen, alimentos: Salad, receitas: Utensils, refeicoes: Salad, preparo: ChefHat, equivalentes: Layers,
  prepara: ListTodo, aniversarios: Cake, satisfacao: MessageCircleHeart,
};
export type ItemMenu = [parte: string, texto: string, icone?: string];
const EDITOR = /\/(planos|avaliacoes|calculo|anamnese|questionarios|prontuario|documentos|conduta|exames|gravacoes)\/[0-9a-f-]{36}/;
export function MenuFicha({ base, grupos, antes, quem }: { base: string; grupos: [string, ItemMenu[]][]; antes?: ReactNode; quem?: { iniciais: string; nome: string; nota: string } }) {
  const rota = usePathname(), editor = EDITOR.test(rota);
  // Nos editores o menu se recolhe sozinho. A escolha da pessoa vale até ela trocar de tipo de tela.
  const [escolha, setEscolha] = useState<{ editor: boolean; recolhido: boolean } | null>(null);
  const recolhido = escolha?.editor === editor ? escolha.recolhido : editor;
  return (
    <nav className={`menu grupos${recolhido ? " recolhido" : ""}`} aria-label={quem ? "Ficha" : "Seções"}>
      {antes}
      {quem && <button type="button" className="recolher" aria-expanded={!recolhido} title={recolhido ? "Abrir menu" : undefined} onClick={() => setEscolha({ editor, recolhido: !recolhido })}>{recolhido ? <ChevronRight size={16} aria-hidden /> : <ChevronLeft size={16} aria-hidden />}<span>{recolhido ? "Abrir menu" : "Recolher"}</span></button>}
      {quem && <Link className="quem" href={base} title={quem.nome}><span className="iniciais" aria-hidden>{quem.iniciais}</span><span><b>{quem.nome}</b><small>{quem.nota}</small></span></Link>}
      <div className="rolo" ref={(e) => { const a = e?.querySelector<HTMLElement>("[aria-current]"); if (e && a && e.scrollWidth > e.clientWidth) e.scrollLeft = a.offsetLeft - e.offsetLeft - 12; }}>{grupos.map(([nome, itens]) => (
        <div key={nome} role="group" aria-label={nome}>
          <p className="grupo">{nome}</p>
          {itens.map(([parte, texto, icone]) => {
            const href = parte ? `${base}/${parte}` : base, Icone = ICONE[icone ?? parte];
            const aqui = parte ? rota === href || rota.startsWith(`${href}/`) : rota === base;
            return <Link key={parte} href={href} title={recolhido ? texto : undefined} aria-current={aqui ? "page" : undefined}>{Icone && <Icone size={16} aria-hidden />}<span>{texto}</span></Link>;
          })}
        </div>
      ))}</div>
    </nav>
  );
}
