import Link from "next/link";
import { notFound } from "next/navigation";
import { Formulario } from "@/componentes/Formulario";
import type { Turno } from "@/nucleo/agenda";
import { UFS } from "@/nucleo/lugares";
import { salvarPagina } from "@/servidor/acoes-conexoes";
import { acesso, dados } from "@/servidor/contexto";
export const metadata = { title: "Página pública" };
type G = { endereco: string; publicada: boolean; na_busca: boolean; aceita_pedidos: boolean; cidade: string | null; uf: string | null; areas: string[]; modalidades: string[]; apresentacao: string; horarios: Turno[]; duracao: number; antecedencia_horas: number };
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export default async function P() {
  if ((await acesso()).funcao !== "nutricionista") notFound();
  const g = await dados(async (tx) => (await tx.query<G>("select * from app.pagina_publica")).rows[0]);
  const t = (dia: number, n: number) => g?.horarios.filter((h) => h.dia === dia)[n - 1];
  return <section className="bloco"><h2>Página pública</h2><p className="suave">{g?.publicada ? <>No ar em <Link href={`/p/${g.endereco}`} target="_blank">/p/{g.endereco}</Link>.</> : "Fica fora do ar até você publicar."} As regras do conselho proíbem divulgar resultado de paciente, promoção e sorteio.</p>
    <Formulario acao={salvarPagina} botao="Salvar página" className="campos">
      <label className="campo">Endereço<input name="endereco" required maxLength={59} defaultValue={g?.endereco ?? ""} placeholder="seu-nome" /></label>
      <div className="par"><label className="campo">Cidade<input name="cidade" maxLength={80} defaultValue={g?.cidade ?? ""} /></label><label className="campo">Estado<select name="uf" defaultValue={g?.uf ?? ""}><option value="">Não informar</option>{UFS.map((u) => <option key={u}>{u}</option>)}</select></label></div>
      <label className="campo">Áreas de atuação, separadas por vírgula<input name="areas" maxLength={600} defaultValue={g?.areas.join(", ") ?? ""} /><small>Só chame de especialista o que estiver registrado no conselho.</small></label>
      <label className="campo">Apresentação<textarea name="apresentacao" rows={6} maxLength={3000} defaultValue={g?.apresentacao ?? ""} /></label>
      <fieldset className="limpo opcoes"><legend>Atendimento</legend>{[["presencial", "Presencial"], ["online", "Online"]].map(([v, n]) => <label key={v} className="opcao"><input type="checkbox" name="modalidades" value={v} defaultChecked={g?.modalidades.includes(v!)} />{n}</label>)}</fieldset>
      <h3 className="secao">Pedidos de horário</h3>
      <label className="marcar"><input type="checkbox" name="aceita_pedidos" defaultChecked={g?.aceita_pedidos} />Aceitar pedidos pela página. Nenhum entra na agenda sem alguém confirmar.</label>
      <div className="par"><label className="campo">Duração em minutos<input name="duracao" type="number" min={20} max={180} step={5} defaultValue={g?.duracao ?? 60} /></label><label className="campo">Antecedência mínima em horas<input name="antecedencia" type="number" min={1} max={336} defaultValue={g?.antecedencia_horas ?? 24} /></label></div>
      <div className="rolagem"><table className="turnos"><thead><tr><th>Dia</th><th>De</th><th>Até</th><th>De</th><th>Até</th></tr></thead><tbody>{[1, 2, 3, 4, 5, 6, 0].map((d) => <tr key={d}><td>{DIAS[d]}</td>{[1, 2].flatMap((n) => [<td key={`d${n}`}><input type="time" name={`de-${d}-${n}`} defaultValue={t(d, n)?.de} aria-label={`${DIAS[d]}, início ${n}`} /></td>, <td key={`a${n}`}><input type="time" name={`ate-${d}-${n}`} defaultValue={t(d, n)?.ate} aria-label={`${DIAS[d]}, fim ${n}`} /></td>])}</tr>)}</tbody></table></div>
      <h3 className="secao">Visibilidade</h3>
      <label className="marcar"><input type="checkbox" name="publicada" defaultChecked={g?.publicada} />Publicar a página</label>
      <label className="marcar"><input type="checkbox" name="na_busca" defaultChecked={g?.na_busca} />Aparecer na busca de nutricionistas</label></Formulario></section>;
}
