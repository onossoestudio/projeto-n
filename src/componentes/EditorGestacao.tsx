"use client";
import { Numero } from "./Campos";
import { Salvamento, useSalvar } from "./useSalvar";
type V = { base: "dum" | "ultrassom" | "dpp"; data_base: string; semanas: number | null; dias: number | null; peso_anterior: number | null; altura: number | null; gemelar: boolean; encerrada_em: string | null };
export function EditorGestacao({ id, inicial, versao, editavel }: { id: string; inicial: V; versao: string; editavel: boolean }) {
  const s = useSalvar("gestacao", id, inicial, versao, editavel), v = s.valor;
  const base = (b: V["base"]) => s.mudar((a) => ({ ...a, base: b, ...(b === "ultrassom" ? { semanas: a.semanas ?? 8, dias: a.dias ?? 0 } : { semanas: null, dias: null }) }));
  return (
    <div className="editor">{editavel && <Salvamento s={s} />}<fieldset className="campos limpo" disabled={!editavel}>
      <div className="par"><label className="campo">Calcular por<select value={v.base} onChange={(e) => base(e.target.value as V["base"])}><option value="dum">Última menstruação</option><option value="ultrassom">Ultrassom</option><option value="dpp">Data prevista do parto</option></select></label>
        <label className="campo">{v.base === "dum" ? "Primeiro dia da última menstruação" : v.base === "dpp" ? "Data prevista do parto" : "Data do ultrassom"}<input type="date" value={v.data_base} onChange={(e) => e.target.value && s.mudar({ ...v, data_base: e.target.value })} /></label></div>
      {v.base === "ultrassom" && <div className="par"><Numero rotulo="Semanas no ultrassom" valor={v.semanas} mudar={(x) => s.mudar((a) => ({ ...a, semanas: x ?? 0 }))} /><Numero rotulo="Dias no ultrassom" valor={v.dias} mudar={(x) => s.mudar((a) => ({ ...a, dias: x ?? 0 }))} /></div>}
      <div className="par"><Numero rotulo="Peso antes da gestação" unidade="kg" valor={v.peso_anterior} mudar={(x) => s.mudar((a) => ({ ...a, peso_anterior: x }))} /><Numero rotulo="Altura" unidade="cm" valor={v.altura} mudar={(x) => s.mudar((a) => ({ ...a, altura: x }))} /></div>
      <label className="marcar"><input type="checkbox" checked={v.gemelar} onChange={(e) => s.mudar({ ...v, gemelar: e.target.checked })} /><span>Mais de um bebê</span></label>
      <label className="campo">Encerrada em<input type="date" value={v.encerrada_em ?? ""} onChange={(e) => s.mudar({ ...v, encerrada_em: e.target.value || null })} /><small>Preencha depois do parto ou da interrupção.</small></label>
    </fieldset></div>
  );
}
