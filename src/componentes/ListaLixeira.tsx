"use client";
import { ArchiveRestore, BookOpen, Calculator, CreditCard, FileText, FlaskConical, Layers, MessageSquare, NotebookPen, Paperclip, Pill, Salad, Scale, Search, StickyNote, Trash2, UserRound, Utensils, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { apagarDeVez, restaurar } from "@/servidor/acoes-lixeira";
import { Vazia } from "./Cabeca";
import { Formulario } from "./Formulario";
const ICONE: Record<string, LucideIcon> = { paciente: UserRound, plano: Utensils, avaliacao: Scale, formulario: NotebookPen, coleta: FlaskConical, calculo: Calculator, conduta: Pill, nota: StickyNote, arquivo: Paperclip, conversa: MessageSquare, modelo: BookOpen, receita: Utensils, alimento: Salad, grupo: Layers, programa: CreditCard, relatorio: FileText };
type Item = { tabela: string; id: string; titulo: string; dono: string; rotulo: string; icone: string; apaga: boolean; em: string };
const limpo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export function ListaLixeira({ itens }: { itens: Item[] }) {
  const [termo, setTermo] = useState("");
  if (!itens.length) return <section className="cartela"><Vazia icone={<Trash2 size={24} />} titulo="Lixeira vazia">Quando você excluir algo, ele aparece aqui para ser restaurado.</Vazia></section>;
  const achados = itens.filter((i) => limpo(`${i.titulo} ${i.dono} ${i.rotulo} ${i.em}`).includes(limpo(termo.trim()))), grupos = [...new Set(achados.map((i) => i.dono))];
  return <section className="cartela lixeira"><div className="lupa"><Search size={16} aria-hidden /><input type="search" aria-label="Buscar na lixeira" placeholder="Buscar paciente, tipo ou data" value={termo} onChange={(e) => setTermo(e.target.value)} /></div>
    <p className="suave"><b>{itens.length === 1 ? "1 item na lixeira." : `${itens.length} itens na lixeira.`}</b> Registro clínico fica guardado sem prazo.{itens.some((i) => i.apaga) && " Notas, arquivos e fichas sem nenhum registro podem ser apagados de vez."}</p>
    {grupos.map((g) => <section key={g}><h2 className="reservado">{g}</h2><ul className="limpo">{achados.filter((i) => i.dono === g).map((i) => { const I = ICONE[i.icone] ?? Trash2; return <li key={i.id}><span className="selo" aria-hidden><I size={16} /></span><div><b className="reservado">{i.titulo}</b><p className="suave pequeno">{i.rotulo}, em {i.em}</p></div>
      <Formulario acao={restaurar} botao="Restaurar" icone={<ArchiveRestore size={16} aria-hidden />} tipo="discreto"><input type="hidden" name="tabela" value={i.tabela} /><input type="hidden" name="id" value={i.id} /></Formulario>
      {i.apaga && <Formulario acao={apagarDeVez} botao="Apagar" tipo="discreto" confirmar="Apagar de vez"><input type="hidden" name="tabela" value={i.tabela} /><input type="hidden" name="id" value={i.id} /></Formulario>}</li>; })}</ul></section>)}
    {!achados.length && <p className="vazio">Nada com essa busca.</p>}</section>;
}
