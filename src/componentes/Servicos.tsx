"use client";
import { useState } from "react";
import { reais } from "@/comum";
import { contratar, salvarPrograma } from "@/servidor/acoes-gestao";
import { resumoServico, type Servico } from "@/nucleo/servicos";
import { Formulario } from "./Formulario";

type Campos = { nome: string; formato: string; modalidade: string; consultas: string; validade: string; unidade: string; intervalo: string; parcelas: string };
const modelo = (nome: string, formato: string, consultas: number, meses: number, modalidade = ""): Campos => ({ nome, formato, modalidade, consultas: String(consultas), validade: String(meses), unidade: "meses", intervalo: "30", parcelas: formato === "acompanhamento" ? String(meses) : "1" });
/** Pontos de partida. O nome e todos os números podem ser trocados antes de guardar. */
const MODELOS: [string, Campos][] = [
  ["Consulta avulsa", modelo("Consulta avulsa", "avulsa", 1, 1)], ["Consultoria on-line", modelo("Consultoria on-line", "consultoria", 1, 1, "online")],
  ["3 meses", modelo("Acompanhamento de 3 meses", "acompanhamento", 3, 3)], ["6 meses", modelo("Acompanhamento de 6 meses", "acompanhamento", 6, 6)], ["1 ano", modelo("Acompanhamento de 1 ano", "acompanhamento", 12, 12)],
];
const comVirgula = (v: string | number) => String(Number(v)).replace(".", ",");

export function FormServico({ s }: { s?: Servico }) {
  const [c, setC] = useState<Campos>(s ? { nome: s.nome, formato: s.formato, modalidade: s.modalidade ?? "", consultas: String(s.consultas), validade: String(s.validade_meses ?? s.validade_dias), unidade: s.validade_meses ? "meses" : "dias", intervalo: String(s.intervalo_dias), parcelas: String(s.parcelas) } : MODELOS[0]![1]);
  const [escolhido, setEscolhido] = useState(0), avulsa = c.formato === "avulsa";
  const por = (k: keyof Campos) => ({ value: c[k], onChange: (e: { target: { value: string } }) => setC({ ...c, [k]: e.target.value }) });
  // Troca o modelo sem apagar um nome que a pessoa já escreveu.
  const usar = (i: number) => { setEscolhido(i); const m = MODELOS[i]![1]; setC({ ...m, nome: !c.nome.trim() || MODELOS.some(([, x]) => x.nome === c.nome) ? m.nome : c.nome }); };
  return <Formulario acao={salvarPrograma} botao={s ? "Salvar" : "Guardar serviço"} className="campos">
    {s ? <input type="hidden" name="id" value={s.id} /> : <fieldset className="limpo"><legend className="rotulo">Começar de</legend><div className="dias">{MODELOS.map(([n], i) => <button type="button" key={n} aria-pressed={escolhido === i} onClick={() => usar(i)}>{n}</button>)}</div></fieldset>}
    <input type="hidden" name="formato" value={c.formato} />
    <label className="campo">Nome do serviço<input name="nome" required minLength={2} maxLength={120} {...por("nome")} /><small>Use o nome que quiser. É o que aparece nas parcelas e no link de pagamento.</small></label>
    <div className="par"><label className="campo">Valor total em reais<input name="valor" inputMode="decimal" required defaultValue={s ? comVirgula(s.valor) : ""} /></label><label className="campo">Parcelas<input name="parcelas" type="number" min={1} max={24} required {...por("parcelas")} /><small>Sugestão. Você muda ao contratar.</small></label></div>
    <div className="par"><label className="campo">{avulsa ? "Prazo para usar" : "Duração"}<input name="validade" type="number" min={c.unidade === "meses" ? 1 : 7} max={c.unidade === "meses" ? 24 : 730} required {...por("validade")} /></label><label className="campo">Contada em<select name="unidade" {...por("unidade")}><option value="meses">Meses</option><option value="dias">Dias</option></select></label></div>
    {avulsa ? <><input type="hidden" name="consultas" value="1" /><input type="hidden" name="intervalo" value={c.intervalo} /></> : <div className="par"><label className="campo">Consultas incluídas<input name="consultas" type="number" min={0} max={60} required {...por("consultas")} /><small>Use 0 se não houver consulta marcada.</small></label><label className="campo">Dias entre consultas<input name="intervalo" type="number" min={1} max={365} required {...por("intervalo")} /></label></div>}
    <label className="campo">Atendimento<select name="modalidade" {...por("modalidade")}><option value="">Presencial ou online</option><option value="presencial">Só presencial</option><option value="online">Só online</option></select><small>Consulta de outro tipo não desconta deste serviço.</small></label>
    <label className="campo">O que inclui<textarea name="descricao" maxLength={2000} defaultValue={s?.descricao} /></label>
    <label className="marcar"><input name="falta" type="checkbox" defaultChecked={s?.falta_desconta} />Falta sem aviso desconta do saldo</label><p className="suave">Combine essa regra por escrito, no contrato do paciente.</p>
    {s && <p className="suave">Quem já contratou continua com o que combinou. O novo valor vale para as próximas contratações e consultas avulsas.</p>}
  </Formulario>;
}

export function FormContratar({ paciente, servicos, inicio, inicial }: { paciente: string; servicos: Servico[]; inicio: string; inicial?: string }) {
  const [id, setId] = useState(servicos.some((s) => s.id === inicial) ? inicial! : servicos[0]!.id), s = servicos.find((x) => x.id === id)!;
  const [quando, setQuando] = useState(inicio), [valor, setValor] = useState(comVirgula(s.valor)), [parcelas, setParcelas] = useState(String(s.parcelas));
  const trocar = (novo: string) => { const x = servicos.find((y) => y.id === novo)!; setId(novo); setValor(comVirgula(x.valor)); setParcelas(String(x.parcelas)); };
  const total = Number(valor.trim().replace(",", ".")), n = Number(parcelas);
  return <Formulario acao={contratar} botao="Contratar" className="campos"><input type="hidden" name="paciente" value={paciente} />
    <label className="campo">Serviço<select name="programa" required value={id} onChange={(e) => trocar(e.target.value)}>{servicos.map((x) => <option key={x.id} value={x.id}>{x.nome}, {reais(x.valor)}</option>)}</select><small>{resumoServico(s)}</small></label>
    <div className="par"><label className="campo">Valor combinado<input name="valor" inputMode="decimal" required value={valor} onChange={(e) => setValor(e.target.value)} /></label><label className="campo">Parcelas<input name="parcelas" type="number" min={1} max={24} required value={parcelas} onChange={(e) => setParcelas(e.target.value)} /></label></div>
    {total > 0 && n > 1 && n <= 24 && <p className="suave" aria-live="polite">{n} parcelas de cerca de {reais(total / n)}, uma por mês.</p>}
    <div className="par"><label className="campo">Início<input name="inicio" type="date" required value={quando} onChange={(e) => setQuando(e.target.value)} /></label><label className="campo">Primeiro vencimento<input key={quando} name="vencimento" type="date" required defaultValue={quando} /></label></div>
  </Formulario>;
}
