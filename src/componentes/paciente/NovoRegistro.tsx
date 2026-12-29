"use client";
import { Camera } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { CATEGORIA, type Categoria } from "@/nucleo/paciente";
import { enxugar } from "../EnviarArquivo";
import { BotaoJanela, avisar, useJanela } from "../Janela";
/** Data e hora do aparelho no formato do campo. */
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
export function NovoRegistro({ refeicoes, classe = "botao", rotulo = "Registrar", refeicao }: { refeicoes: string[]; classe?: string; rotulo?: string; refeicao?: string }) {
  return <BotaoJanela botao={<><Camera size={16} aria-hidden />{rotulo}</>} classe={classe} titulo="Novo registro"><Campos refeicoes={refeicoes} refeicao={refeicao} /></BotaoJanela>;
}
function Campos({ refeicoes, refeicao }: { refeicoes: string[]; refeicao?: string }) {
  const [cat, setCat] = useState<Categoria>("refeicao"), [foto, setFoto] = useState<File | null>(null), [previa, setPrevia] = useState(""), [erro, setErro] = useState(""), [indo, setIndo] = useState(false), fechar = useJanela(), rotas = useRouter();
  useEffect(() => { if (!foto) return setPrevia(""); const u = URL.createObjectURL(foto); setPrevia(u); return () => URL.revokeObjectURL(u); }, [foto]);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), quando = new Date(String(f.get("quando")));
    if (Number.isNaN(quando.getTime())) return setErro("Informe o dia e a hora.");
    if (!foto && !String(f.get("comentario")).trim()) return setErro("Coloque uma foto ou escreva um comentário.");
    setErro(""); setIndo(true);
    try {
      const s = new FormData(); s.set("categoria", cat); s.set("refeicao", cat === "refeicao" ? String(f.get("refeicao") ?? "") : ""); s.set("comentario", String(f.get("comentario"))); s.set("quando", quando.toISOString());
      if (foto) s.set("foto", await enxugar(foto, "foto_refeicao"));
      const r = await fetch("/api/app/diario", { method: "POST", body: s }), j = (await r.json().catch(() => ({}))) as { erro?: string };
      if (r.ok) { avisar("Registro guardado."); fechar?.(); rotas.refresh(); return; }
      setErro(j.erro ?? "Não foi possível guardar. Tente de novo.");
    } catch { setErro("Sem conexão. Tente de novo."); }
    setIndo(false);
  }
  return <form onSubmit={enviar} className="campos">
    <div className="alternar largo sem-margem" role="group" aria-label="Tipo">{(Object.keys(CATEGORIA) as Categoria[]).map((k) => <button type="button" key={k} aria-pressed={cat === k} onClick={() => setCat(k)}>{CATEGORIA[k]}</button>)}</div>
    <label className="foto-nova">{previa ? <img src={previa} alt="Foto escolhida" /> : <><Camera size={24} aria-hidden /><span>Tirar ou escolher foto</span></>}<input type="file" accept="image/*" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} /></label>
    {cat === "refeicao" && refeicoes.length > 0 && <label className="campo">Refeição<select name="refeicao" defaultValue={refeicao ?? ""}><option value="">Fora do plano</option>{refeicoes.map((r) => <option key={r}>{r}</option>)}</select></label>}
    <label className="campo">Comentário<textarea name="comentario" rows={3} maxLength={1000} placeholder={cat === "exercicio" ? "Caminhada de 40 minutos" : "Como foi?"} /></label>
    <label className="campo">Quando<input type="datetime-local" name="quando" defaultValue={local(new Date())} max={local(new Date())} required /></label>
    {erro && <p className="aviso erro" role="alert">{erro}</p>}
    <span className="acoes pe"><button type="button" className="botao discreto" onClick={() => fechar?.()}>Cancelar</button><button className="botao" disabled={indo}>{indo ? "Guardando…" : "Guardar"}</button></span></form>;
}
