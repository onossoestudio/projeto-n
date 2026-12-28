import Link from "next/link";
import { UFS } from "@/nucleo/lugares";
import { dentroDoLimite, publico } from "@/servidor/publico";
export const metadata = { title: "Encontrar nutricionista" };
type R = { endereco: string; profissional: string; registro: string; cidade: string | null; uf: string | null; areas: string[]; modalidades: string[] };
export default async function P({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await searchParams, texto = String(s.texto ?? "").slice(0, 80), uf = UFS.includes(s.uf ?? "") ? s.uf! : null, mod = ["presencial", "online"].includes(s.modalidade ?? "") ? s.modalidade! : null;
  const lista = (await dentroDoLimite("busca", 120)) ? await publico(async (tx) => (await tx.query<R>("select * from app.publico_busca($1,$2,$3)", [texto, uf, mod])).rows) : [];
  return <><div><h1>Encontrar nutricionista</h1><p className="suave">Em ordem alfabética. Ninguém paga para aparecer antes.</p></div>
    <form className="campos" role="search"><label className="campo">Nome, cidade ou área<input name="texto" type="search" defaultValue={texto} /></label><div className="par"><label className="campo">Estado<select name="uf" defaultValue={uf ?? ""}><option value="">Todos</option>{UFS.map((u) => <option key={u}>{u}</option>)}</select></label><label className="campo">Atendimento<select name="modalidade" defaultValue={mod ?? ""}><option value="">Todos</option><option value="presencial">Presencial</option><option value="online">Online</option></select></label></div><p><button className="botao">Buscar</button></p></form>
    {lista.length ? <ul className="lista">{lista.map((r) => <li key={r.endereco}><Link className="nome" href={`/p/${r.endereco}`}>{r.profissional}</Link><p className="suave">{r.registro}{r.cidade && `, ${r.cidade}`}{r.uf && `, ${r.uf}`}{r.modalidades.length > 0 && `. ${r.modalidades.join(" e ")}`}</p>{r.areas.length > 0 && <p>{r.areas.join(", ")}</p>}</li>)}</ul> : <p className="vazio">Ninguém encontrado com esses filtros.</p>}</>;
}
