export type Servico = { id: string; nome: string; descricao: string; formato: string; modalidade: string | null; consultas: number; validade_dias: number | null; validade_meses: number | null; intervalo_dias: number; valor: string; parcelas: number; falta_desconta: boolean };
export const SQL_SERVICOS = "select id, nome, descricao, formato, modalidade, consultas, validade_dias, validade_meses, intervalo_dias, valor, parcelas, falta_desconta from app.programa where arquivado_em is null order by lower(nome)";
/** Serviço que pode ser escolhido na agenda. Só consulta avulsa. */
export type Avulso = { id: string; nome: string };
export const SQL_AVULSOS = "select id, nome from app.programa where arquivado_em is null and formato = 'avulsa' order by lower(nome)";
export function resumoServico(s: Pick<Servico, "consultas" | "validade_dias" | "validade_meses" | "modalidade">) {
  const n = s.validade_meses ?? s.validade_dias!, prazo = s.validade_meses ? (n === 1 ? "1 mês" : n === 12 ? "1 ano" : `${n} meses`) : n === 1 ? "1 dia" : `${n} dias`;
  return `${s.consultas === 0 ? "Sem consulta marcada" : s.consultas === 1 ? "1 consulta" : `${s.consultas} consultas`} em ${prazo}${s.modalidade ? `, só ${s.modalidade}` : ""}.`;
}
