"use client";
import { GRUPOS, METODOS, PROTOCOLOS, gordura, resumo, type Medidas, type Metodo, type Pessoa } from "@/nucleo/medidas";
import { num } from "@/comum";
import { Area, Numero } from "./Campos";
import { Etapas, type Etapa } from "./Etapas";
import { Salvamento, useSalvar } from "./useSalvar";
type V = { data: string; medidas: Medidas; metodo: Metodo; protocolo: string | null; observacao: string | null };
export function EditorAvaliacao({ id, inicial, versao, pessoa, editavel, gorduraFoto }: { id: string; inicial: V; versao: string; pessoa: Pessoa; editavel: boolean; gorduraFoto: number | null }) {
  const s = useSalvar("avaliacao", id, inicial, versao, editavel), v = s.valor;
  const g = gordura(v.metodo, v.protocolo, v.medidas, pessoa);
  const pct = "valor" in g ? g.valor : v.metodo === "foto" ? gorduraFoto : null, r = resumo(v.medidas, pct, pessoa);
  const medidas = (k: keyof typeof GRUPOS) => <div className="medidas">{Object.entries(GRUPOS[k].campos).map(([c, [nome, un]]) => <Numero key={c} rotulo={nome} unidade={un} valor={v.medidas[c] ?? null} travado={!editavel}
    mudar={(x) => s.mudar((a) => { const m = { ...a.medidas }; if (x === null) delete m[c]; else m[c] = x; return { ...a, medidas: m }; })} />)}</div>;
  const feitas = (k: keyof typeof GRUPOS) => { const n = Object.keys(GRUPOS[k].campos).filter((c) => v.medidas[c] !== undefined).length; return n ? String(n) : undefined; };
  const etapas: Etapa[] = [
    { id: "basico", nome: GRUPOS.basico.nome, nota: feitas("basico"), conteudo: <><div className="par"><label className="campo">Data<input type="date" value={v.data} readOnly={!editavel} onChange={(e) => e.target.value && s.mudar({ ...v, data: e.target.value })} /></label>
            <label className="campo">Composição corporal por<select value={v.metodo} disabled={!editavel || v.metodo === "foto"} onChange={(e) => s.mudar({ ...v, metodo: e.target.value as Metodo, protocolo: e.target.value === "dobras" ? "durnin" : null })}>
              {Object.entries(METODOS).filter(([k]) => k !== "foto" || v.metodo === "foto").map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            {v.metodo === "dobras" && <label className="campo">Protocolo<select value={v.protocolo ?? ""} disabled={!editavel} onChange={(e) => s.mudar({ ...v, protocolo: e.target.value })}>{Object.entries(PROTOCOLOS).map(([k, p]) => <option key={k} value={k}>{p.nome}</option>)}</select></label>}</div>{medidas("basico")}</> },
    ...(["bioimpedancia", "outros", "dobras", "circunferencias", "diametros", "forca"] as const).map((k): Etapa => ({ id: k, nome: GRUPOS[k].nome, nota: feitas(k), conteudo: medidas(k) })),
    { id: "observacoes", nome: "Observações", conteudo: <Area rotulo="Observações" valor={v.observacao ?? ""} max={4000} travado={!editavel} mudar={(x) => s.mudar((a) => ({ ...a, observacao: x || null }))} /> },
  ];
  return (
    <div className="editor">
      {editavel && <Salvamento s={s} />}
      <Etapas etapas={etapas} rotulo="Medidas" lado={
        <aside className="painel" aria-label="Resumo clínico">
          <h2>Resumo clínico</h2>
          <dl>
            <dt>IMC</dt><dd>{r.imc ? <><b>{num(r.imc, 1)}</b> kg/m²{r.classe && <small>{r.classe.nome}. {r.classe.referencia}</small>}{!r.classe && <small>Em crianças e adolescentes, veja a curva de crescimento.</small>}</> : "Informe peso e altura"}</dd>
            {r.faixaPeso && <><dt>Peso para IMC de 18,5 a 24,9</dt><dd>{num(r.faixaPeso[0], 1)} a {num(r.faixaPeso[1], 1)} kg</dd></>}
            {v.metodo !== "nenhum" && <><dt>Gordura corporal</dt><dd>{pct !== null ? <><b>{num(pct, 1)}</b>%<small>{METODOS[v.metodo]}{v.metodo === "dobras" && `. ${PROTOCOLOS[v.protocolo ?? ""]?.referencia ?? ""}`}</small></> : "falta" in g ? g.falta : ""}</dd></>}
            {r.massaMagra !== null && <><dt>Massa magra e massa gorda</dt><dd>{num(r.massaMagra, 1)} kg e {num(r.massaGorda!, 1)} kg</dd></>}
            {r.rcq !== null && <><dt>Relação cintura e quadril</dt><dd>{num(r.rcq, 2)}</dd></>}
            {r.rce !== null && <><dt>Relação cintura e altura</dt><dd>{num(r.rce, 2)}</dd></>}
            {r.cmb !== null && <><dt>Circunferência muscular do braço</dt><dd>{num(r.cmb, 1)} cm</dd></>}
          </dl>
        </aside>} />
    </div>
  );
}
