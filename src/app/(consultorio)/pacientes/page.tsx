import { FUSO } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { Fichas, type NaLista } from "@/componentes/Fichas";
import { falaCom, permite } from "@/nucleo/equipe";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Pacientes" };
export default async function Pacientes({ searchParams }: { searchParams: Promise<{ busca?: string; arquivados?: string; novo?: string }> }) {
  const p = await searchParams;
  const d = await dados(async (tx, quem) => {
    const pode = permite(quem, "cadastro"), contato = falaCom(quem) || permite(quem, "recebimentos");
    return { pode, contato, exclui: quem.funcao === "nutricionista", lista: (await tx.query<NaLista>(
      `select p.id, p.nome, p.tags, extract(year from age(p.nascimento))::int idade, p.arquivado_em is not null arquivado, case when $2::boolean then p.telefone end telefone,
         case when $3::boolean then jsonb_build_object('como_chamar', p.como_chamar, 'nascimento', p.nascimento, 'sexo', p.sexo, 'email', p.email,
           'anotacao_administrativa', p.anotacao_administrativa, 'aceita_whatsapp', p.aceita_whatsapp, 'recusa_estagiaria', p.recusa_estagiaria) end dados,
         (select max((c.inicio at time zone $1)::date)::text from app.consulta c where c.paciente_id = p.id and c.situacao = 'realizada') ultima,
         (select min((c.inicio at time zone $1)::date)::text from app.consulta c where c.paciente_id = p.id and c.situacao in ('agendada','confirmada') and c.inicio > now()) proxima
       from app.paciente p where p.excluido_em is null order by lower(p.nome) limit 2000`, [FUSO, contato, pode])).rows };
  });
  return <><Cabeca sobre="Cadastro" titulo="Pacientes" nota={d.pode ? "Cadastre, altere, arquive ou exclua. Toque no nome para abrir a ficha." : "Toque no nome para abrir a ficha."} />
    <Fichas {...d} busca={(p.busca ?? "").slice(0, 80)} arquivados={p.arquivados === "1"} novo={d.pode && p.novo === "1"} /></>;
}
