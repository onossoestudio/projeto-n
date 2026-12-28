"use client";
import { lacunas } from "@/nucleo/documentos";
import { Area } from "./Campos";
import { Salvamento, useSalvar } from "./useSalvar";
export function EditorDocumento({ id, inicial, versao }: { id: string; inicial: { titulo: string; texto: string }; versao: string }) {
  const s = useSalvar("documento", id, inicial, versao), v = s.valor, f = lacunas(v.texto);
  return (
    <div className="editor"><Salvamento s={s} /><div className="campos largo">
      <label className="campo">Título<input value={v.titulo} maxLength={160} onChange={(e) => s.mudar({ ...v, titulo: e.target.value })} /></label>
      <Area rotulo="Texto" linhas={18} max={40000} valor={v.texto} mudar={(x) => s.mudar((a) => ({ ...a, texto: x }))} ajuda="Linha começando com # vira subtítulo. Com hífen, vira lista." />
      {f.length > 0 && <p className="aviso"><b>Falta preencher:</b> {f.join(", ")}</p>}
    </div></div>
  );
}
