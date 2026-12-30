import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { FUSO, dataBR, idadeTexto, telefoneBR } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { NovoPaciente } from "@/componentes/Carteira";
import { dados } from "@/servidor/contexto";
import { permite } from "@/nucleo/equipe";
export const metadata = { title: "Pacientes" };
type L = { id: string; nome: string; telefone: string | null; idade: number | null; tags: string[]; ultima: string | null; proxima: string | null };
export default async function Pacientes({ searchParams }: { searchParams: Promise<{ busca?: string; arquivados?: string; novo?: string }> }) {
  const p = await searchParams, busca = (p.busca ?? "").slice(0, 80).trim(), arquivados = p.arquivados === "1";
  const { lista, pode, contato } = await dados(async (tx, quem) => ({
    pode: permite(quem, "cadastro"), contato: quem.funcao !== "estagiaria",
    lista: (await tx.query<L>(
      `select p.id, p.nome, p.telefone, p.tags, extract(year from age(p.nascimento))::int idade,
         (select max((c.inicio at time zone $3)::date)::text from app.consulta c where c.paciente_id = p.id and c.situacao = 'realizada') ultima,
         (select min((c.inicio at time zone $3)::date)::text from app.consulta c where c.paciente_id = p.id and c.situacao in ('agendada','confirmada') and c.inicio > now()) proxima
       from app.paciente p where (p.arquivado_em is not null) = $1::boolean and (strpos(lower(p.nome), lower($2)) > 0 or exists (select 1 from unnest(p.tags) t where lower(t) = lower($2)))
       order by lower(p.nome) limit 1000`, [arquivados, busca, FUSO])).rows,
  }));
  return (
    <>
      <Cabeca sobre="Cadastro" titulo={arquivados ? "Pacientes arquivados" : "Pacientes"} nota={<Link href={arquivados ? "/pacientes" : "/pacientes?arquivados=1"}>{arquivados ? "Ver ativos" : "Ver arquivados"}</Link>}>
        <form className="busca" role="search">{arquivados && <input type="hidden" name="arquivados" value="1" />}<input name="busca" type="search" defaultValue={busca} placeholder="Nome ou etiqueta" aria-label="Buscar por nome ou etiqueta" /><button className="botao discreto">Buscar</button></form>
        {pode && <NovoPaciente botao="Cadastrar paciente" inicial={p.novo === "1"} />}
      </Cabeca>
      {lista.length ? <ul className="cartoes soltos">{lista.map((l) => (
        <li key={l.id}><Link href={`/pacientes/${l.id}`}><span className="iniciais" aria-hidden>{l.nome[0]}</span><span><b className="reservado">{l.nome}</b><small>{idadeTexto(l)}{l.tags.length > 0 && `. ${l.tags.join(", ")}`}</small></span>
          <small className="some numero">{contato && (l.telefone ? telefoneBR(l.telefone) : "Sem telefone")}</small><small className="some">{l.proxima ? `Próxima em ${dataBR(l.proxima)}` : l.ultima ? `Última em ${dataBR(l.ultima)}` : "Sem consulta"}</small><ChevronRight size={16} aria-hidden /></Link></li>))}</ul>
        : <p className="vazio">{busca ? "Ninguém com esse nome ou etiqueta." : arquivados ? "Nenhum paciente arquivado." : "Nenhum paciente ainda."}{pode && !busca && !arquivados && <> <Link href="/pacientes/importar">Importar uma lista</Link></>}</p>}
    </>
  );
}
