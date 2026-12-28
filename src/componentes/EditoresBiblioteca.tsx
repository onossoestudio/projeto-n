"use client";
import { useState } from "react";
import { num } from "@/comum";
import { TIPOS_PERGUNTA, type Pergunta } from "@/nucleo/formulario";
import { CHAVES, NUTRIENTES, type Valores } from "@/nucleo/nutrientes";
import { nutrientesDaReceita, type Comida, type Despensa } from "@/nucleo/plano";
import { VAZIA, type Prescricao, type TipoConduta } from "@/nucleo/conduta";
import { BuscaComida } from "./BuscaComida";
import { Area, Numero, novoId } from "./Campos";
import { CamposPrescricao } from "./CamposPrescricao";
import { Salvamento, useSalvar } from "./useSalvar";

type M = { tipo: string; nome: string; perfil: string | null; instrucoes: string | null; conteudo: Record<string, unknown> };
export function EditorModelo({ id, inicial, versao, editavel }: { id: string; inicial: M; versao: string; editavel: boolean }) {
  const s = useSalvar("modelo", id, inicial, versao, editavel), v = s.valor, ps = (v.conteudo.perguntas ?? null) as Pergunta[] | null;
  const c = (x: Record<string, unknown>) => s.mudar((a) => ({ ...a, conteudo: { ...a.conteudo, ...x } }));
  const muda = (i: number, x: Partial<Pergunta>) => c({ perguntas: ps!.map((p, j) => (j === i ? { ...p, ...x } : p)) });
  const troca = (i: number, d: number) => { const n = [...ps!], [x] = n.splice(i, 1); n.splice(i + d, 0, x!); c({ perguntas: n }); };
  const prescreve = ["suplemento", "manipulado", "fitoterapico"].includes(v.tipo);
  return (
    <div className="editor">{editavel && <Salvamento s={s} />}
      <fieldset className="limpo campos largo" disabled={!editavel}>
        <div className="par"><label className="campo">Nome<input value={v.nome} maxLength={120} onChange={(e) => s.mudar({ ...v, nome: e.target.value })} /></label><label className="campo">Perfil de paciente<input value={v.perfil ?? ""} maxLength={80} onChange={(e) => s.mudar({ ...v, perfil: e.target.value || null })} /></label></div>
        <Area rotulo="Instruções para a estagiária" ajuda="Quando usar, o que ajustar e o que nunca mudar." linhas={2} max={4000} valor={v.instrucoes ?? ""} mudar={(x) => s.mudar((a) => ({ ...a, instrucoes: x || null }))} />
        {ps && <><h3 className="secao">Perguntas</h3>
          {ps.map((p, i) => <div className="pergunta" key={p.id}><div className="par"><label className="campo">Pergunta {i + 1}<input value={p.texto} maxLength={600} onChange={(e) => muda(i, { texto: e.target.value })} /></label>
            <label className="campo">Resposta<select value={p.tipo} onChange={(e) => muda(i, { tipo: e.target.value as Pergunta["tipo"], ...(["unica", "multipla"].includes(e.target.value) && !p.opcoes && { opcoes: ["Opção 1", "Opção 2"] }) })}>{Object.entries(TIPOS_PERGUNTA).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label></div>
            {(p.tipo === "unica" || p.tipo === "multipla") && <Area rotulo="Opções, uma por linha" ajuda="Para somar pontos, termine cada opção com o valor entre parênteses. Exemplo: Às vezes (1)" linhas={3} valor={(p.opcoes ?? []).join("\n")} mudar={(x) => muda(i, { opcoes: x.split("\n").slice(0, 30).map((o) => o.slice(0, 160)) })} />}
            <p className="miudos"><button type="button" disabled={i === 0} onClick={() => troca(i, -1)}>Subir</button><button type="button" disabled={i === ps.length - 1} onClick={() => troca(i, 1)}>Descer</button><button type="button" onClick={() => c({ perguntas: [...ps.slice(0, i + 1), { ...p, id: novoId() }, ...ps.slice(i + 1)] })}>Duplicar</button><button type="button" onClick={() => c({ perguntas: ps.filter((_, j) => j !== i) })}>Remover</button></p></div>)}
          <p><button type="button" className="botao discreto" onClick={() => c({ perguntas: [...ps, { id: novoId(), tipo: "longo", texto: "" }] })}>Adicionar pergunta</button></p></>}
        {["orientacao", "mensagem", "documento", "pedido_exames"].includes(v.tipo) && <Area rotulo={v.tipo === "pedido_exames" ? "Exames, um por linha" : "Texto"} linhas={12} max={20000} valor={String(v.conteudo.texto ?? "")} mudar={(x) => c({ texto: x })}
          ajuda={v.tipo === "mensagem" ? "Use {nome} para o nome do paciente. Mensagem não leva dado de saúde." : v.tipo === "documento" ? "Use [colchetes] onde falta preencher. {paciente}, {data} e {profissional} são trocados sozinhos." : "Linha começando com hífen vira lista."} />}
        {prescreve && <CamposPrescricao tipo={v.tipo as TipoConduta} valor={{ ...VAZIA, ...(v.conteudo.prescricao as Prescricao) }} mudar={(x) => c({ prescricao: x })} />}
        {(v.tipo === "plano" || v.tipo === "refeicao") && <p className="suave">O conteúdo é editado dentro de um plano. Abra um, mude e guarde de novo na biblioteca.</p>}
      </fieldset></div>
  );
}
type A = { nome: string; grupo: string | null; fonte: string; nutrientes: Valores; medidas: { nome: string; gramas: number }[] };
export function EditorAlimento({ id, inicial, versao }: { id: string; inicial: A; versao: string }) {
  const s = useSalvar("alimento", id, inicial, versao), v = s.valor;
  const conta = (v.nutrientes.ptn ?? 0) * 4 + (v.nutrientes.cho ?? 0) * 4 + (v.nutrientes.lip ?? 0) * 9, kcal = v.nutrientes.kcal ?? 0;
  return (
    <div className="editor"><Salvamento s={s} /><div className="campos largo">
      <div className="par"><label className="campo">Nome<input value={v.nome} maxLength={120} onChange={(e) => s.mudar({ ...v, nome: e.target.value })} /></label><label className="campo">Grupo<input value={v.grupo ?? ""} maxLength={80} onChange={(e) => s.mudar({ ...v, grupo: e.target.value || null })} /></label><label className="campo">De onde vieram os valores<input value={v.fonte} maxLength={80} onChange={(e) => s.mudar({ ...v, fonte: e.target.value })} /></label></div>
      <h3 className="secao">Valores em 100 g</h3><p className="suave">Deixe em branco o que o rótulo não informa. Em branco aparece como sem dado, e não como zero.</p>
      <div className="medidas">{CHAVES.map((k) => <Numero key={k} rotulo={NUTRIENTES[k][0]} unidade={NUTRIENTES[k][1]} valor={v.nutrientes[k] ?? null} mudar={(x) => s.mudar((a) => { const n = { ...a.nutrientes }; if (x === null) delete n[k]; else n[k] = x; return { ...a, nutrientes: n }; })} />)}</div>
      {kcal > 0 && conta > 0 && Math.abs(conta - kcal) / kcal > 0.2 && <p className="aviso">Pelos macros a energia seria {num(conta, 0)} kcal. Confira os números.</p>}
      <h3 className="secao">Medidas caseiras</h3>
      {v.medidas.map((m, i) => <div className="par" key={i}><label className="campo">Medida<input value={m.nome} maxLength={80} onChange={(e) => s.mudar({ ...v, medidas: v.medidas.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)) })} /></label><Numero rotulo="Gramas" valor={m.gramas} mudar={(g) => s.mudar((a) => ({ ...a, medidas: a.medidas.map((x, j) => (j === i ? { ...x, gramas: g ?? 1 } : x)) }))} /><button type="button" className="texto" onClick={() => s.mudar({ ...v, medidas: v.medidas.filter((_, j) => j !== i) })}>Remover</button></div>)}
      <p><button type="button" className="botao discreto" onClick={() => s.mudar({ ...v, medidas: [...v.medidas, { nome: "unidade", gramas: 100 }] })}>Adicionar medida</button></p></div></div>
  );
}
type R = { nome: string; rendimento: number; porcao: string | null; preparo: string; tags: string[]; ingredientes: { id: string; gramas: number; medida: string }[] };
export function EditorReceita({ id, inicial, versao, despensa }: { id: string; inicial: R; versao: string; despensa: Despensa }) {
  const s = useSalvar("receita", id, inicial, versao), v = s.valor, [d, setD] = useState(despensa), { n, peso } = nutrientesDaReceita(v.ingredientes, d), porcao = peso / (v.rendimento || 1);
  const m = (i: number, x: Partial<R["ingredientes"][number]>) => s.mudar((a) => ({ ...a, ingredientes: a.ingredientes.map((y, j) => (j === i ? { ...y, ...x } : y)) }));
  return (
    <div className="editor"><Salvamento s={s} /><div className="dois"><div className="campos">
      <label className="campo">Nome<input value={v.nome} maxLength={120} onChange={(e) => s.mudar({ ...v, nome: e.target.value })} /></label>
      <div className="par"><Numero rotulo="Rende" valor={v.rendimento} mudar={(x) => s.mudar((a) => ({ ...a, rendimento: x || 1 }))} /><label className="campo">Porção<input value={v.porcao ?? ""} placeholder="fatia, xícara, unidade" maxLength={80} onChange={(e) => s.mudar({ ...v, porcao: e.target.value || null })} /></label><label className="campo">Etiquetas, separadas por vírgula<input defaultValue={v.tags.join(", ")} onBlur={(e) => s.mudar((a) => ({ ...a, tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 20) }))} /></label></div>
      <h3 className="secao">Ingredientes</h3>
      {v.ingredientes.map((x, i) => <div className="item-linha" key={i}><span className="nome">{d[x.id]?.nome ?? "Indisponível"}</span><Numero rotulo="Gramas" valor={x.gramas} mudar={(g) => m(i, { gramas: Math.max(0, g ?? 0) })} /><label className="campo">Medida<input value={x.medida} maxLength={80} onChange={(e) => m(i, { medida: e.target.value })} /></label><button type="button" className="texto" onClick={() => s.mudar((a) => ({ ...a, ingredientes: a.ingredientes.filter((_, j) => j !== i) }))}>Remover</button></div>)}
      <BuscaComida so="alimento" rotulo="Adicionar ingrediente" escolher={(c) => { setD((a) => ({ ...a, [c.id]: c })); s.mudar((a) => ({ ...a, ingredientes: [...a.ingredientes, { id: c.id, gramas: c.medidas[0]?.gramas ?? 100, medida: c.medidas[0] ? `1 ${c.medidas[0].nome}` : "" }] })); }} />
      <Area rotulo="Modo de preparo" linhas={8} max={8000} valor={v.preparo} mudar={(x) => s.mudar((a) => ({ ...a, preparo: x }))} /></div>
      <aside className="painel"><h2>Por porção</h2><p className="suave">{num(porcao, 0)} g</p><dl>{(["kcal", "ptn", "cho", "lip", "fib", "na"] as const).map((k) => <div key={k}><dt>{NUTRIENTES[k][0]}</dt><dd>{n[k] === undefined ? "Sem dado" : `${num((n[k]! * porcao) / 100, 0)} ${NUTRIENTES[k][1]}`}</dd></div>)}</dl><p className="suave pequeno">Soma dos ingredientes, sem perda de água no preparo.</p><p><a className="botao discreto" href={`/api/folha/receita/${id}`} target="_blank" rel="noreferrer">PDF</a></p></aside></div></div>
  );
}
type G = { nome: string; itens: { id: string; tipo: "alimento" | "receita"; gramas: number; medida: string }[] };
export function EditorGrupo({ id, inicial, versao, despensa }: { id: string; inicial: G; versao: string; despensa: Despensa }) {
  const s = useSalvar("grupo_equivalente", id, inicial, versao), v = s.valor, [d, setD] = useState(despensa);
  const kc = v.itens.map((i) => { const k = d[i.id]?.n.kcal; return k === undefined ? null : (k * i.gramas) / 100; }).filter((x) => x !== null), media = kc.length ? kc.reduce((a, b) => a + b, 0) / kc.length : 0;
  const por = (c: Comida) => { setD((a) => ({ ...a, [c.id]: c })); s.mudar((a) => ({ ...a, itens: [...a.itens, { id: c.id, tipo: c.tipo, gramas: media && c.n.kcal ? Math.round((media / c.n.kcal) * 100) : (c.medidas[0]?.gramas ?? 100), medida: "" }] })); };
  return (
    <div className="editor"><Salvamento s={s} /><div className="campos largo"><label className="campo">Nome do grupo<input value={v.nome} maxLength={120} onChange={(e) => s.mudar({ ...v, nome: e.target.value })} /></label>
      <p className="suave">{kc.length ? `Média de ${num(media, 0)} kcal por porção.` : "Escolha o primeiro alimento e a porção dele. Os próximos já entram com a quantidade que iguala a energia."}</p>
      {v.itens.map((x, i) => { const k = d[x.id]?.n.kcal, e = k === undefined ? null : (k * x.gramas) / 100; return <div className="item-linha" key={x.id + i}><span className="nome">{d[x.id]?.nome ?? "Indisponível"}<small>{e === null ? "Energia sem dado" : `${num(e, 0)} kcal${media && Math.abs(e - media) / media > 0.2 ? ", longe da média do grupo" : ""}`}</small></span><Numero rotulo="Gramas" valor={x.gramas} mudar={(g) => s.mudar((a) => ({ ...a, itens: a.itens.map((y, j) => (j === i ? { ...y, gramas: Math.max(0, g ?? 0) } : y)) }))} /><label className="campo">Medida<input value={x.medida} maxLength={80} onChange={(ev) => s.mudar({ ...v, itens: v.itens.map((y, j) => (j === i ? { ...y, medida: ev.target.value } : y)) })} /></label><button type="button" className="texto" onClick={() => s.mudar({ ...v, itens: v.itens.filter((_, j) => j !== i) })}>Remover</button></div>; })}
      <BuscaComida rotulo="Adicionar ao grupo" escolher={por} /></div></div>
  );
}
