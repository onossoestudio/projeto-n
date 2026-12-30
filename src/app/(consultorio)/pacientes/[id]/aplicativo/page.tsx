import Link from "next/link";
import { notFound } from "next/navigation";
import { dataBR, dataISO, diaCurto } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { ajustarApp, convidarApp, encerrarApp, entregarItem } from "@/servidor/acoes-app";
import { marcarRetirada } from "@/servidor/acoes-ficha";
import { dados } from "@/servidor/contexto";
import { SITUACAO_APP, SQL_ACESSO, type AcessoApp } from "@/servidor/espaco";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Aplicativo" };
const TIPO: Record<string, string> = { plano: "Plano", avaliacao: "Avaliação", documento: "Documento", orientacao: "Orientação ou prescrição", receita: "Receita", material: "Material", exame: "Exames", substituicao: "Lista de substituição", relatorio: "Relatório de evolução" };
type O = { tipo: string; id: string; nome: string };
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { p, nutri } = await ficha(id);
  if (!nutri) notFound();
  const d = await dados(async (tx) => ({
    a: (await tx.query<AcessoApp>(`${SQL_ACESSO} and a.paciente_id = $1`, [id])).rows[0], j: (await tx.query<{ meta_agua: number | null; mostrar_calorias: boolean; conversa: boolean }>("select meta_agua, mostrar_calorias, conversa from app.ajuste_app where paciente_id = $1", [id])).rows[0],
    entregas: (await tx.query<{ id: string; tipo: string; titulo: string; criado_em: Date }>("select id, tipo, titulo, criado_em from app.entrega where paciente_id = $1 and retirado_em is null order by criado_em desc limit 100", [id])).rows,
    opcoes: (await tx.query<O>(`select 'avaliacao' tipo, id, 'Avaliação de ' || to_char(data, 'DD/MM/YYYY') nome, 1 o from app.avaliacao where paciente_id = $1 and arquivado_em is null and metodo <> 'foto'
      union all select 'exame', id, 'Exames de ' || to_char(data, 'DD/MM/YYYY'), 6 from app.coleta where paciente_id = $1 and arquivado_em is null and estado = 'revisado'
      union all select 'documento', id, titulo, 2 from app.documento where paciente_id = $1 and estado = 'emitido' union all select 'orientacao', id, titulo, 3 from app.conduta where paciente_id = $1 and arquivado_em is null
      union all select 'receita', id, nome, 4 from app.receita where arquivado_em is null union all select 'material', id, nome, 5 from app.arquivo where arquivado_em is null and ((categoria = 'material' and paciente_id is null) or (categoria = 'anexo' and paciente_id = $1)) order by o, nome`, [id])).rows }));
  const a = d.a, ativo = a?.situacao === "ativo" || a?.situacao === "terminou", oculto = <input type="hidden" name="paciente" value={id} />;
  const convite = <Formulario acao={convidarApp} botao={a ? "Enviar novo convite" : "Convidar"} className="campos">{oculto}<label className="campo">E-mail do paciente<input type="email" name="email" required maxLength={254} defaultValue={a?.email ?? p.email ?? ""} /><small>A conta precisa usar este mesmo e-mail.</small></label><label className="campo">Acesso até (opcional)<input type="date" name="termina" min={dataISO(new Date())} /></label></Formulario>;
  return <><Cabeca sobre="Aplicativo" titulo={p.nome} />
    <section className="cartela"><div className="linha titulo"><h2>Acesso</h2><span className={`selo-estado${a?.situacao === "ativo" ? " cheio" : ""}`}>{SITUACAO_APP[a?.situacao ?? "sem"]}</span></div>
      {ativo ? <><p>{a!.email}</p><p className="suave">Desde {diaCurto(a!.aceito_em!)}{a!.visto_em && `. Último uso em ${diaCurto(a!.visto_em)}`}{a!.termina_em && `. Vale até ${dataBR(a!.termina_em)}`}</p>
        <Formulario acao={encerrarApp} botao="Encerrar acesso" tipo="discreto" confirmar="Encerrar agora">{oculto}</Formulario></>
        : <>{a && <p className="suave">Convite para {a.email}. {a.situacao === "convidado" ? `Vale até ${diaCurto(a.convite_expira_em)}.` : "Já venceu."} Um convite novo cancela o anterior.</p>}{convite}{a && <Formulario acao={encerrarApp} botao="Cancelar convite" tipo="discreto" confirmar="Cancelar agora">{oculto}</Formulario>}</>}</section>
    <section className="cartela"><h2>O que aparece</h2><Formulario acao={ajustarApp} botao="Salvar" className="campos">{oculto}{ativo && <input type="hidden" name="tem_acesso" value="on" />}<div className="par"><label className="campo">Meta de água por dia, em ml<input name="meta_agua" inputMode="numeric" defaultValue={d.j?.meta_agua ?? ""} /><small>Em branco, vale a do plano.</small></label>{ativo && <label className="campo">Acesso até<input type="date" name="termina" min={dataISO(new Date())} defaultValue={a!.termina_em ?? ""} /><small>Em branco, sem data para acabar.</small></label>}</div>
      <label className="marcar"><input type="checkbox" name="mostrar_calorias" defaultChecked={d.j?.mostrar_calorias} /><span>Mostrar as calorias do plano<small>Nunca aparecem para quem combinou não falar de peso.</small></span></label>
      <label className="marcar"><input type="checkbox" name="conversa" defaultChecked={d.j?.conversa ?? true} /><span>Chat ligado<small>Desligado, a pessoa lê as mensagens, mas não escreve.</small></span></label></Formulario></section>
    <section className="cartela"><div className="linha titulo"><h2>Entregue ao paciente</h2>{d.opcoes.length > 0 && <BotaoJanela botao="Entregar" titulo="Entregar ao paciente"><Formulario acao={entregarItem} botao="Entregar" className="campos">{oculto}<label className="campo">O que entregar<select name="item" required defaultValue=""><option value="" disabled>Escolha</option>{Object.keys(TIPO).map((t) => { const l = d.opcoes.filter((o) => o.tipo === t); return l.length > 0 && <optgroup key={t} label={TIPO[t]}>{l.map((o) => <option key={o.id} value={`${t}:${o.id}`}>{o.nome}</option>)}</optgroup>; })}</select><small>Entregar de novo troca a versão anterior.</small></label></Formulario></BotaoJanela>}</div>
      <p className="suave">O plano entra aqui quando você libera. Materiais da biblioteca ficam em <Link href="/aplicativo#materiais">Aplicativo</Link>.</p>
      {d.entregas.length ? <ul className="lista">{d.entregas.map((e) => <li key={e.id} className="linha"><div><span className="forte">{e.titulo}</span><p className="suave">{TIPO[e.tipo]}, {diaCurto(e.criado_em)}</p></div><Formulario acao={marcarRetirada} botao="Retirar" tipo="discreto" confirmar="Retirar agora"><input type="hidden" name="id" value={e.id} /></Formulario></li>)}</ul> : <p className="vazio">Nada entregue ainda.</p>}</section></>;
}
