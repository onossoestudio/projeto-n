"use client";
import { marcaUnica, type Prescricao, type TipoConduta } from "@/nucleo/conduta";
import { Area } from "./Campos";
export function CamposPrescricao({ tipo, valor: v, mudar }: { tipo: TipoConduta; valor: Prescricao; mudar: (p: Prescricao) => void }) {
  const c = (rotulo: string, k: keyof Prescricao, dica = "", max = 200) => <label className="campo" key={k}>{rotulo}<input value={String(v[k])} maxLength={max} placeholder={dica} onChange={(e) => mudar({ ...v, [k]: e.target.value })} /></label>;
  if (tipo === "orientacao") return <Area rotulo="Orientação" linhas={10} max={12000} valor={v.texto} mudar={(x) => mudar({ ...v, texto: x })} ajuda="Linha começando com hífen vira lista." />;
  if (tipo === "meta") return <><div className="par">{c("Com que frequência", "frequencia", "Todos os dias, 3 vezes por semana", 120)}<label className="campo">Até quando<input type="date" value={v.prazo} onChange={(e) => mudar({ ...v, prazo: e.target.value })} /></label></div><Area rotulo="Detalhes" linhas={3} max={12000} valor={v.texto} mudar={(x) => mudar({ ...v, texto: x })} /></>;
  const comp = tipo !== "suplemento" || v.componentes.length > 0;
  return (
    <>
      {tipo === "fitoterapico" && <div className="par">{c("Nome botânico", "nome_botanico", "", 160)}{c("Parte usada", "parte", "Folha, raiz, flor", 80)}</div>}
      <div className="par">{c("Forma", "forma", "Cápsula, pó, chá", 80)}{c("Via", "via", "Oral", 60)}{c("Dose", "dose", "1 cápsula")}{c("Quando usar", "horario", "Após o almoço")}{c("Por quanto tempo", "duracao", "60 dias", 120)}</div>
      {comp && <><h3 className="secao">Composição</h3>{v.componentes.map((x, i) => <div className="par" key={i}>{(["nome", "quantidade"] as const).map((k) => <label className="campo" key={k}>{k === "nome" ? "Componente" : "Quantidade por dose"}<input value={x[k]} maxLength={k === "nome" ? 160 : 80} onChange={(e) => mudar({ ...v, componentes: v.componentes.map((y, j) => (j === i ? { ...y, [k]: e.target.value } : y)) })} /></label>)}<button type="button" className="texto" onClick={() => mudar({ ...v, componentes: v.componentes.filter((_, j) => j !== i) })}>Remover</button></div>)}</>}
      <p><button type="button" className="botao discreto" onClick={() => mudar({ ...v, componentes: [...v.componentes, { nome: "", quantidade: "" }] })}>Adicionar componente</button></p>
      {tipo === "suplemento" && c("Opções de marca", "marcas", "Separe por vírgula", 300)}
      {marcaUnica(v) && <p className="aviso">Há só uma marca. Quando houver mais de uma no mercado, o novo código de ética pede que você apresente outras opções.</p>}
      <Area rotulo="Objetivo, visível só para a equipe" linhas={2} max={400} valor={v.objetivo} mudar={(x) => mudar({ ...v, objetivo: x })} />
      <Area rotulo="Outras instruções" linhas={3} max={12000} valor={v.texto} mudar={(x) => mudar({ ...v, texto: x })} />
    </>
  );
}
