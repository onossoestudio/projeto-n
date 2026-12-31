import { CofreDoLink } from "@/componentes/Rascunhos";
import { notFound } from "next/navigation";
import { PedirHorario } from "@/componentes/PedirHorario";
import { horariosLivres, type Turno } from "@/nucleo/agenda";
import { dentroDoLimite, publico } from "@/servidor/publico";
type G = { consultorio: string; profissional: string; registro: string; contato: string | null; endereco: string | null; cidade: string | null; uf: string | null; areas: string[]; modalidades: string[]; apresentacao: string; aceita_pedidos: boolean; horarios: Turno[]; duracao: number; antecedencia: number };
const ler = async (e: string) => (/^[a-z0-9-]{3,60}$/.test(e) && (await dentroDoLimite("pagina", 200)) ? publico(async (tx) => {
  const g = (await tx.query<{ v: G | null }>("select app.publico_pagina($1) v", [e])).rows[0]!.v;
  return g && { g, ocupado: g.aceita_pedidos ? (await tx.query<{ inicio: Date; fim: Date }>("select * from app.publico_ocupado($1)", [e])).rows : [] };
}) : null);
export const metadata = { title: "Página da profissional" };
export default async function P({ params }: { params: Promise<{ endereco: string }> }) {
  const endereco = (await params).endereco.toLowerCase(), d = await ler(endereco);
  if (!d) notFound();
  const { g } = d, livres = (g.aceita_pedidos ? horariosLivres(g.horarios, g.duracao, d.ocupado, g.antecedencia, new Date()) : {});
  return <><div><h1>{g.profissional}</h1><p className="suave">Nutricionista, {g.registro}{g.cidade && `. ${g.cidade}${g.uf ? `, ${g.uf}` : ""}`}</p></div>
    {g.apresentacao && <p className="quebra">{g.apresentacao}</p>}
    <dl>{g.areas.length > 0 && <div><dt>Áreas</dt><dd>{g.areas.join(", ")}</dd></div>}{g.modalidades.length > 0 && <div><dt>Atendimento</dt><dd>{g.modalidades.join(" e ").replace(/^./, (c) => c.toUpperCase())}</dd></div>}{g.endereco && <div><dt>Endereço</dt><dd>{g.endereco}</dd></div>}{g.contato && <div><dt>Contato</dt><dd>{g.contato}</dd></div>}</dl>
    {g.aceita_pedidos && <section className="bloco"><h2>Pedir um horário</h2>{Object.keys(livres).length ? <><CofreDoLink /><PedirHorario endereco={endereco} livres={livres} modalidades={g.modalidades} /></> : <p className="vazio">Sem horários livres nas próximas semanas.</p>}</section>}</>;
}
