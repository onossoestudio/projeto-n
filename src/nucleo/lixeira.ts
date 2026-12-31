import { permite, type Area, type Quem } from "./equipe";
/** O que vai para a Lixeira. "clinico": tem prazo legal de guarda, então nunca sai sozinho, só quando a nutricionista manda. */
export const LIXEIRA: Record<string, { rotulo: string; titulo: string; paciente: boolean; clinico?: boolean; icone: string; quando?: string; volta?: string }> = {
  paciente: { rotulo: "Paciente", titulo: "x.nome", paciente: false, icone: "paciente", quando: "excluido_em",
    // Quem já estava arquivado antes de ser excluído volta para Arquivados.
    volta: "arquivado_em = case when arquivado_em = excluido_em then null else arquivado_em end, excluido_em = null" },
  plano: { rotulo: "Plano alimentar", titulo: "x.nome", paciente: true, clinico: true, icone: "plano" },
  avaliacao: { rotulo: "Avaliação física", titulo: "'Avaliação de ' || to_char(x.data, 'DD/MM/YYYY')", paciente: true, clinico: true, icone: "avaliacao" },
  formulario: { rotulo: "Anamnese ou questionário", titulo: "x.titulo", paciente: true, clinico: true, icone: "formulario" },
  coleta: { rotulo: "Exames", titulo: "'Exames de ' || to_char(x.data, 'DD/MM/YYYY')", paciente: true, clinico: true, icone: "coleta" },
  calculo_energetico: { rotulo: "Cálculo energético", titulo: "x.nome", paciente: true, clinico: true, icone: "calculo" },
  conduta: { rotulo: "Orientação ou suplemento", titulo: "x.titulo", paciente: true, clinico: true, icone: "conduta" },
  relatorio: { rotulo: "Relatório de evolução", titulo: "'Relatório de ' || to_char(x.inicio, 'DD/MM/YYYY') || ' a ' || to_char(x.fim, 'DD/MM/YYYY')", paciente: true, clinico: true, icone: "relatorio" },
  nota: { rotulo: "Nota", titulo: "left(x.texto, 80)", paciente: true, icone: "nota" },
  arquivo: { rotulo: "Arquivo", titulo: "x.nome", paciente: true, icone: "arquivo" },
  conversa: { rotulo: "Conversa do assistente", titulo: "x.titulo", paciente: true, icone: "conversa" },
  modelo: { rotulo: "Modelo", titulo: "x.nome", paciente: false, icone: "modelo" },
  receita: { rotulo: "Receita", titulo: "x.nome", paciente: false, icone: "receita" },
  alimento: { rotulo: "Alimento", titulo: "x.nome", paciente: false, icone: "alimento" },
  grupo_equivalente: { rotulo: "Lista de equivalentes", titulo: "x.nome", paciente: false, icone: "grupo" },
  programa: { rotulo: "Serviço", titulo: "x.nome", paciente: false, icone: "programa" },
};
/** Dias na Lixeira até a limpeza automática. O mesmo número está em app.rotina_lixeira. */
export const DIAS_NA_LIXEIRA = 30;
/** O que a equipe devolve da Lixeira: só o que ela mesma já pode mudar. Apagar de vez é da nutricionista. */
const DA_EQUIPE: Record<string, Area> = { paciente: "cadastro", plano: "planos", avaliacao: "avaliacoes", calculo_energetico: "avaliacoes", coleta: "exames", receita: "biblioteca", alimento: "biblioteca", grupo_equivalente: "biblioteca", conversa: "assistente" };
export const naLixeiraDe = (q: Quem): string[] => q.funcao === "nutricionista" ? Object.keys(LIXEIRA) : !permite(q, "lixeira") ? [] : Object.entries(DA_EQUIPE).filter(([, a]) => permite(q, a)).map(([t]) => t);
/** Uma lista só, da exclusão mais nova para a mais antiga. */
export const sqlLixeira = (tabelas: string[]) => `select * from (${tabelas.map((t) => { const d = LIXEIRA[t]!; return `select '${t}' tabela, x.id, ${d.titulo} titulo, ${d.paciente ? "p.nome" : "null::text"} paciente, x.${d.quando ?? "arquivado_em"} em from app.${t} x${d.paciente ? " left join app.paciente p on p.id = x.paciente_id" : ""} where x.${d.quando ?? "arquivado_em"} is not null`; }).join(" union all ")}) l order by em desc limit 500`;
