"use client";
import { MARCADORES, posicao, type Resultado } from "@/nucleo/exames";
import { AcaoItem } from "./AcaoItem";
import { Numero, novoId } from "./Campos";
import { Salvamento, useSalvar } from "./useSalvar";
type V = { data: string; laboratorio: string | null; resultados: Resultado[] };
export function EditorColeta({ id, inicial, versao, estado, nutri, edita }: { id: string; inicial: V; versao: string; estado: string; nutri: boolean; edita: boolean }) {
  const pode = edita && estado === "rascunho";
  const s = useSalvar("coleta", id, inicial, versao, pode), v = s.valor;
  const m = (i: number, x: Partial<Resultado>) => s.mudar((a) => ({ ...a, resultados: a.resultados.map((r, j) => (j === i ? { ...r, ...x } : r)) }));
  const nome = (i: number, n: string) => { const c = MARCADORES.find(([x]) => x === n), r = v.resultados[i]!; m(i, { nome: n, ...(c && !r.unidade && { unidade: c[1] }), ...(c && { grupo: c[2] }) }); };
  return (
    <div className="editor">
      {pode && <Salvamento s={s} />}
      <fieldset className="campos limpo largo" disabled={!pode}>
        <div className="par"><label className="campo">Data da coleta<input type="date" value={v.data} onChange={(e) => e.target.value && s.mudar({ ...v, data: e.target.value })} /></label>
          <label className="campo">Laboratório<input value={v.laboratorio ?? ""} maxLength={120} onChange={(e) => s.mudar({ ...v, laboratorio: e.target.value || null })} /></label></div>
        <datalist id="marcadores">{MARCADORES.map(([n]) => <option key={n} value={n} />)}</datalist>
        {v.resultados.map((r, i) => (
          <div className="exame" key={r.id}>
            <label className="campo">Exame<input list="marcadores" value={r.nome} maxLength={120} onChange={(e) => nome(i, e.target.value)} /></label>
            <Numero rotulo="Valor" valor={r.valor} mudar={(x) => m(i, { valor: x })} />
            <label className="campo">Unidade<input value={r.unidade} maxLength={30} onChange={(e) => m(i, { unidade: e.target.value })} /></label>
            <Numero rotulo="Mínimo" valor={r.minimo} mudar={(x) => m(i, { minimo: x })} /><Numero rotulo="Máximo" valor={r.maximo} mudar={(x) => m(i, { maximo: x })} />
            <p className={posicao(r) && posicao(r) !== "Dentro da faixa" ? "posicao forte" : "posicao"}>{posicao(r) ?? "Sem faixa"}{r.origem && <small>No laudo: “{r.origem}”</small>}</p>
            {pode && <button type="button" className="texto" onClick={() => s.mudar((a) => ({ ...a, resultados: a.resultados.filter((_, j) => j !== i) }))}>Remover</button>}
          </div>
        ))}
        {pode && <p><button type="button" className="botao discreto" onClick={() => s.mudar((a) => ({ ...a, resultados: [...a.resultados, { id: novoId(), nome: "", grupo: "", valor: null, texto: "", unidade: "", minimo: null, maximo: null, origem: null }] }))}>Adicionar resultado</button></p>}
        <p className="suave">A faixa é a do laudo. Ela muda entre laboratórios.</p>
      </fieldset>
      {nutri && <p className="acoes">{pode ? <AcaoItem fazer={{ que: "estado", tabela: "coleta", id, estado: "revisado" }} antes={s.enviar} botao="Marcar como revisada" tipo="principal" /> : <AcaoItem fazer={{ que: "estado", tabela: "coleta", id, estado: "rascunho" }} botao="Corrigir resultados" />}</p>}
    </div>
  );
}
