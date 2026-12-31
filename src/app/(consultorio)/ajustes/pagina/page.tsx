import Link from "next/link";
import { notFound } from "next/navigation";
import { Formulario } from "@/componentes/Formulario";
import { Turnos } from "@/componentes/Turnos";
import type { Turno } from "@/nucleo/agenda";
import { LinkDaPagina } from "@/componentes/LinkDaPagina";
import { UFS, paraLink } from "@/nucleo/lugares";
import { salvarPagina } from "@/servidor/acoes-conexoes";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Página pública" };
type G = { endereco: string; publicada: boolean; na_busca: boolean; aceita_pedidos: boolean; cidade: string | null; uf: string | null; areas: string[]; modalidades: string[]; apresentacao: string; horarios: Turno[]; duracao: number; antecedencia_horas: number };
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const { g, nome } = await dados(async (tx) => ({ g: (await tx.query<G>("select * from app.pagina_publica")).rows[0], nome: (await tx.query<{ n: string }>("select coalesce(nome_profissional, nome) n from app.consultorio")).rows[0]!.n }));
  return <section className="bloco"><h2>Página pública</h2><p className="suave">{g?.publicada ? <>No ar em <Link href={`/p/${g.endereco}`} target="_blank">/p/{g.endereco}</Link>.</> : "Fica fora do ar até você publicar."} As regras do conselho proíbem divulgar resultado de paciente, promoção e sorteio.</p>
    <Formulario acao={salvarPagina} botao="Salvar página" className="campos">
      <LinkDaPagina site={(process.env.APP_URL ?? "").replace(/^https?:\/\//, "")} inicial={g?.endereco ?? paraLink(nome).replace(/-$/, "")} />
      <div className="par"><label className="campo">Cidade<input name="cidade" maxLength={80} defaultValue={g?.cidade ?? ""} /></label><label className="campo">Estado<select name="uf" defaultValue={g?.uf ?? ""}><option value="">Não informar</option>{UFS.map((u) => <option key={u}>{u}</option>)}</select></label></div>
      <label className="campo">Áreas de atuação, separadas por vírgula<input name="areas" maxLength={600} defaultValue={g?.areas.join(", ") ?? ""} /><small>Só chame de especialista o que estiver registrado no conselho.</small></label>
      <label className="campo">Apresentação<textarea name="apresentacao" rows={6} maxLength={3000} defaultValue={g?.apresentacao ?? ""} /></label>
      <fieldset className="limpo opcoes"><legend>Atendimento</legend>{[["presencial", "Presencial"], ["online", "Online"]].map(([v, n]) => <label key={v} className="opcao"><input type="checkbox" name="modalidades" value={v} defaultChecked={g?.modalidades.includes(v!)} />{n}</label>)}</fieldset>
      <h3 className="secao">Pedidos de horário</h3>
      <label className="marcar"><input type="checkbox" name="aceita_pedidos" defaultChecked={g?.aceita_pedidos} />Aceitar pedidos pela página. Nenhum entra na agenda sem alguém confirmar.</label>
      <div className="par"><label className="campo">Duração em minutos<input name="duracao" type="number" min={20} max={180} step={5} defaultValue={g?.duracao ?? 60} /></label><label className="campo">Antecedência mínima em horas<input name="antecedencia" type="number" min={1} max={336} defaultValue={g?.antecedencia_horas ?? 24} /></label></div>
      <Turnos horarios={g?.horarios ?? []} />
      <h3 className="secao">Visibilidade</h3>
      <label className="marcar"><input type="checkbox" name="publicada" defaultChecked={g?.publicada} />Publicar a página</label>
      <label className="marcar"><input type="checkbox" name="na_busca" defaultChecked={g?.na_busca} />Aparecer na busca de nutricionistas</label></Formulario></section>;
}
