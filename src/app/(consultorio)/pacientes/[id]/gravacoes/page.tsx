import Link from "next/link";
import { notFound } from "next/navigation";
import { MODALIDADE, dataBR, diaCurto, hora } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { ControlesGravacao } from "@/componentes/Gravacao";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Gravações" };
type L = { id: string; modalidade: string; segundos: number | null; arquivo_id: string | null; tem: boolean; transcrita_por: string | null; apagar_audio_em: string; criado_em: Date };
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p, nutri } = await ficha(id);
  if (!nutri) notFound();
  const d = await dados(async (tx) => ({ pode: (await tx.query<{ ok: boolean }>("select app.consentiu($1, 'gravacao_presencial') ok", [id])).rows[0]!.ok,
    l: (await tx.query<L>("select id, modalidade, segundos, arquivo_id, transcricao <> '' tem, transcrita_por, apagar_audio_em::text, criado_em from app.gravacao where paciente_id = $1 and arquivado_em is null order by criado_em desc", [id])).rows }));
  return <><Cabeca sobre="Gravações" titulo={p.nome} /><div className="pilha"><section className="cartela"><h2>Gravar consulta presencial</h2><p className="suave">Grava só o som, com o microfone deste aparelho. Avise a pessoa antes de começar. O áudio é apagado em 30 dias, o texto fica.</p>
      <ControlesGravacao paciente={{ id, nome: p.nome }} podeGravar={d.pode} />
      <p className="suave pequeno">Para consulta online, o botão de gravar fica dentro da chamada e tem termo próprio.</p></section>
    <section className="cartela"><h2>Guardadas</h2>{d.l.length ? <ul className="lista">{d.l.map((g) => <li key={g.id} className="linha"><div><Link className="nome" href={`/pacientes/${id}/gravacoes/${g.id}`}>{diaCurto(g.criado_em)}, {hora(g.criado_em)}</Link>
      <p className="suave">{MODALIDADE[g.modalidade]}{g.segundos ? `, ${Math.max(1, Math.round(g.segundos / 60))} min` : ""}. {g.tem ? (g.transcrita_por === "simulador" ? "Texto de teste" : "Com texto") : "Sem texto"}. {g.arquivo_id ? `Áudio até ${dataBR(g.apagar_audio_em)}` : "Áudio já apagado"}</p></div></li>)}</ul> : <p className="vazio">Nenhuma gravação.</p>}</section></div></>;
}
