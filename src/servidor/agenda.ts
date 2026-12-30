import "server-only";
import { FUSO, dataISO, dataValida, somarDias, type Funcao } from "@/comum";
import { SQL_CONSULTAS, type LinhaConsulta } from "@/componentes/Consulta";
import type { Bloqueio, DadosAgenda, Pessoa, Visao } from "@/componentes/Agenda";
import { SQL_AVULSOS, type Avulso } from "@/nucleo/servicos";
import { permite } from "@/nucleo/equipe";
import type { Consultavel } from "@/db/conexao";
/** Tudo o que o quadro da agenda mostra no período pedido. */
export async function agendaDe(tx: Consultavel, quem: { funcao: Funcao; restricoes: string[] }, pedido: { dia?: string; ver?: string }): Promise<DadosAgenda> {
  const hoje = dataISO(new Date()), dia = dataValida(pedido.dia) ? pedido.dia : hoje, visao: Visao = pedido.ver === "dia" || pedido.ver === "mes" ? pedido.ver : "semana";
  const segunda = (d: string) => somarDias(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));
  const dias = visao === "dia" ? [dia] : visao === "semana" ? Array.from({ length: 7 }, (_, i) => somarDias(segunda(dia), i)) : Array.from({ length: 42 }, (_, i) => somarDias(segunda(`${dia.slice(0, 7)}-01`), i));
  const entre = [FUSO, dias[0], dias.at(-1)], pode = permite(quem, "agenda");
  const pagina = pode ? (await tx.query<{ endereco: string; publicada: boolean; aceita_pedidos: boolean }>("select endereco, publicada, aceita_pedidos from app.pagina_publica")).rows[0] : undefined;
  return {
    dia, hoje, visao, dias, funcao: quem.funcao, pode,
    consultas: (await tx.query<LinhaConsulta>(`${SQL_CONSULTAS} where (c.inicio at time zone $1)::date between $2::date and $3::date order by c.inicio`, entre)).rows,
    bloqueios: (await tx.query<Bloqueio>("select id, inicio, fim, motivo from app.bloqueio_agenda where (inicio at time zone $1)::date <= $3::date and (fim at time zone $1)::date >= $2::date order by inicio", entre)).rows,
    pessoas: pode ? (await tx.query<Pessoa>("select id, nome from app.paciente where arquivado_em is null order by lower(nome)")).rows : [],
    avulsos: pode ? (await tx.query<Avulso>(SQL_AVULSOS)).rows : [],
    pedidos: pode ? Number((await tx.query<{ n: string }>("select count(*) n from app.pedido_horario where situacao = 'novo' and inicio > now()")).rows[0]!.n) : 0,
    pagina: pagina ? { url: `${process.env.APP_URL}/p/${pagina.endereco}`, publicada: pagina.publicada, aceita: pagina.aceita_pedidos } : null,
  };
}
/** Janela aberta pelo endereço, usada pelos atalhos de outras telas. */
export const abrirPelo = (p: { novo?: string; dia?: string; hora?: string; paciente?: string }) => (p.novo === "consulta" || p.novo === "bloquear")
  ? { aba: p.novo as "consulta" | "bloquear", ...(dataValida(p.dia) && { dia: p.dia }), ...(/^([01]\d|2[0-3]):[0-5]\d$/.test(p.hora ?? "") && { de: p.hora }), ...(p.paciente && { paciente: p.paciente }) } : null;
