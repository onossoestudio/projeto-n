"use client";
import { ArchiveRestore, BookOpen, Calculator, CreditCard, FileText, FlaskConical, Layers, MessageSquare, NotebookPen, Paperclip, Pill, Salad, Scale, Search, StickyNote, Trash2, UserRound, Utensils, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { apagarDeVez, restaurar } from "@/servidor/acoes-lixeira";
import { Vazia } from "./Cabeca";
import { Formulario } from "./Formulario";
import { Janela } from "./Janela";
const ICONE: Record<string, LucideIcon> = { paciente: UserRound, plano: Utensils, avaliacao: Scale, formulario: NotebookPen, coleta: FlaskConical, calculo: Calculator, conduta: Pill, nota: StickyNote, arquivo: Paperclip, conversa: MessageSquare, modelo: BookOpen, receita: Utensils, alimento: Salad, grupo: Layers, programa: CreditCard, relatorio: FileText };
type Item = { tabela: string; id: string; titulo: string; dono: string; rotulo: string; icone: string; /** Registro clínico não tem prazo: "dias" vem nulo. */ clinico: boolean; dias: number | null; /** Ainda usado em plano, receita ou por paciente: fica. */ uso: boolean; em: string };
const limpo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const prazo = (i: Item) => i.uso ? "em uso, não sai" : i.dias === null ? "sem prazo" : i.dias === 0 ? "sai hoje" : i.dias === 1 ? "sai em 1 dia" : `sai em ${i.dias} dias`;
const quantos = (n: number) => n === 1 ? "1 item" : `${n} itens`;
export function ListaLixeira({ itens, nutri }: { itens: Item[]; nutri: boolean }) {
  const [termo, setTermo] = useState(""), [marcados, setMarcados] = useState<Set<string>>(new Set()), [saindo, setSaindo] = useState<Item[] | null>(null);
  const janela = saindo && <Confirmar itens={saindo} tudo={saindo === itens} fechar={() => setSaindo(null)} pronto={() => setMarcados(new Set())} />;
  if (!itens.length) return <section className="cartela"><Vazia icone={<Trash2 size={24} />} titulo="Lixeira vazia">Quando você excluir algo, ele aparece aqui para ser restaurado.</Vazia></section>;
  const achados = itens.filter((i) => limpo(`${i.titulo} ${i.dono} ${i.rotulo} ${i.em}`).includes(limpo(termo.trim()))), grupos = [...new Set(achados.map((i) => i.dono))];
  // Só vale o que está à vista: item escondido pela busca não sai sem a pessoa ver.
  const escolhidos = achados.filter((i) => marcados.has(i.id)), todos = !!achados.length && escolhidos.length === achados.length;
  const marcar = (ids: string[], sim: boolean) => setMarcados((m) => { const n = new Set(m); for (const x of ids) if (sim) n.add(x); else n.delete(x); return n; });
  return <section className="cartela lixeira"><div className="lupa"><Search size={16} aria-hidden /><input type="search" aria-label="Buscar na lixeira" placeholder="Buscar paciente, tipo ou data" value={termo} onChange={(e) => setTermo(e.target.value)} /></div>
    <p className="suave"><b>{quantos(itens.length)} na lixeira.</b> Cada item sai de vez 30 dias depois de excluído.{itens.some((i) => i.clinico) && ` Registro clínico não sai sozinho${nutri ? ": só quando você excluir" : ""}.`}</p>
    {nutri && <div className="lixeira-barra">
      <label className="marcar"><input type="checkbox" checked={todos} disabled={!achados.length} ref={(x) => { if (x) x.indeterminate = !!escolhidos.length && !todos; }} onChange={(e) => marcar(achados.map((i) => i.id), e.target.checked)} />{escolhidos.length ? `${escolhidos.length} de ${achados.length}` : "Selecionar tudo"}</label>
      <button type="button" className="botao discreto" disabled={!escolhidos.length} onClick={() => setSaindo(escolhidos)}><Trash2 size={16} aria-hidden />Excluir selecionados</button>
      <button type="button" className="botao" disabled={itens.every((i) => i.uso)} onClick={() => setSaindo(itens)}>Esvaziar lixeira</button></div>}
    {grupos.map((g) => <section key={g}><h2 className="reservado">{g}</h2><ul className="limpo">{achados.filter((i) => i.dono === g).map((i) => { const I = ICONE[i.icone] ?? Trash2; return <li key={i.id}>
      {nutri && <label className="marcar"><input type="checkbox" aria-label={`Selecionar ${i.titulo}`} checked={marcados.has(i.id)} onChange={(e) => marcar([i.id], e.target.checked)} /></label>}
      <span className="selo" aria-hidden><I size={16} /></span><div><b className="reservado">{i.titulo}</b><p className="suave pequeno">{i.rotulo}, em {i.em}, {prazo(i)}</p></div>
      <Formulario acao={restaurar} botao="Restaurar" icone={<ArchiveRestore size={16} aria-hidden />} tipo="discreto"><input type="hidden" name="tabela" value={i.tabela} /><input type="hidden" name="id" value={i.id} /></Formulario>
      {nutri && <button type="button" className="icone" aria-label={`Excluir de vez: ${i.titulo}`} title={i.uso ? "Em uso: não pode sair" : "Excluir de vez"} disabled={i.uso} onClick={() => setSaindo([i])}><Trash2 size={16} aria-hidden /></button>}</li>; })}</ul></section>)}
    {!achados.length && <p className="vazio">Nada com essa busca.</p>}{janela}</section>;
}
function Confirmar({ itens, tudo, fechar, pronto }: { itens: Item[]; tudo: boolean; fechar: () => void; pronto: () => void }) {
  const saem = itens.filter((i) => !i.uso).length, clinicos = itens.filter((i) => i.clinico).length, paciente = itens.some((i) => i.tabela === "paciente" && i.clinico);
  return <Janela titulo={tudo ? "Esvaziar a lixeira?" : itens.length === 1 ? "Excluir de vez?" : `Excluir ${quantos(itens.length)} de vez?`} sobre="Lixeira" icone={<Trash2 size={20} />} fechar={fechar}>
    {!!saem && <p>{itens.length === 1 ? <><b className="reservado">{itens[0]!.titulo}</b> sai</> : saem === 1 ? "1 item sai" : `${saem} itens saem`} do app agora e não dá para desfazer.</p>}
    {itens.some((i) => i.uso) && <p className="aviso">O que ainda está em uso num plano, numa receita ou por um paciente vai continuar na lixeira.</p>}
    <Formulario acao={apagarDeVez} botao="Excluir de vez" semRascunho aoConcluir={pronto}>
      <input type="hidden" name="itens" value={JSON.stringify(itens.map((i) => ({ tabela: i.tabela, id: i.id })))} />
      {!!clinicos && <><p className="aviso">{clinicos === 1 ? "1 item é registro clínico." : `${clinicos} itens são registro clínico.`} A lei pede guardar o prontuário por 20 anos depois do último registro.{paciente && " Com o paciente, sai a ficha inteira: consultas, planos, exames, fotos e documentos. O que ele já pagou continua no financeiro, sem o nome."}</p>
        <label className="marcar"><input type="checkbox" required />Entendo e quero excluir mesmo assim.</label></>}
    </Formulario></Janela>;
}
