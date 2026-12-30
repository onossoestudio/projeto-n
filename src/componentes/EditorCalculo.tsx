"use client";
import { num } from "@/comum";
import { ATIVIDADES, FORMULAS, NIVEIS, calcular, type Entradas, type Nivel } from "@/nucleo/energia";
import { AcaoItem } from "./AcaoItem";
import { Numero, novoId } from "./Campos";
import { Etapas, type Etapa } from "./Etapas";
import { Salvamento, useSalvar } from "./useSalvar";
type V = { nome: string; data: string; entradas: Entradas };
export function EditorCalculo({ id, inicial, versao, estado, nutri, edita, paciente }: { id: string; inicial: V; versao: string; estado: string; nutri: boolean; edita: boolean; paciente: string }) {
  const pode = edita && estado === "rascunho";
  const s = useSalvar("calculo_energetico", id, inicial, versao, pode), v = s.valor, e = v.entradas, r = calcular(e), f = FORMULAS[e.formula];
  const por = (x: Partial<Entradas>) => s.mudar((a) => ({ ...a, entradas: { ...a.entradas, ...x } }));
  const eer = f?.tipo === "total" && e.basal === "formula";
  const etapas: Etapa[] = ([
    { id: "formula", nome: "Fórmula", conteudo: <><div className="par"><label className="campo">Nome<input value={v.nome} maxLength={120} onChange={(x) => s.mudar({ ...v, nome: x.target.value })} /></label>
            <label className="campo">Data<input type="date" value={v.data} onChange={(x) => x.target.value && s.mudar({ ...v, data: x.target.value })} /></label></div>
          <div className="par"><label className="campo">Equação<select value={e.formula} onChange={(x) => por({ formula: x.target.value })}>{Object.entries(FORMULAS).map(([k, x]) => <option key={k} value={k}>{x.nome}</option>)}</select><small>{f?.referencia}</small></label>
            <Numero rotulo="Peso" unidade="kg" valor={e.peso} mudar={(x) => por({ peso: x })} /><Numero rotulo="Altura" unidade="cm" valor={e.altura} mudar={(x) => por({ altura: x })} />
            {f?.pedeMassaMagra && <Numero rotulo="Massa livre de gordura" unidade="kg" valor={e.massaMagra} mudar={(x) => por({ massaMagra: x })} />}
            {f?.pedeGestacao && <><Numero rotulo="Semanas de gestação" valor={e.semanas} mudar={(x) => por({ semanas: x })} /><Numero rotulo="IMC antes da gestação" valor={e.imcAnterior} mudar={(x) => por({ imcAnterior: x })} /></>}</div></> },
    { id: "atividade", nome: "Atividade física", nota: e.atividades.length ? String(e.atividades.length) : undefined, conteudo: eer ? <label className="campo">Nível de atividade<select value={e.nivel} onChange={(x) => por({ nivel: x.target.value as Nivel })}>{Object.entries(NIVEIS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><small>Esta equação já inclui a atividade física.</small></label> : (
            <><div className="par"><Numero rotulo="Fator de atividade" valor={e.fator} mudar={(x) => por({ fator: x ?? 1 })} ajuda="1,2 repouso, 1,4 leve, 1,6 moderada, 1,8 intensa" /><Numero rotulo="Gasto extra por dia" unidade="kcal" valor={e.gastoManual} mudar={(x) => por({ gastoManual: x ?? 0 })} /></div>
              {e.atividades.map((a, i) => { const m = (x: Partial<typeof a>) => por({ atividades: e.atividades.map((y, j) => (j === i ? { ...y, ...x } : y)) }); return (
                <div className="par atividade" key={a.id}><label className="campo">Exercício<select value={a.tipo} onChange={(x) => m({ tipo: x.target.value, met: ATIVIDADES[x.target.value]![1] })}>{Object.entries(ATIVIDADES).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></label>
                  <Numero rotulo="MET" valor={a.met} mudar={(x) => m({ met: x ?? 1 })} /><Numero rotulo="Minutos" valor={a.minutos} mudar={(x) => m({ minutos: x ?? 0 })} /><Numero rotulo="Vezes por semana" valor={a.vezes} mudar={(x) => m({ vezes: x ?? 0 })} />
                  <button type="button" className="texto" onClick={() => por({ atividades: e.atividades.filter((_, j) => j !== i) })}>Remover</button></div>); })}
              <p><button type="button" className="botao discreto" onClick={() => por({ atividades: [...e.atividades, { id: novoId(), tipo: "caminhada", met: 3.5, minutos: 30, vezes: 3 }] })}>Somar exercício</button></p></>
          ) },
    { id: "calorimetria", nome: "Calorimetria", conteudo: <div className="par"><label className="campo">Gasto basal<select value={e.basal} onChange={(x) => por({ basal: x.target.value as "formula" })}><option value="formula">Pela fórmula</option><option value="medido">Medido</option></select></label>
            {e.basal === "medido" && <Numero rotulo="Basal medido" unidade="kcal" valor={e.basalMedido} mudar={(x) => por({ basalMedido: x })} />}
            <label className="campo">Gasto total<select value={e.total} onChange={(x) => por({ total: x.target.value as "formula" })}><option value="formula">Pela conta</option><option value="medido">Medido</option></select></label>
            {e.total === "medido" && <Numero rotulo="Total medido" unidade="kcal" valor={e.totalMedido} mudar={(x) => por({ totalMedido: x })} />}</div> },
    !eer && { id: "injuria", nome: "Condição clínica", conteudo: <div className="par"><Numero rotulo="Fator de condição clínica" valor={e.injuria} mudar={(x) => por({ injuria: x ?? 1 })} ajuda="1 quando não se aplica" /></div> },
    e.sexo !== "masculino" && { id: "adicional", nome: "Gestação e lactação", conteudo: <div className="par"><label className="campo">Adicional<select value={e.adicional.tipo} onChange={(x) => por({ adicional: { ...e.adicional, tipo: x.target.value as "nenhum", kcal: x.target.value === "lactacao" ? 400 : 0 } })}><option value="nenhum">Não se aplica</option><option value="gestacao">Gestação</option><option value="lactacao">Lactação</option></select><small>Os dois não se somam. Na lactação, o NASEM 2023 usa + 400 kcal até 6 meses e + 380 kcal de 7 a 12 meses.</small></label>
            {e.adicional.tipo !== "nenhum" && <Numero rotulo="Energia adicional por dia" unidade="kcal" valor={e.adicional.kcal} mudar={(x) => por({ adicional: { ...e.adicional, kcal: x ?? 0 } })} />}</div> },
    { id: "estrategia", nome: "Estratégia", conteudo: <div className="par"><Numero rotulo="Ajuste diário" unidade="kcal" valor={e.ajuste} mudar={(x) => por({ ajuste: x ?? 0 })} ajuda="Negativo para déficit, positivo para superávit" /></div> },
  ] as (Etapa | false)[]).filter((x): x is Etapa => !!x).map((x) => ({ ...x, conteudo: <fieldset key={x.id} className="campos limpo" disabled={!pode}>{x.conteudo}</fieldset> }));
  return (
    <div className="editor">
      {pode && <Salvamento s={s} />}
      <Etapas etapas={etapas} rotulo="Etapas" lado={
        <aside className="painel" aria-label="Resultados"><h2>Resultados</h2>
          {r.falta.length > 0 && <p className="aviso">Falta informar: {r.falta.join(", ")}.</p>}
          <dl><dt>Meta</dt><dd>{r.meta !== null ? <><b>{num(r.meta, 0)}</b> kcal por dia{r.porPeso !== null && <small>{num(r.porPeso, 1)} kcal por kg</small>}</> : "Sem dado"}</dd>
            <dt>Gasto total</dt><dd>{r.total !== null ? `${num(r.total, 0)} kcal` : "Sem dado"}</dd><dt>Gasto basal</dt><dd>{r.basal !== null ? `${num(r.basal, 0)} kcal` : eer ? "Não calculado por esta equação" : "Sem dado"}</dd></dl>
          {r.passos.length > 0 && <><h3>Como a conta foi feita</h3><ol className="passos">{r.passos.map((p) => <li key={p}>{p}</li>)}</ol></>}
          {r.avisos.map((a) => <p key={a} className="aviso">{a}</p>)}
          <p className="suave pequeno">{r.referencia}</p>
        </aside>} />
      {edita && <p className="acoes">{nutri && (pode ? <AcaoItem fazer={{ que: "estado", tabela: "calculo_energetico", id, estado: "aprovado" }} antes={s.enviar} botao="Aprovar cálculo" tipo="principal" /> : <AcaoItem fazer={{ que: "estado", tabela: "calculo_energetico", id, estado: "rascunho" }} botao="Voltar a rascunho" />)}
        <AcaoItem fazer={{ que: "criar", tabela: "calculo_energetico", paciente, campos: { ...v, nome: `${v.nome} (cópia)`.slice(0, 120) }, ir: `/pacientes/${paciente}/calculo` }} botao="Duplicar" /></p>}
    </div>
  );
}
