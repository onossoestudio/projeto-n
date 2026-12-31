"use client";
import { useGuardado } from "./campos-guardados";
import { EnviarArquivo } from "./EnviarArquivo";
export function EnviarMarca({ nome, rotulo, inicial, aoMudar }: { nome: string; rotulo: string; inicial: string | null; aoMudar?: (id: string | null) => void }) {
  const [id, troca] = useGuardado(`imagem:${nome}`, inicial), setId = (x: string | null) => { troca(x); aoMudar?.(x); };
  return <div><input type="hidden" name={nome} value={id ?? ""} />{id && <p className="marca-imagem"><img src={`/api/arquivos/${id}`} alt={rotulo} /><button type="button" className="texto" onClick={() => setId(null)}>Tirar</button></p>}
    <EnviarArquivo categoria="marca" rotulo={`${rotulo}, em PNG ou JPG`} aceita="image/png,image/jpeg" aoEnviar={(a) => setId(a.id)} /></div>;
}
