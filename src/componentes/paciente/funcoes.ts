import { Bell, CalendarDays, Camera, ChefHat, ClipboardList, FileText, FlaskConical, Home, LineChart, ListChecks, MessageCircle, Repeat, Scale, ShoppingBasket, Smartphone, User, Utensils, Video, type LucideIcon } from "lucide-react";
type Onde = "comunicacao" | "acompanhamento" | null;
/** Tudo o que existe no espaço do paciente. O menu lateral e as abas saem daqui, para nunca faltar um caminho. */
export const FUNCOES: { rota: string; nome: string; texto: string; Icone: LucideIcon; onde: Onde }[] = [
  { rota: "/app", nome: "Início", texto: "", Icone: Home, onde: null },
  { rota: "/app/plano", nome: "Plano alimentar", texto: "", Icone: Utensils, onde: null },
  { rota: "/app/conversa", nome: "Chat", texto: "Tire dúvidas entre as consultas.", Icone: MessageCircle, onde: "comunicacao" },
  { rota: "/app/diario", nome: "Diário", texto: "O que você registrou e as respostas.", Icone: Camera, onde: "comunicacao" },
  { rota: "/app/monitoramento", nome: "Questionários", texto: "Pré-consulta e perguntas de acompanhamento.", Icone: ListChecks, onde: "comunicacao" },
  { rota: "/app/chamada", nome: "Videochamada", texto: "Entre por aqui na consulta online.", Icone: Video, onde: "comunicacao" },
  { rota: "/app/consultas", nome: "Agendamento", texto: "Veja suas consultas ou peça um horário.", Icone: CalendarDays, onde: "comunicacao" },
  { rota: "/app/avaliacoes", nome: "Avaliações", texto: "Medidas de cada avaliação física.", Icone: Scale, onde: "acompanhamento" },
  { rota: "/app/evolucao", nome: "Gráficos e comparação", texto: "Compare datas ou meses.", Icone: LineChart, onde: "acompanhamento" },
  { rota: "/app/exames", nome: "Exames", texto: "Resultados liberados para você.", Icone: FlaskConical, onde: "acompanhamento" },
  { rota: "/app/prescricoes", nome: "Prescrições", texto: "Orientações e suplementos.", Icone: ClipboardList, onde: "acompanhamento" },
  { rota: "/app/materiais", nome: "Materiais", texto: "Apoio, relatórios e documentos.", Icone: FileText, onde: "acompanhamento" },
  { rota: "/app/receitas", nome: "Receitas", texto: "Preparos enviados para você.", Icone: ChefHat, onde: "acompanhamento" },
  { rota: "/app/compras", nome: "Lista de compras", texto: "", Icone: ShoppingBasket, onde: null },
  { rota: "/app/substituicoes", nome: "Lista de substituição", texto: "", Icone: Repeat, onde: null },
  { rota: "/app/avisos", nome: "Avisos", texto: "", Icone: Bell, onde: null },
  { rota: "/app/conta", nome: "Conta", texto: "", Icone: User, onde: null },
  { rota: "/app/instalar", nome: "Ícone na tela de início", texto: "", Icone: Smartphone, onde: null },
];
export const EM_ORDEM = [...FUNCOES].sort((a, b) => a.nome.localeCompare(b.nome, "pt"));
/** A aba de baixo que fica marcada em cada tela. */
export function abaDe(rota: string): string | null {
  if (rota === "/app" || rota === "/app/plano" || rota === "/app/diario" || rota === "/app/comunicacao" || rota === "/app/acompanhamento") return rota;
  if (rota === "/app/compras" || rota === "/app/substituicoes") return "/app/plano";
  const f = FUNCOES.find((x) => x.rota !== "/app" && (rota === x.rota || rota.startsWith(`${x.rota}/`)));
  return f?.onde ? `/app/${f.onde}` : rota.startsWith("/app/entrega") ? "/app/acompanhamento" : null;
}
