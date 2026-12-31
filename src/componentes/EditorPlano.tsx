"use client";
import { PontoDeVolta, useRetomar } from "./Rascunhos";
import { ArrowLeft, ChevronDown, ChevronUp, Clock, CopyPlus, Droplet, Ellipsis, FlaskConical, GripVertical, Image, Mic, PanelRightClose, PanelRightOpen, PieChart, Plus, Redo2, Stethoscope, Target, Trash2, TriangleAlert, Undo2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { num } from "@/comum";
import { CHAVES, FONTE_REFERENCIA, NUTRIENTES, type Nutriente, type Totais, type referencia } from "@/nucleo/nutrientes";
import { CRITERIOS, diferenca, gramasEquivalentes, pendencias, totalDia, totalOpcao, type Comida, type Conteudo, type Criterio, type Despensa, type Item, type Meta, type Opcao, type Referencia, type Refeicao } from "@/nucleo/plano";
import { guardarMedida } from "@/servidor/acoes-plano";
import { conflitosDaComida, conflitosDoPlano, frase, trava, type Alergia } from "@/nucleo/alergia";
import { AcaoItem } from "./AcaoItem";
import { BuscaComida } from "./BuscaComida";
import { Area, Numero, novoId } from "./Campos";
import { EnviarArquivo } from "./EnviarArquivo";
import { Janela, Suspenso } from "./Janela";
import { PlanoPorVoz } from "./PlanoPorVoz";
import { Salvamento, useSalvar } from "./useSalvar";

type V = { nome: string; dias: number[]; conteudo: Conteudo; meta: Meta; com_ia: boolean };
type Grupo = { id: string; nome: string; itens: Referencia[] };
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MACROS = ["kcal", "ptn", "cho", "lip", "fib"] as const;
const VAZIO = (): Opcao => ({ id: novoId(), nome: "", texto: "", itens: [], foto: null, observacao: "" });
const mover = <T,>(l: T[], i: number, d: number) => { const n = [...l], [x] = n.splice(i, 1); n.splice(i + d, 0, x!); return n; };

type Aba = "analise" | "micros" | "metas" | "ficha" | "geral";
const ABAS: [Aba, string, LucideIcon][] = [["analise", "Dia completo", PieChart], ["micros", "Vitaminas e minerais", FlaskConical], ["metas", "Metas", Target], ["ficha", "Conduta e alergias", Stethoscope], ["geral", "Água e observações", Droplet]];

export function EditorPlano({ id, paciente, inicial, versao, despensa: d0, grupos: g0, refeicoesModelo, referencia: ref, conduta, editavel, alergias, conferidos, voltar, situacao, acoes, menu, avisos }: {
  id: string; paciente: string; inicial: V; versao: string; despensa: Despensa; grupos: Grupo[]; refeicoesModelo: { id: string; nome: string; refeicao: Refeicao }[]; referencia: ReturnType<typeof referencia>; conduta: string | null; editavel: boolean; alergias: Alergia[]; conferidos: string[];
  voltar: string; situacao: ReactNode; acoes: ReactNode; menu: ReactNode; avisos: ReactNode;
}) {
  const s = useSalvar("plano", id, inicial, versao, editavel), v = s.valor, c = v.conteudo;
  const [d, setD] = useState(d0), passado = useRef<V[]>([]), futuro = useRef<V[]>([]), marca = useRef(0), [historia, setHistoria] = useState({ antes: 0, depois: 0 });
  const [aba, setAba] = useState<Aba | null>("analise"), arrastada = useRef<number | null>(null), [ditando, setDitando] = useState(false);
  useRetomar("voz", () => setDitando(true));
  const contar = () => setHistoria({ antes: passado.current.length, depois: futuro.current.length });
  /** Digitação seguida conta como um passo só no desfazer. */
  const mudar = (n: V) => { if (Date.now() - marca.current > 800 || !passado.current.length) passado.current = [...passado.current.slice(-60), v]; marca.current = Date.now(); futuro.current = []; contar(); s.mudar(n); };
  const conteudo = (n: Conteudo) => mudar({ ...v, conteudo: n });
  const desfazer = (de: typeof passado, para: typeof futuro) => { const x = de.current.pop(); if (!x) return; para.current.push(v); marca.current = 0; contar(); s.mudar(x); };
  const moverPara = (i: number, j: number) => { if (j >= 0 && j < c.refeicoes.length && i !== j) conteudo({ ...c, refeicoes: mover(c.refeicoes, i, j - i) }); };
  const dia = totalDia(c, d), falta = pendencias(c, d), peso = v.meta.peso, macrosKcal = dia.ptn.valor * 4 + dia.cho.valor * 4 + dia.lip.valor * 9;
  const conflitos = conflitosDoPlano(alergias, c, d), novos = conflitos.filter((x) => trava(x) && !conferidos.includes(x.chave));
  const guardar = (...x: Comida[]) => setD((a) => ({ ...a, ...Object.fromEntries(x.map((y) => [y.id, y])) }));
  return (
    <div className="editor plano">
      <header className="cartela topo-plano">
        <Link className="icone volta" href={voltar} aria-label="Voltar para os planos" title="Voltar"><ArrowLeft size={20} aria-hidden /></Link>
        <div className="nome-plano"><h1 className="armadilha">Plano alimentar: {v.nome}</h1><input className="nomeado" aria-label="Nome do plano" value={v.nome} maxLength={120} readOnly={!editavel} onChange={(e) => mudar({ ...v, nome: e.target.value })} /><div className="linha-estado">{situacao}{editavel && <Salvamento s={s} />}</div></div>
        <span className="acoes">
          {editavel && <><button type="button" className="icone" aria-label="Desfazer" title="Desfazer" disabled={!historia.antes} onClick={() => desfazer(passado, futuro)}><Undo2 size={16} aria-hidden /></button><button type="button" className="icone" aria-label="Refazer" title="Refazer" disabled={!historia.depois} onClick={() => desfazer(futuro, passado)}><Redo2 size={16} aria-hidden /></button></>}
          <Suspenso rotulo="Mais opções do plano" classe="icone borda" botao={<Ellipsis size={20} aria-hidden />}><div className="menu">{editavel && <button type="button" data-fecha onClick={() => conteudo({ ...c, refeicoes: [...c.refeicoes].sort((a, b) => (a.hora || "99").localeCompare(b.hora || "99")) })}><Clock size={16} aria-hidden />Ordenar por horário</button>}{menu}</div></Suspenso>
          {acoes}</span>
      </header>
      {avisos}
      {novos.length > 0 && <div className="aviso erro" role="status"><b>Alergia registrada na ficha</b><ul>{novos.map((x) => <li key={x.chave}>{x.alimento}, em {x.onde}. {frase(x)}.</li>)}</ul></div>}
      <div className={aba ? "corpo-plano" : "corpo-plano fechado"}>
        <fieldset className="limpo pilha" disabled={!editavel}>
          <div className="dias" role="group" aria-label="Dias em que o plano vale">{DIAS.map((n, i) => <button type="button" key={n} aria-pressed={v.dias.includes(i)} onClick={() => { const x = v.dias.includes(i) ? v.dias.filter((y) => y !== i) : [...v.dias, i]; if (x.length) mudar({ ...v, dias: x }); }}>{n}</button>)}</div>
          {editavel && <button type="button" className="botao discreto por-voz" onClick={() => setDitando(true)}><Mic size={16} aria-hidden />Montar por voz</button>}
          {c.refeicoes.map((r, i) => <CartaoRefeicao key={r.id} r={r} i={i} ultima={i === c.refeicoes.length - 1} d={d} grupos={g0} modelos={refeicoesModelo} alergias={alergias} paciente={paciente} editavel={editavel} guardar={guardar}
            mudar={(x) => conteudo({ ...c, refeicoes: c.refeicoes.map((y, j) => (j === i ? x : y)) })} remover={() => conteudo({ ...c, refeicoes: c.refeicoes.filter((_, j) => j !== i) })} duplicar={c.refeicoes.length < 12 ? () => conteudo({ ...c, refeicoes: [...c.refeicoes.slice(0, i + 1), { ...structuredClone(r), id: novoId() }, ...c.refeicoes.slice(i + 1)] }) : undefined}
            mover={(n) => moverPara(i, i + n)} pegar={() => { arrastada.current = i; }} soltar={() => { if (arrastada.current !== null) moverPara(arrastada.current, i); arrastada.current = null; }} />)}
          {editavel && <button type="button" className="nova-refeicao" disabled={c.refeicoes.length >= 12} onClick={() => conteudo({ ...c, refeicoes: [...c.refeicoes, { id: novoId(), nome: "Refeição", hora: "", opcoes: [VAZIO()] }] })}><Plus size={16} aria-hidden />Adicionar refeição</button>}
        </fieldset>
        <aside className="cartela lateral-plano" aria-label="Análise do plano">
          <div className="abas-icone" role="group" aria-label="Painel">{ABAS.map(([k, n, Icone]) => <button type="button" key={k} className="icone" aria-pressed={aba === k} aria-label={n} title={n} onClick={() => setAba(k)}><Icone size={16} aria-hidden />{k === "ficha" && novos.length > 0 && <i className="ponto" aria-hidden />}</button>)}
            <button type="button" className="icone" aria-label={aba ? "Recolher painel" : "Abrir painel"} title={aba ? "Recolher painel" : "Abrir painel"} onClick={() => setAba(aba ? null : "analise")}>{aba ? <PanelRightClose size={16} aria-hidden /> : <PanelRightOpen size={16} aria-hidden />}</button></div>
          {aba && <div className="painel solto"><h2>{ABAS.find(([k]) => k === aba)![1]}</h2>
            {aba === "analise" && <><p className="suave pequeno">Soma a primeira opção de cada refeição.</p><table className="numero"><thead><tr><th>Nutriente</th><th>Plano</th><th>Meta</th></tr></thead><tbody>
            {MACROS.map((k) => { const m = k === "fib" ? null : v.meta[k], x = dia[k]; return <tr key={k}><td>{NUTRIENTES[k][0]}{k !== "kcal" && k !== "fib" && macrosKcal > 0 && <small>{num((x.valor * (k === "lip" ? 9 : 4) * 100) / macrosKcal, 0)}% da energia</small>}</td>
              <td>{num(x.valor, 0)} {NUTRIENTES[k][1]}{peso ? <small>{num(x.valor / peso, 1)} por kg</small> : null}{x.semDado > 0 && <small>{x.semDado} sem dado</small>}</td><td>{m ? <>{num(m, 0)}<small>{x.valor >= m ? "+" : ""}{num(x.valor - m, 0)}</small></> : "–"}</td></tr>; })}</tbody></table>
              {falta.length > 0 && <div className="aviso"><b>Antes de liberar</b><ul>{falta.map((f) => <li key={f}>{f}</li>)}</ul></div>}</>}
            {aba === "metas" && <><p className="suave pequeno">A energia vem do cálculo energético. Ajuste se precisar.</p><fieldset disabled={!editavel} className="limpo campos">{(["kcal", "ptn", "cho", "lip"] as const).map((k) => <Numero key={k} rotulo={NUTRIENTES[k][0]} unidade={NUTRIENTES[k][1]} valor={v.meta[k]} mudar={(x) => mudar({ ...v, meta: { ...v.meta, [k]: x } })} />)}<Numero rotulo="Peso usado na conta" unidade="kg" valor={peso} mudar={(x) => mudar({ ...v, meta: { ...v.meta, peso: x } })} /></fieldset></>}
            {aba === "micros" && <>{ref ? <table className="numero"><thead><tr><th>Nutriente</th><th>Plano</th><th>Referência</th></tr></thead><tbody>
            {CHAVES.filter((k) => !MACROS.includes(k as "kcal") || k === "fib").map((k: Nutriente) => { const x = dia[k], r = ref[k]; return <tr key={k}><td>{NUTRIENTES[k][0]}</td><td>{dia.itens === 0 || x.semDado === dia.itens ? "Sem dado" : `${num(x.valor, 1)} ${NUTRIENTES[k][1]}`}{x.semDado > 0 && x.semDado < dia.itens && <small>{x.semDado} de {dia.itens} itens sem dado</small>}</td><td>{r ? <>{num(r.valor, 1)}{x.semDado < dia.itens && <small>{num((x.valor / r.valor) * 100, 0)}%</small>}</> : "–"}</td></tr>; })}</tbody></table> : <p className="suave">Informe sexo e nascimento no cadastro para comparar com a referência.</p>}
            <p className="suave pequeno">{FONTE_REFERENCIA}. Item sem dado não conta como zero, então o total real pode ser maior. Vitamina D, E, B12 e folato não constam na TACO.</p></>}
            {aba === "ficha" && <>{alergias.length > 0 ? <p><TriangleAlert size={16} aria-hidden /> <b>Alergias:</b> {alergias.map((a) => a.nome).join(", ")}</p> : <p className="suave">Nenhuma alergia registrada.</p>}<h3>Última conduta</h3><p className={conduta ? "quebra" : "suave"}>{conduta ?? "Nenhuma conduta escrita no prontuário."}</p></>}
            {aba === "geral" && <fieldset className="limpo campos" disabled={!editavel}><Numero rotulo="Água por dia" unidade="ml" valor={c.agua} mudar={(x) => conteudo({ ...c, agua: x })} ajuda={peso ? `35 ml por kg daria ${num(peso * 35, 0)} ml` : undefined} /><Area rotulo="Observações gerais" max={6000} linhas={8} valor={c.observacoes} mudar={(x) => conteudo({ ...c, observacoes: x })} /></fieldset>}
          </div>}
        </aside>
      </div>
      {ditando && <PontoDeVolta chave="voz"><PlanoPorVoz plano={id} alergias={alergias} vagas={12 - c.refeicoes.length} vazio={c.refeicoes.every((r) => r.opcoes.every((o) => !o.itens.length && !o.texto))} fechar={() => setDitando(false)}
        usar={(x) => { guardar(...x.comidas); marca.current = 0; mudar({ ...v, com_ia: true, conteudo: { ...c, refeicoes: [...(x.trocar ? [] : c.refeicoes), ...x.refeicoes].slice(0, 12), agua: x.agua ?? c.agua, observacoes: [c.observacoes.trim(), x.observacoes].filter(Boolean).join("\n").slice(0, 6000) } }); }} /></PontoDeVolta>}
      <div className="totais" role="status" aria-label="Total do dia">{(["kcal", "ptn", "cho", "lip"] as const).map((k) => { const m = v.meta[k]; return <span key={k}><small>{{ kcal: "Energia", ptn: "Proteína", cho: "Carboidrato", lip: "Gordura" }[k]}</small><b>{num(dia[k].valor, 0)}{m ? <i> / {num(m, 0)}</i> : null} {NUTRIENTES[k][1]}</b><small>{peso ? `${num(dia[k].valor / peso, 1)} por kg` : k !== "kcal" && macrosKcal > 0 ? `${num((dia[k].valor * (k === "lip" ? 9 : 4) * 100) / macrosKcal, 0)}%` : ""}</small></span>; })}</div>
    </div>
  );
}

function CartaoRefeicao({ r, i, ultima, d, grupos, modelos, alergias, paciente, editavel, guardar, mudar, remover, duplicar, mover: mexer, pegar, soltar }: {
  r: Refeicao; i: number; ultima: boolean; d: Despensa; grupos: Grupo[]; modelos: { id: string; nome: string; refeicao: Refeicao }[]; alergias: Alergia[]; paciente: string; editavel: boolean; guardar: (...c: Comida[]) => void;
  mudar: (r: Refeicao) => void; remover: () => void; duplicar?: () => void; mover: (n: number) => void; pegar: () => void; soltar: () => void;
}) {
  const [aberta, setAberta] = useState(true), [vista, setVista] = useState(0), [adicionando, setAdicionando] = useState(false), [segura, setSegura] = useState(false), [apagando, setApagando] = useState(false);
  const k = Math.min(vista, r.opcoes.length - 1), o = r.opcoes[k]!, t = totalOpcao(o, d), gramas = o.itens.reduce((x, y) => x + y.gramas, 0), extras = !!(o.texto || o.observacao || o.foto), [mostraExtras, setExtras] = useState(extras);
  const opc = (x: Partial<Opcao>) => mudar({ ...r, opcoes: r.opcoes.map((y, j) => (j === k ? { ...y, ...x } : y)) });
  const novaOpcao = (x: Opcao) => { mudar({ ...r, opcoes: [...r.opcoes, x] }); setVista(r.opcoes.length); };
  return <section className="cartela refeicao" aria-label={r.nome} draggable={segura} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; pegar(); }} onDragEnd={() => setSegura(false)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); soltar(); }}>
    <div className="cabeca-refeicao">
      {editavel && <button type="button" className="icone pega" aria-label={`Mover ${r.nome}. Use as setas para cima e para baixo.`} title="Arraste para mover" onPointerDown={() => setSegura(true)} onPointerUp={() => setSegura(false)} onKeyDown={(e) => { if (e.key === "ArrowUp") { e.preventDefault(); mexer(-1); } if (e.key === "ArrowDown") { e.preventDefault(); mexer(1); } }}><GripVertical size={16} aria-hidden /></button>}
      <button type="button" className="icone" aria-expanded={aberta} aria-label={aberta ? `Recolher ${r.nome}` : `Abrir ${r.nome}`} onClick={() => setAberta(!aberta)}>{aberta ? <ChevronUp size={16} aria-hidden /> : <ChevronDown size={16} aria-hidden />}</button>
      <input className="nomeado" aria-label="Nome da refeição" value={r.nome} maxLength={80} onChange={(e) => mudar({ ...r, nome: e.target.value })} /><input type="time" aria-label={`Horário de ${r.nome}`} value={r.hora} onChange={(e) => mudar({ ...r, hora: e.target.value })} />
      <span className="suave pequeno">{r.opcoes.length} {r.opcoes.length === 1 ? "opção" : "opções"}</span>
      <dl className="soma"><div><dt>Peso</dt><dd>{num(gramas, 0)} g</dd></div>{(["ptn", "cho", "lip", "kcal"] as const).map((x) => <div key={x}><dt>{{ ptn: "P", cho: "C", lip: "L", kcal: "Kcal" }[x]}</dt><dd>{num(t[x].valor, 0)}</dd></div>)}</dl>
      {editavel && <Suspenso rotulo={`Opções de ${r.nome}`} botao={<Ellipsis size={16} aria-hidden />}><div className="menu">
        <button type="button" data-fecha disabled={i === 0} onClick={() => mexer(-1)}><ChevronUp size={16} aria-hidden />Subir</button><button type="button" data-fecha disabled={ultima} onClick={() => mexer(1)}><ChevronDown size={16} aria-hidden />Descer</button>
        {duplicar && <button type="button" data-fecha onClick={duplicar}><CopyPlus size={16} aria-hidden />Duplicar refeição</button>}
        {r.opcoes.length > 1 && <button type="button" data-fecha onClick={() => { mudar({ ...r, opcoes: r.opcoes.filter((_, j) => j !== k) }); setVista(0); }}><Trash2 size={16} aria-hidden />Remover esta opção</button>}
        {r.opcoes.length > 1 && k > 0 && <button type="button" data-fecha onClick={() => { mudar({ ...r, opcoes: mover(r.opcoes, k, -k) }); setVista(0); }}><ChevronUp size={16} aria-hidden />Usar como primeira opção</button>}
        <button type="button" data-fecha onClick={() => (o.itens.length || o.texto || r.opcoes.length > 1 ? setApagando(true) : remover())}><Trash2 size={16} aria-hidden />Remover refeição</button></div>
        {r.opcoes.some((x) => x.itens.length || x.texto) && <AcaoItem botao="Guardar na biblioteca" fazer={{ que: "criar", tabela: "modelo", paciente: null, ir: "/biblioteca/modelos", campos: { tipo: "refeicao", nome: r.nome.length > 1 ? r.nome : "Refeição", perfil: null, instrucoes: null, conteudo: { refeicao: { ...r, opcoes: r.opcoes.map((x) => ({ ...x, foto: null })) } } } }} />}</Suspenso>}
    </div>
    {aberta && <div className="corpo-refeicao">
      <div className="ferramentas">{r.opcoes.length > 1 && <span className="alternar" role="group" aria-label="Opções">{r.opcoes.map((x, j) => <button type="button" key={x.id} aria-pressed={j === k} onClick={() => setVista(j)}>{x.nome || `Opção ${j + 1}`}</button>)}</span>}
        {editavel && r.opcoes.length < 10 && <button type="button" className="botao discreto" onClick={() => novaOpcao({ ...structuredClone(o), id: novoId(), nome: "", foto: null })} title="Começa como cópia desta"><Plus size={16} aria-hidden />Opção</button>}
        {r.opcoes.length > 1 && <input className="curta" aria-label="Nome da opção" value={o.nome} placeholder={`Opção ${k + 1}`} maxLength={80} onChange={(e) => opc({ nome: e.target.value })} />}</div>
      {o.itens.map((it, n) => <LinhaItem key={it.chave} it={it} alergias={alergias} d={d} grupos={grupos} guardar={guardar} mudar={(x) => opc({ itens: x ? o.itens.map((y, j) => (j === n ? x : y)) : o.itens.filter((_, j) => j !== n) })} subir={n > 0 ? () => opc({ itens: mover(o.itens, n, -1) }) : undefined} />)}
      {!o.itens.length && !o.texto && <p className="vazio">Nada nesta refeição ainda.</p>}
      {(mostraExtras || extras) && <div className="campos largo"><Area rotulo="Prescrição em texto" linhas={2} max={4000} valor={o.texto} mudar={(x) => opc({ texto: x })} /><Area rotulo="Observação" linhas={2} max={2000} valor={o.observacao} mudar={(x) => opc({ observacao: x })} />
        {o.foto ? <div className="foto"><img src={`/api/arquivos/${o.foto}`} alt="Foto da refeição" /><button type="button" className="texto" onClick={() => opc({ foto: null })}>Tirar foto do plano</button></div> : editavel && <EnviarArquivo categoria="foto_refeicao" paciente={paciente} rotulo="Foto da refeição" aceita="image/jpeg,image/png" aoEnviar={(a) => opc({ foto: a.id })} />}</div>}
      {editavel && <span className="acoes"><button type="button" className="botao discreto" disabled={o.itens.length >= 40} onClick={() => setAdicionando(true)}><Plus size={16} aria-hidden />Adicionar item</button>{!mostraExtras && !extras && <button type="button" className="botao discreto" onClick={() => setExtras(true)}><Image size={16} aria-hidden />Texto e foto</button>}</span>}
    </div>}
    {adicionando && <AdicionarItem nome={r.nome} grupos={grupos} modelos={modelos} d={d} fechar={() => setAdicionando(false)} incluir={(it, ...x) => { guardar(...x); opc({ itens: [...o.itens, it] }); }}
      usarModelo={(m) => { const novas = structuredClone(m.opcoes).map((x) => ({ ...x, id: novoId() })); mudar({ ...r, opcoes: [...(o.itens.length || o.texto ? r.opcoes : r.opcoes.filter((_, j) => j !== k)), ...novas].slice(0, 10) }); }} />}
    {apagando && <Janela titulo={`Remover ${r.nome.toLowerCase() || "refeição"}?`} sobre="Plano" fechar={() => setApagando(false)}><p>Todas as opções dela saem do plano. Dá para voltar com Desfazer enquanto esta tela estiver aberta.</p><span className="acoes pe"><button type="button" className="botao discreto" onClick={() => setApagando(false)}>Voltar</button><button type="button" className="botao" onClick={() => { setApagando(false); remover(); }}>Remover</button></span></Janela>}
  </section>;
}

function AdicionarItem({ nome, grupos, modelos, d, incluir, usarModelo, fechar }: { nome: string; grupos: Grupo[]; modelos: { id: string; nome: string; refeicao: Refeicao }[]; d: Despensa; incluir: (it: Item, ...c: Comida[]) => void; usarModelo: (r: Refeicao) => void; fechar: () => void }) {
  const [aba, setAba] = useState<"alimento" | "receita" | "grupo" | "modelo">("alimento"), [x, setX] = useState<Comida | null>(null), [g, setG] = useState(100), [medida, setMedida] = useState(""), [feito, setFeito] = useState("");
  const escolher = (c: Comida) => { const m = c.medidas[0]; setX(c); setG(m?.gramas ?? c.porcao ?? 100); setMedida(m ? `1 ${m.nome}` : ""); setFeito(""); };
  const por = (sair: boolean) => { if (!x || !(g > 0)) return; incluir({ chave: novoId(), tipo: x.tipo, id: x.id, gramas: Math.min(5000, g), medida, subs: [] }, x); setFeito(`${x.nome} entrou em ${nome.toLowerCase()}.`); setX(null); if (sair) fechar(); };
  return <Janela titulo="Adicionar item" sobre={nome} icone={<Plus size={20} />} fechar={fechar} larga>
    <div className="alternar largo" role="group" aria-label="Tipo">{([["alimento", "Alimento"], ["receita", "Receita"], ["grupo", "Grupo"], ["modelo", "Refeição pronta"]] as const).map(([k, n]) => <button type="button" key={k} aria-pressed={aba === k} onClick={() => { setAba(k); setX(null); setFeito(""); }}>{n}</button>)}</div>
    {(aba === "alimento" || aba === "receita") && <div className="busca-item"><BuscaComida key={aba} so={aba} rotulo={aba === "alimento" ? "Buscar alimento" : "Buscar receita"} escolher={escolher} />
      {x ? <div className="cartela"><p className="sobre">{x.fonte}</p><h3>{x.nome}</h3><div className="par"><Numero rotulo="Quantidade" unidade="g" valor={g} mudar={(n) => setG(n ?? 0)} /><label className="campo">Medida caseira<input value={medida} maxLength={80} onChange={(e) => setMedida(e.target.value)} /></label></div>
        {x.medidas.length > 0 && <div className="dias">{x.medidas.map((m) => <button type="button" key={m.nome} aria-pressed={medida === `1 ${m.nome}`} onClick={() => { setG(m.gramas); setMedida(`1 ${m.nome}`); }}>1 {m.nome}, {num(m.gramas, 0)} g</button>)}</div>}
        <p className="numero">{(["kcal", "ptn", "cho", "lip"] as const).map((k) => `${NUTRIENTES[k][0]} ${x.n[k] === undefined ? "sem dado" : `${num((x.n[k] * g) / 100, 0)} ${NUTRIENTES[k][1]}`}`).join(", ")}</p></div>
        : <p className="suave">{feito || "Digite pelo menos duas letras. O que faltar você cadastra na biblioteca."}</p>}</div>}
    {aba === "grupo" && (grupos.length ? <ul className="escolhas">{grupos.map((y) => { const tem = y.itens.filter((z) => d[z.id]); return <li key={y.id}><button type="button" disabled={!tem.length} onClick={() => { const [um, ...resto] = tem; incluir({ ...um!, chave: novoId(), subs: resto.slice(0, 20).map((z) => ({ ...z, chave: novoId() })) }); fechar(); }}><span><b>{y.nome}</b><small>{tem.map((z) => d[z.id]!.nome).slice(0, 5).join(", ")}{tem.length > 5 && ` e mais ${tem.length - 5}`}</small></span></button></li>; })}</ul> : <p className="vazio">Nenhum grupo de equivalentes. Crie em Biblioteca.</p>)}
    {aba === "modelo" && (modelos.length ? <ul className="escolhas">{modelos.map((m) => <li key={m.id}><button type="button" onClick={() => { usarModelo(m.refeicao); fechar(); }}><span><b>{m.nome}</b><small>{m.refeicao.opcoes.length === 1 ? "Entra como uma opção" : `Entra com ${m.refeicao.opcoes.length} opções`}</small></span></button></li>)}</ul> : <p className="vazio">Nenhuma refeição guardada. No menu de uma refeição, use Guardar na biblioteca.</p>)}
    {x && <span className="acoes pe"><button type="button" className="botao discreto" disabled={!(g > 0)} onClick={() => por(false)}>Adicionar e buscar outro</button><button type="button" className="botao" disabled={!(g > 0)} onClick={() => por(true)}>Adicionar</button></span>}
  </Janela>;
}

function LinhaItem({ it, d, grupos, guardar, mudar, subir, alergias }: { alergias: Alergia[]; it: Item; d: Despensa; grupos: Grupo[]; guardar: (...c: Comida[]) => void; mudar: (i: Item | null) => void; subir?: () => void }) {
  const eu = d[it.id], [criterio, setCriterio] = useState<Criterio>("kcal"), [aviso, setAviso] = useState("");
  if (!eu) return <p className="aviso">Alimento indisponível. <button type="button" className="texto" onClick={() => mudar(null)}>Remover</button></p>;
  const alerta = [it, ...it.subs].flatMap((x) => (d[x.id] ? conflitosDaComida(alergias, d[x.id]!).map((c) => ({ ...c, sub: x !== it })) : []));
  const aplicar = (n: string) => { const m = eu.medidas.find((x) => x.nome === n); if (m) mudar({ ...it, gramas: m.gramas, medida: `1 ${m.nome}` }); };
  const trocar = (x: Comida) => { guardar(x); const g = gramasEquivalentes(eu, it.gramas, x, criterio); setAviso(g === null ? `Sem dado para igualar ${CRITERIOS[criterio].replace("mesm", "a mesm")}. Informe a quantidade.` : ""); mudar({ ...it, subs: [...it.subs, { chave: novoId(), tipo: x.tipo, id: x.id, gramas: g ?? 0, medida: "" }] }); };
  const meus = grupos.filter((g) => g.itens.some((x) => x.id === it.id));
  return (
    <div className="item">
      <div className="item-linha"><span className="nome">{eu.nome}</span><Numero rotulo="Gramas" valor={it.gramas} mudar={(x) => mudar({ ...it, gramas: Math.max(0, x ?? 0) })} />
        <label className="campo">Medida caseira<input list={`m-${it.chave}`} value={it.medida} maxLength={80} onChange={(e) => mudar({ ...it, medida: e.target.value })} /><datalist id={`m-${it.chave}`}>{eu.medidas.map((m) => <option key={m.nome} value={`1 ${m.nome}`} />)}</datalist></label>
        <span className="suave numero pequeno">{eu.n.kcal === undefined ? "Sem dado" : `${num((eu.n.kcal * it.gramas) / 100, 0)} kcal`}</span></div>
      {alerta.length > 0 && <p className="alergia">{alerta.map((c) => `${c.sub ? `${c.alimento}: ${frase(c).toLowerCase()}` : frase(c)}`).join(". ")}.</p>}
      <details><summary>{it.subs.length ? `${it.subs.length} ${it.subs.length === 1 ? "substituto" : "substitutos"}` : "Substitutos e opções"}</summary>
        {it.subs.map((x) => { const o = d[x.id]; return o && <div className="sub" key={x.chave}><span>{o.nome}</span><Numero rotulo="Gramas" valor={x.gramas} mudar={(g) => mudar({ ...it, subs: it.subs.map((y) => (y.chave === x.chave ? { ...y, gramas: Math.max(0, g ?? 0) } : y)) })} />
          <small>{diferenca(eu, it.gramas, o, x.gramas).map(({ k, v }) => `${NUTRIENTES[k][0]} ${v === null ? "sem dado" : `${v > 0 ? "+" : ""}${num(v, 0)} ${NUTRIENTES[k][1]}`}`).join(", ")}</small><button type="button" className="texto" onClick={() => mudar({ ...it, subs: it.subs.filter((y) => y.chave !== x.chave) })}>Remover</button></div>; })}
        <div className="par"><label className="campo">Igualar por<select value={criterio} onChange={(e) => setCriterio(e.target.value as Criterio)}>{Object.entries(CRITERIOS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label><BuscaComida rotulo="Adicionar substituto" escolher={trocar} /></div>
        {aviso && <p className="aviso">{aviso}</p>}
        <p className="miudos">{subir && <button type="button" onClick={subir}>Subir item</button>}
          {eu.medidas.map((m) => <button type="button" key={m.nome} onClick={() => aplicar(m.nome)}>Usar 1 {m.nome}, {num(m.gramas, 0)} g</button>)}
          {eu.tipo === "alimento" && it.medida.trim() && it.gramas > 0 && !eu.medidas.some((m) => `1 ${m.nome}` === it.medida) && /^1 /.test(it.medida) && <button type="button" onClick={async () => { const nome = it.medida.replace(/^1 /, ""); const r = await guardarMedida(eu.id, nome, it.gramas); setAviso(r.erro ?? ""); if (!r.erro) guardar({ ...eu, medidas: [...eu.medidas, { nome, gramas: it.gramas }] }); }}>Guardar esta medida</button>}
          {meus.map((g) => <button type="button" key={g.id} onClick={() => mudar({ ...it, subs: [...it.subs, ...g.itens.filter((x) => x.id !== it.id && !it.subs.some((y) => y.id === x.id) && d[x.id]).map((x) => ({ ...x, chave: novoId() }))].slice(0, 20) })}>Trazer o grupo {g.nome}</button>)}
          <button type="button" onClick={() => mudar(null)}>Remover do plano</button></p>
      </details>
    </div>
  );
}
