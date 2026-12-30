import type { Funcao } from "@/comum";
import { permite, type Area } from "./equipe";
/** O que a busca encontra além de pacientes. Só o que a função e as permissões já abrem. */
export type Destino = { href: string; nome: string; grupo: "Fazer" | "Ir para"; termos: string };
type Def = [href: string, nome: string, grupo: Destino["grupo"], termos: string, quem: "todos" | "nutri" | "contato" | "clinica", area?: Area];
const DESTINOS: Def[] = [
  ["/agenda/nova", "Marcar consulta", "Fazer", "agendar horario novo atendimento", "contato", "agenda"], ["/pacientes/novo", "Cadastrar paciente", "Fazer", "novo ficha pessoa", "contato", "cadastro"],
  ["/agenda/bloquear", "Bloquear horário", "Fazer", "folga ferias almoco agenda", "contato", "agenda"], ["/gestao/cobrancas", "Cobrar pagamentos", "Fazer", "cobranca pix dinheiro vencimento atraso", "contato", "recebimentos"],
  ["/equipe", "Convidar para a equipe", "Fazer", "secretaria estagiaria acesso permissao", "nutri"], ["/gestao/satisfacao", "Pedir opinião", "Fazer", "satisfacao pesquisa nota avaliacao", "nutri"],
  ["/", "Início", "Ir para", "resumo hoje tarefas", "todos"], ["/agenda", "Agenda", "Ir para", "calendario semana mes consultas", "todos"], ["/agenda/pedidos", "Pedidos de horário", "Ir para", "solicitacao link", "contato", "agenda"],
  ["/pacientes", "Pacientes", "Ir para", "lista fichas", "todos"], ["/pre-consulta", "Pré-consulta", "Ir para", "perguntas questionario", "nutri"], ["/diario", "Diário", "Ir para", "fotos refeicoes comentarios", "clinica", "diario"],
  ["/monitoramentos", "Monitoramentos", "Ir para", "respostas acompanhamento", "clinica", "diario"], ["/biblioteca", "Biblioteca", "Ir para", "alimentos receitas modelos equivalentes materiais", "clinica", "biblioteca"],
  ["/aplicativo", "Aplicativo do paciente", "Ir para", "acesso celular convite", "nutri"], ["/personalizacao", "Personalização", "Ir para", "logo marca fonte letra", "nutri"], ["/pacientes/importar", "Importar dados", "Ir para", "planilha csv", "nutri"],
  ["/gestao", "Mês", "Ir para", "financeiro dinheiro receita despesa recebimentos", "contato", "recebimentos"], ["/gestao/retornos", "Retornos", "Ir para", "chamar voltar atrasado", "contato"], ["/gestao/aniversarios", "Aniversários", "Ir para", "parabens data nascimento", "contato"],
  ["/gestao/espera", "Lista de espera", "Ir para", "vaga fila", "contato", "agenda"], ["/gestao/contatos", "Primeiro contato", "Ir para", "interessados", "contato", "cadastro"], ["/gestao/mensagens", "Mensagens", "Ir para", "lembrete whatsapp email", "contato"],
  ["/gestao/programas", "Serviços e programas", "Ir para", "preco pacote produto valor", "contato"], ["/gestao/relatorio", "Relatório de gestão", "Ir para", "ano numeros", "nutri"], ["/assistente", "Assistente", "Ir para", "ia inteligencia artificial perguntar", "nutri"],
  ["/ajustes", "Perfil do consultório", "Ir para", "crn endereco assinatura dados ajustes", "nutri"], ["/ajustes/regras", "Preços e pagamentos", "Ir para", "pix chave retorno ajustes", "nutri"], ["/ajustes/voz", "Jeito de falar", "Ir para", "tom mensagens ajustes", "nutri"],
  ["/ajustes/pagina", "Página pública", "Ir para", "link agendamento site ajustes", "nutri"], ["/ajustes/agenda", "Google Agenda", "Ir para", "conexao calendario ajustes", "nutri"], ["/ajustes/ia", "Inteligência artificial", "Ir para", "gpt claude gemini chave ajustes", "nutri"],
  ["/ajustes/dados", "Exportar dados", "Ir para", "baixar copia seguranca ajustes", "nutri"], ["/primeiros-passos", "Primeiros passos", "Ir para", "guia configurar comecar ajuda", "nutri"], ["/lixeira", "Lixeira", "Ir para", "excluidos restaurar apagados", "nutri"],
];
export const simples = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export function destinosDe(q: { funcao: Funcao; restricoes: string[] }): Destino[] {
  const serve = { todos: true, nutri: q.funcao === "nutricionista", contato: q.funcao !== "estagiaria", clinica: q.funcao !== "secretaria" };
  return DESTINOS.filter(([, , , , quem, area]) => serve[quem] && (!area || permite(q, area))).map(([href, nome, grupo, termos]) => ({ href, nome, grupo, termos }));
}
/** Todas as palavras precisam aparecer. Nome que começa com a busca vem antes. */
export function achar(l: Destino[], busca: string): Destino[] {
  const b = simples(busca), ps = b.split(/\s+/).filter(Boolean);
  if (!ps.length) return l.filter((d) => d.grupo === "Fazer");
  const nota = (d: Destino) => { const n = simples(d.nome); return n.startsWith(b) ? 0 : n.split(/\s+/).some((p) => p.startsWith(ps[0]!)) ? 1 : 2; };
  return l.filter((d) => { const t = `${simples(d.nome)} ${d.termos}`.split(/\s+/); return ps.every((p) => t.some((x) => x.startsWith(p))); }).sort((x, y) => nota(x) - nota(y)).slice(0, 8);
}
