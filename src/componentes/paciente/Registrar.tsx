"use client";
import { esquecerTudo } from "@/nucleo/rascunho";
import { Camera, PenLine, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { NAO, OUTRA, escolhasDe, porcoesDe, type Alimento, type Escolha, type ItemDoPlano, type OpcaoDoPlano, type PlanoDoDiario, type Porcao, type RefeicaoDoPlano } from "@/nucleo/diario";
import { CATEGORIA, type Categoria } from "@/nucleo/paciente";
import { enxugar } from "../EnviarArquivo";
import { Janela, avisar, useJanela } from "../Janela";

export type Editavel = { id: string; categoria: Categoria; refeicao: string | null; comentario: string | null; arquivo: string | null; quando: Date; recente: boolean; porcoes: Porcao[] };
type Pedido = { refeicao?: string; registro?: Editavel };
/** O registro em andamento. Fica no aparelho até guardar ou cancelar: tirar foto ou trocar de aplicativo não perde nada. */
type Rascunho = {
  em: number; aberto: boolean; mexeu: boolean; id: string | null; cat: Categoria; refeicao: string; opcao: number; peloPlano: boolean; escolhas: Escolha[]; extras: Porcao[]; comentario: string; quando: string;
  comFoto: boolean; arquivo: string | null; fixa: boolean; semFoto: boolean;
};
const CAIXA = "rascunho-1", VALE = 12 * 36e5, marca = (dono: string) => `rascunho-${dono}`, ondeFoto = (dono: string) => `/app/rascunho/${dono}`;
/** Data e hora do aparelho no formato do campo. */
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const temCaixa = () => typeof window !== "undefined" && "caches" in window;
const ler = (dono: string): Rascunho | null => { try { const r = JSON.parse(localStorage.getItem(marca(dono)) ?? "null") as Rascunho | null; return r && Date.now() - r.em < VALE ? r : null; } catch { return null; } };
const gravar = (dono: string, r: Rascunho) => { try { localStorage.setItem(marca(dono), JSON.stringify({ ...r, em: Date.now() })); } catch { /* sem espaço: segue sem guardar */ } };
const largarFoto = async (dono: string) => { if (temCaixa()) await caches.open(CAIXA).then((c) => c.delete(ondeFoto(dono))).catch(() => undefined); };
const largar = async (dono: string) => { try { localStorage.removeItem(marca(dono)); } catch { /* nada guardado */ } await largarFoto(dono); };
/** Ao sair da conta: nenhum registro pela metade fica no aparelho. */
export async function esquecerRascunhos() {
  esquecerTudo();
  try { for (const k of Object.keys(localStorage)) if (k.startsWith("rascunho-")) localStorage.removeItem(k); } catch { /* nada guardado */ }
  if (temCaixa()) await caches.delete(CAIXA).catch(() => undefined);
}

const pedir = (p: Pedido) => window.dispatchEvent(new CustomEvent("registrar", { detail: p }));
export function BotaoRegistrar({ refeicao, rotulo = "Registrar", classe = "botao" }: { refeicao?: string; rotulo?: string; classe?: string }) {
  return <button type="button" className={classe} aria-haspopup="dialog" onClick={() => pedir({ refeicao })}><Camera size={16} aria-hidden />{rotulo}</button>;
}
export function BotaoEditar({ registro }: { registro: Editavel }) {
  return <button type="button" className="botao discreto" aria-haspopup="dialog" onClick={() => pedir({ registro })}><PenLine size={16} aria-hidden />Editar</button>;
}

const doDia = (planos: PlanoDoDiario[], quando: string) => { const d = new Date(quando).getDay(); return planos.find((p) => p.dias?.includes(d)) ?? planos[0]; };
const refeicaoDe = (planos: PlanoDoDiario[], r: Pick<Rascunho, "quando" | "refeicao">): RefeicaoDoPlano | undefined => {
  // Quem registra pela tela de um plano de outro dia vê a refeição daquele plano.
  for (const p of [doDia(planos, r.quando), ...planos]) { const x = p?.refeicoes.find((y) => y.nome === r.refeicao); if (x) return x; }
  return undefined;
};
const opcaoDe = (planos: PlanoDoDiario[], r: Rascunho): OpcaoDoPlano | undefined => { const o = refeicaoDe(planos, r)?.opcoes; return o?.[r.opcao] ?? o?.[0]; };

/** Mora no layout: abre de qualquer tela e volta sozinho se a página recarregar no meio. */
export function Registrador({ dono, planos }: { dono: string; planos: PlanoDoDiario[] }) {
  const [r, setR] = useState<Rascunho | null>(null), [foto, setFoto] = useState<File | null>(null), atual = useRef(r);
  atual.current = r;
  const abrir = useCallback((x: Rascunho) => {
    setFoto(null); setR({ ...x, aberto: true }); gravar(dono, { ...x, aberto: true });
    if (x.comFoto && temCaixa()) void caches.open(CAIXA).then((c) => c.match(ondeFoto(dono))).then(async (v) => { if (v) setFoto(new File([await v.blob()], "foto.jpg", { type: v.headers.get("content-type") ?? "image/jpeg" })); }).catch(() => undefined);
  }, [dono]);
  useEffect(() => { const x = ler(dono); if (x?.aberto) abrir(x); }, [dono, abrir]);
  useEffect(() => {
    const ouvir = (e: Event) => {
      const p = (e as CustomEvent<Pedido>).detail, antes = ler(dono), g = p.registro;
      if (antes?.mexeu && (g ? antes.id === g.id : !antes.id && (!p.refeicao || antes.refeicao === p.refeicao))) return abrir(antes);
      void largarFoto(dono);
      const base = { em: Date.now(), aberto: true, mexeu: false, opcao: 0, comFoto: false, semFoto: false };
      if (g) return abrir({ ...base, id: g.id, cat: g.categoria, refeicao: g.refeicao ?? "", peloPlano: false, escolhas: [], extras: g.porcoes, comentario: g.comentario ?? "", quando: local(new Date(g.quando)), arquivo: g.arquivo, fixa: !!g.arquivo && !g.recente });
      const novo: Rascunho = { ...base, id: null, cat: "refeicao", refeicao: p.refeicao ?? "", peloPlano: true, escolhas: [], extras: [], comentario: "", quando: local(new Date()), arquivo: null, fixa: false };
      abrir({ ...novo, escolhas: escolhasDe(opcaoDe(planos, novo)) });
    };
    window.addEventListener("registrar", ouvir);
    return () => window.removeEventListener("registrar", ouvir);
  }, [dono, planos, abrir]);
  if (!r?.aberto) return null;
  function mudar(parte: Partial<Rascunho>) {
    const antes = atual.current; if (!antes) return;
    const novo = { ...antes, ...parte, mexeu: true };
    // Outra refeição, outra opção ou outro dia trocam o que estava no plano: as escolhas recomeçam.
    if (novo.peloPlano) { const o = opcaoDe(planos, novo); if (!antes.peloPlano || JSON.stringify(opcaoDe(planos, antes)) !== JSON.stringify(o) || novo.escolhas.length !== (o?.itens.length ?? 0)) novo.escolhas = escolhasDe(o); }
    atual.current = novo; setR(novo); gravar(dono, novo);
  }
  async function trocarFoto(f: File | null) {
    if (!f) { setFoto(null); mudar({ comFoto: false }); return largarFoto(dono); }
    const leve = await enxugar(f, "foto_refeicao");
    setFoto(leve); mudar({ comFoto: true, semFoto: false });
    if (temCaixa()) await caches.open(CAIXA).then((c) => c.put(ondeFoto(dono), new Response(leve, { headers: { "content-type": leve.type } }))).catch(() => undefined);
  }
  // Fechar no X guarda o que foi feito. Cancelar joga fora.
  const fechar = () => { const x = atual.current; if (x?.mexeu) gravar(dono, { ...x, aberto: false }); else void largar(dono); setR(null); };
  return <Janela titulo={r.id ? "Editar registro" : r.refeicao || "Novo registro"} sobre={r.id ? undefined : r.refeicao ? "Registrar refeição" : undefined} fechar={fechar}>
    <Campos r={r} foto={foto} planos={planos} mudar={mudar} trocarFoto={(f) => void trocarFoto(f)} acabar={async () => { await largar(dono); setR(null); }} /></Janela>;
}

function Campos({ r, foto, planos, mudar, trocarFoto, acabar }: { r: Rascunho; foto: File | null; planos: PlanoDoDiario[]; mudar: (p: Partial<Rascunho>) => void; trocarFoto: (f: File | null) => void; acabar: () => Promise<void> }) {
  const [previa, setPrevia] = useState(""), [erro, setErro] = useState(""), [indo, setIndo] = useState(false), rotas = useRouter(), temJanela = useJanela();
  useEffect(() => { if (!foto) return setPrevia(""); const u = URL.createObjectURL(foto); setPrevia(u); return () => URL.revokeObjectURL(u); }, [foto]);
  const comida = r.cat === "refeicao", refeicao = refeicaoDe(planos, r), opcao = opcaoDe(planos, r), nomes = doDia(planos, r.quando)?.refeicoes.map((x) => x.nome) ?? [];
  const lista = r.refeicao && !nomes.includes(r.refeicao) ? [r.refeicao, ...nomes] : nomes, antiga = r.arquivo && !r.semFoto && !foto;
  const extra = (n: number, p: Partial<Porcao>) => mudar({ extras: r.extras.map((x, i) => (i === n ? { ...x, ...p } : x)) });
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const quando = new Date(r.quando);
    if (Number.isNaN(quando.getTime())) return setErro("Informe o dia e a hora.");
    const p = porcoesDe(comida && r.peloPlano ? opcao : undefined, r.escolhas, comida ? r.extras : []);
    if ("falta" in p) return setErro(`Escreva o que você comeu no lugar de ${p.falta}.`);
    if (!foto && !antiga && !r.comentario.trim() && !p.porcoes.length && !(comida && r.refeicao)) return setErro("Diga o que comeu, escreva um comentário ou coloque uma foto.");
    setErro(""); setIndo(true);
    try {
      const s = new FormData();
      s.set("id", r.id ?? ""); s.set("categoria", r.cat); s.set("refeicao", comida ? r.refeicao : ""); s.set("comentario", r.comentario); s.set("quando", quando.toISOString()); s.set("porcoes", JSON.stringify(p.porcoes));
      if (r.semFoto && !foto) s.set("sem_foto", "sim");
      if (foto) s.set("foto", foto);
      const x = await fetch("/api/app/diario", { method: "POST", body: s }), j = (await x.json().catch(() => ({}))) as { erro?: string };
      if (x.ok) { avisar(r.id ? "Registro corrigido." : "Registro guardado."); await acabar(); rotas.refresh(); return; }
      setErro(j.erro ?? "Não foi possível guardar. Tente de novo.");
    } catch { setErro("Sem conexão. O que você escreveu continua aqui: tente de novo quando a internet voltar."); }
    setIndo(false);
  }
  return <form onSubmit={enviar} className="campos registrar">
    {!r.id && <div className="alternar largo sem-margem" role="group" aria-label="Tipo">{(Object.keys(CATEGORIA) as Categoria[]).map((k) => <button type="button" key={k} aria-pressed={r.cat === k} onClick={() => mudar({ cat: k })}>{CATEGORIA[k]}</button>)}</div>}
    <div className="par"><label className="campo">Quando<input type="datetime-local" value={r.quando} max={local(new Date())} required onChange={(e) => mudar({ quando: e.target.value })} /></label>
      {comida && lista.length > 0 && <label className="campo">Refeição<select value={r.refeicao} onChange={(e) => mudar({ refeicao: e.target.value, opcao: 0 })}><option value="">Fora do plano</option>{lista.map((x) => <option key={x}>{x}</option>)}</select></label>}</div>
    {comida && r.peloPlano && refeicao && refeicao.opcoes.length > 1 && <div className="alternar largo rola sem-margem" role="group" aria-label="Opção">{refeicao.opcoes.map((o, n) => <button type="button" key={n} aria-pressed={(refeicao.opcoes[r.opcao] ? r.opcao : 0) === n} onClick={() => mudar({ opcao: n })}>{o.nome || `Opção ${n + 1}`}</button>)}</div>}
    {comida && r.peloPlano && opcao && opcao.itens.length > 0 && <>{opcao.itens.map((i, n) => r.escolhas[n] && <Troca key={`${r.refeicao}${r.opcao}${n}`} grupo={`troca-${n}`} item={i} e={r.escolhas[n]} mudar={(e) => mudar({ escolhas: r.escolhas.map((x, k) => (k === n ? e : x)) })} />)}
      {opcao.notas.length > 0 && <p className="suave quebra"><b>Observação:</b> {opcao.notas.join("\n")}</p>}</>}
    {comida && r.extras.map((x, n) => <div key={n} className="porcao">{x.nao ? <p><b>{x.nome}</b><span className="suave">Não comi</span></p> : <><label className="campo">O que comeu<input value={x.nome} maxLength={240} onChange={(e) => extra(n, { nome: e.target.value })} /></label><label className="campo">Quanto<input value={x.quanto} maxLength={120} placeholder="1 fatia" onChange={(e) => extra(n, { quanto: e.target.value })} /></label></>}
      <button type="button" className="icone" aria-label={`Tirar ${x.nome || "alimento"}`} onClick={() => mudar({ extras: r.extras.filter((_, k) => k !== n) })}><X size={20} aria-hidden /></button>{x.plano && !x.nao && <small className="suave">No plano: {x.plano}</small>}</div>)}
    {comida && r.extras.length < 20 && <p className="acoes"><button type="button" className="botao discreto" onClick={() => mudar({ extras: [...r.extras, { nome: "", quanto: "", plano: null, nao: false }] })}><Plus size={16} aria-hidden />Adicionar alimento</button>
      {r.id && !r.peloPlano && !r.extras.length && !!opcao?.itens.length && <button type="button" className="botao discreto" onClick={() => mudar({ peloPlano: true })}>Preencher pelo plano</button>}</p>}
    <label className="campo">{comida ? "Observação" : "Comentário"}<textarea rows={2} maxLength={1000} value={r.comentario} placeholder={r.cat === "exercicio" ? "Caminhada de 40 minutos" : "Como foi?"} onChange={(e) => mudar({ comentario: e.target.value })} /></label>
    {antiga ? <div className="foto-nova"><img src={`/api/app/arquivo/${r.arquivo}`} alt="Foto do registro" />{!r.fixa && <input type="file" accept="image/*" aria-label="Trocar foto" onChange={(e) => trocarFoto(e.target.files?.[0] ?? null)} />}</div>
      : <label className="foto-nova">{previa ? <img src={previa} alt="Foto escolhida" /> : <><Camera size={24} aria-hidden /><span>Tirar ou escolher foto (opcional)</span></>}<input type="file" accept="image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) trocarFoto(f); }} /></label>}
    {antiga && r.fixa ? <p className="suave pequeno">A foto só muda no primeiro dia.</p> : (foto || antiga) && <p><button type="button" className="botao discreto" onClick={() => { if (foto) trocarFoto(null); else mudar({ semFoto: true }); }}>Remover foto</button></p>}
    {erro && <p className="aviso erro" role="alert">{erro}</p>}
    <span className="acoes pe">{temJanela && <button type="button" className="botao discreto" onClick={() => void acabar()}>Cancelar</button>}<button className="botao" disabled={indo}>{indo ? "Guardando…" : r.id ? "Salvar" : "Guardar"}</button></span></form>;
}
const quantia = (a: Alimento) => (a.quanto ? ` (${a.quanto.replace(/\s*\(([^)]*)\)$/, ", $1")})` : "");
/** Um alimento do plano e o que pode entrar no lugar dele, um "ou" por linha. */
function Troca({ grupo, item, e, mudar }: { grupo: string; item: ItemDoPlano; e: Escolha; mudar: (e: Escolha) => void }) {
  const l = [item, ...item.trocas], linha = (qual: number, texto: React.ReactNode, quanto: string) => <label key={qual} className="marcar"><input type="radio" name={grupo} checked={e.qual === qual} onChange={() => mudar({ ...e, qual, quanto })} /><span>{texto}</span></label>;
  return <fieldset className="limpo troca"><legend className="so-leitor">{item.nome}</legend>
    {l.map((a, n) => linha(n, <span className="em-linha">{n > 0 && "ou "}<b>{a.nome}</b>{quantia(a)}</span>, a.quanto))}
    {linha(OUTRA, "ou outra coisa", "")}{linha(NAO, "Não comi", "")}
    {e.qual !== NAO && <div className={e.qual === OUTRA ? "par" : undefined}>{e.qual === OUTRA && <label className="campo">O que comeu<input value={e.nome} maxLength={240} onChange={(x) => mudar({ ...e, nome: x.target.value })} /></label>}
      <label className="campo">Quanto<input value={e.quanto} maxLength={120} onChange={(x) => mudar({ ...e, quanto: x.target.value })} /></label></div>}</fieldset>;
}
