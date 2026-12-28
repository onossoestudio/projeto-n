"use client";
import type { Prescricao, TipoConduta } from "@/nucleo/conduta";
import { CamposPrescricao } from "./CamposPrescricao";
import { Salvamento, useSalvar } from "./useSalvar";
type V = { tipo: TipoConduta; titulo: string; conteudo: Prescricao; incluir: boolean };
export function EditorConduta({ id, inicial, versao, editavel }: { id: string; inicial: V; versao: string; editavel: boolean }) {
  const s = useSalvar("conduta", id, inicial, versao, editavel), v = s.valor;
  return (
    <div className="editor">{editavel && <Salvamento s={s} />}<fieldset className="limpo campos largo" disabled={!editavel}>
      <label className="campo">Nome<input value={v.titulo} maxLength={160} onChange={(e) => s.mudar({ ...v, titulo: e.target.value })} /></label>
      <CamposPrescricao tipo={v.tipo} valor={v.conteudo} mudar={(conteudo) => s.mudar((a) => ({ ...a, conteudo }))} />
      <label className="marcar"><input type="checkbox" checked={v.incluir} onChange={(e) => s.mudar({ ...v, incluir: e.target.checked })} /><span>Sair junto com o plano no PDF</span></label>
    </fieldset></div>
  );
}
