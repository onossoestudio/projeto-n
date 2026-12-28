"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { enviarArquivo } from "./transporte";
/** Foto é redesenhada antes de sair do aparelho: fica leve e perde a localização e outros dados escondidos. */
export async function enxugar(a: File, categoria: string): Promise<File> {
  if (!a.type.startsWith("image/") || categoria === "marca") return a;
  try {
    const f = await createImageBitmap(a), k = Math.min(1, 2200 / Math.max(f.width, f.height)), t = document.createElement("canvas");
    t.width = Math.round(f.width * k); t.height = Math.round(f.height * k);
    const c = t.getContext("2d")!; c.fillStyle = "#fff"; c.fillRect(0, 0, t.width, t.height); c.drawImage(f, 0, 0, t.width, t.height);
    const b = await new Promise<Blob | null>((r) => t.toBlob(r, "image/jpeg", 0.86));
    return b ? new File([b], a.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : a;
  } catch { return a; }
}
export function EnviarArquivo({ categoria, paciente, avaliacao, rotulo, aceita, aoEnviar }: { categoria: string; paciente?: string; avaliacao?: string; rotulo: string; aceita: string; aoEnviar?: (a: { id: string; nome: string; mime: string }) => void }) {
  const [texto, setTexto] = useState(""), [indo, setIndo] = useState(false), campo = useRef<HTMLInputElement>(null), rotas = useRouter();
  async function enviar(lista: FileList | null) {
    if (!lista?.length) return;
    setIndo(true); setTexto("Enviando…");
    for (const arquivo of lista) {
      const r = await enviarArquivo(await enxugar(arquivo, categoria), { categoria, paciente, avaliacao }, (p) => setTexto(`Enviando ${arquivo.name}: ${p}%`));
      if (r.erro) { setTexto(`${arquivo.name}: ${r.erro}`); setIndo(false); return; }
      aoEnviar?.({ id: r.id!, nome: r.nome!, mime: r.mime! });
    }
    setTexto("Enviado."); setIndo(false); if (campo.current) campo.current.value = ""; if (!aoEnviar) rotas.refresh();
  }
  return <div><label className="campo">{rotulo}<input ref={campo} type="file" accept={aceita} multiple={!aoEnviar} disabled={indo} onChange={(e) => void enviar(e.target.files)} /></label>{texto && <p className="salvamento" role="status">{texto}</p>}</div>;
}
