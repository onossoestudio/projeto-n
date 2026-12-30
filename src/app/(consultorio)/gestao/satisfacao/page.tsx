import { MessageCircleHeart } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { dataBR, diaCurto, num } from "@/comum";
import { Vazia } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { PedirOpiniao } from "@/componentes/PedirOpiniao";
import { SQL_PEDIR } from "@/nucleo/satisfacao";
import { lerSatisfacao } from "@/servidor/acoes-conexoes";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Satisfação" };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const d = await dados(async (tx) => ({
    m: (await tx.query<{ n: number; atendimento: string | null; rotina: string | null; novas: number }>("select count(*)::int n, avg(atendimento) atendimento, avg(rotina) rotina, count(*) filter (where lida_em is null)::int novas from app.satisfacao where criado_em > now() - interval '12 months'")).rows[0]!,
    l: (await tx.query<{ id: string; paciente_id: string; nome: string; motivo: string; atendimento: number; rotina: number; comentario: string; lida_em: Date | null; criado_em: Date }>("select s.id, s.paciente_id, p.nome, s.motivo, s.atendimento, s.rotina, s.comentario, s.lida_em, s.criado_em from app.satisfacao s join app.paciente p on p.id = s.paciente_id order by s.criado_em desc limit 100")).rows,
    pedir: (await tx.query<{ alvo: string; motivo: "consulta" | "programa"; paciente_id: string; nome: string; quando: string; enviado: boolean }>(SQL_PEDIR)).rows,
  }));
  return <><section className="bloco"><h2>Últimos 12 meses</h2>{d.m.n ? <dl className="placar"><div><dt>Atendimento</dt><dd className="numero">{num(Number(d.m.atendimento))}<small> de 5</small></dd></div><div><dt>Cabe na rotina</dt><dd className="numero">{num(Number(d.m.rotina))}<small> de 5</small></dd></div><div><dt>Respostas</dt><dd className="numero">{d.m.n}</dd></div></dl> : <Vazia icone={<MessageCircleHeart size={24} />} titulo="Nenhuma resposta ainda">São duas notas e um comentário. Só você lê, e nada vai para a página pública.</Vazia>}</section>
    <section className="bloco"><h2>Quem ouvir agora</h2><p className="suave">Consultas dos últimos 14 dias e serviços que terminaram ou estão terminando. Quem respondeu há menos de 30 dias descansa.</p>
      {d.pedir.length ? <ul className="lista">{d.pedir.map((x) => <li key={x.alvo} className="linha"><div><Link className="nome" href={`/pacientes/${x.paciente_id}`}>{x.nome}</Link><p className="suave">{x.motivo === "consulta" ? `Consulta em ${dataBR(x.quando)}` : `Serviço até ${dataBR(x.quando)}`}{x.enviado && ". Já existe um link valendo"}</p></div><PedirOpiniao alvo={x.alvo} /></li>)}</ul> : <p className="vazio">Ninguém para ouvir agora.</p>}</section>
    {d.l.length > 0 && <section className="bloco"><div className="linha titulo"><h2>Respostas</h2>{d.m.novas > 0 && <Formulario acao={lerSatisfacao} botao="Marcar como lidas" tipo="discreto" />}</div>
      <ul className="lista">{d.l.map((s) => <li key={s.id}><Link className="nome" href={`/pacientes/${s.paciente_id}`}>{s.nome}</Link><p className="suave">{s.motivo === "consulta" ? "Sobre a consulta" : "Sobre o programa"}, em {diaCurto(s.criado_em)}. Atendimento {s.atendimento}, rotina {s.rotina}.{!s.lida_em && <b> Nova</b>}</p>{s.comentario && <p className="quebra reservado">{s.comentario}</p>}</li>)}</ul></section>}</>;
}
