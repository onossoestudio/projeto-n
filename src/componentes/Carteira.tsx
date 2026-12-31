"use client";
import { Telefone } from "./Telefone";
import { Archive, ArchiveRestore, Check, ChevronRight, ListChecks, Search, Tag, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { dataBR, idadeTexto, iniciaisDe } from "@/comum";
import { mudarVarios, salvarPaciente } from "@/servidor/acoes";
import { Formulario } from "./Formulario";
import { BotaoJanela, Suspenso } from "./Janela";

export type NaCarteira = { id: string; nome: string; idade: number | null; tags: string[]; proxima: string | null; ultima: string | null; arquivado: boolean };
export type PreConsulta = { chave: string; nome: string; nota: string; href: string };
/** Cartão de pacientes do Início: busca, etiquetas, cadastro e as três abas. */
export function Carteira({ lista, pre, podeCadastrar, verPre, configurar }: { lista: NaCarteira[]; pre: PreConsulta[]; podeCadastrar: boolean; verPre: boolean; configurar: boolean }) {
  const [termo, setTermo] = useState(""), [tag, setTag] = useState(""), [aba, setAba] = useState<"ativos" | "pre" | "arquivados">("ativos"), [marcados, setMarcados] = useState<Set<string> | null>(null);
  const limpo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), tags = [...new Set(lista.flatMap((p) => p.tags))].sort((a, b) => a.localeCompare(b, "pt"));
  const achados = lista.filter((p) => p.arquivado === (aba === "arquivados") && limpo(p.nome).includes(limpo(termo)) && (!tag || p.tags.includes(tag)));
  const ativos = lista.filter((p) => !p.arquivado).length;
  const visto = achados.map((p) => p.id), escolhidos = marcados ? visto.filter((i) => marcados.has(i)) : [], todos = visto.length > 0 && escolhidos.length === visto.length;
  const virar = (i: string) => setMarcados((m) => { const n = new Set(m); if (!n.delete(i)) n.add(i); return n; });
  const campos = escolhidos.map((i) => <input key={i} type="hidden" name="id" value={i} />), pronto = () => setMarcados(null);
  return <section className="cartela carteira" aria-label="Pacientes">
    <div className="ferramentas"><label className="lupa"><Search size={16} aria-hidden /><input type="search" placeholder="Buscar paciente" aria-label="Buscar paciente" value={termo} onChange={(e) => setTermo(e.target.value)} /></label>
      <Suspenso rotulo="Filtrar por etiqueta" classe={tag ? "icone ligado" : "icone"} botao={<Tag size={16} aria-hidden />}><p className="sobre">Etiquetas</p>{tags.length ? <div className="menu">{["", ...tags].map((t) => <button type="button" data-fecha key={t} onClick={() => setTag(t)}>{t || "Todas"}{t === tag && <Check size={16} aria-hidden />}</button>)}</div> : <p className="suave pequeno">Crie etiquetas em Dados cadastrais, na ficha.</p>}</Suspenso>
      {podeCadastrar && lista.length > 1 && aba !== "pre" && <button type="button" className={marcados ? "icone ligado" : "icone"} aria-pressed={!!marcados} aria-label="Selecionar vários" title="Selecionar vários" onClick={() => setMarcados(marcados ? null : new Set())}><ListChecks size={16} aria-hidden /></button>}
      {podeCadastrar && <NovoPaciente />}</div>
    <div className="abas" role="group" aria-label="Lista">{([["ativos", "Ativos"], ["pre", "Pré-consulta"], ["arquivados", "Arquivados"]] as const).map(([k, n]) => (k !== "pre" || verPre) && <button type="button" key={k} aria-pressed={aba === k} onClick={() => { setAba(k); setMarcados(null); }}>{n}{k === "pre" && pre.length > 0 && <span className="conta-aba">{pre.length}</span>}</button>)}</div>
    {marcados && aba !== "pre" && <div className="faixa-selecao"><label className="marcar"><input type="checkbox" checked={todos} onChange={() => setMarcados(new Set(todos ? [] : visto))} /><span>{escolhidos.length ? `${escolhidos.length} ${escolhidos.length === 1 ? "selecionado" : "selecionados"}` : "Selecionar todos"}</span></label>
      <BotaoJanela botao={<Tag size={16} aria-hidden />} rotulo="Mudar etiqueta" classe="icone" travado={!escolhidos.length} titulo="Mudar etiqueta" sobre={`${escolhidos.length} ${escolhidos.length === 1 ? "paciente" : "pacientes"}`} icone={<Tag size={20} />}>
        <Formulario acao={mudarVarios} botao="Salvar etiqueta" className="campos" aoConcluir={pronto}>{campos}<label className="campo">Etiqueta<input name="etiqueta" required maxLength={40} list="etiquetas" autoFocus data-foco /><small>A secretária também vê. Não use diagnóstico como etiqueta.</small></label><datalist id="etiquetas">{tags.map((t) => <option key={t} value={t} />)}</datalist>
          <label className="campo">O que fazer<select name="que"><option value="por">Colocar em todos</option><option value="tirar">Tirar de todos</option></select></label></Formulario></BotaoJanela>
      <BotaoJanela botao={aba === "ativos" ? <Archive size={16} aria-hidden /> : <ArchiveRestore size={16} aria-hidden />} rotulo={aba === "ativos" ? "Arquivar" : "Reativar"} classe="icone" travado={!escolhidos.length} sobre="Pacientes" titulo={`${aba === "ativos" ? "Arquivar" : "Reativar"} ${escolhidos.length} ${escolhidos.length === 1 ? "paciente" : "pacientes"}?`}>
        <Formulario acao={mudarVarios} botao={aba === "ativos" ? "Arquivar" : "Reativar"} className="campos" aoConcluir={pronto}>{campos}<input type="hidden" name="que" value={aba === "ativos" ? "arquivar" : "reativar"} /><p>{aba === "ativos" ? "Saem da lista de ativos. Nada é apagado, e quem tem consulta marcada continua ativo." : "Voltam para a lista de ativos."}</p></Formulario></BotaoJanela>
      <button type="button" className="icone" aria-label="Sair da seleção" title="Sair da seleção" onClick={pronto}><X size={16} aria-hidden /></button></div>}
    {aba === "pre" ? pre.length ? <ul className="cartoes">{pre.map((p) => <li key={p.chave}><Link href={p.href}><span className="iniciais" aria-hidden>{iniciaisDe(p.nome)}</span><span><b className="reservado">{p.nome}</b><small>{p.nota}</small></span><ChevronRight size={16} aria-hidden /></Link></li>)}</ul>
      : <div className="vazia pequena"><h3>Ninguém na pré-consulta</h3><p>Pedidos de horário e respostas dos questionários aparecem aqui.</p>{configurar && <Link className="botao discreto" href="/pre-consulta">Configurar pré-consulta</Link>}</div>
      : achados.length ? <ul className="cartoes">{achados.map((p) => <li key={p.id}><LinhaPaciente id={p.id} marcado={marcados?.has(p.id)} virar={marcados ? virar : undefined}><span className="iniciais" aria-hidden>{iniciaisDe(p.nome)}</span><span><b className="reservado">{p.nome}</b><small>{p.proxima ? `Próxima em ${dataBR(p.proxima)}` : p.ultima ? `Última em ${dataBR(p.ultima)}` : idadeTexto(p)}{p.tags.length > 0 && `. ${p.tags.join(", ")}`}</small></span>{!marcados && <ChevronRight size={16} aria-hidden />}</LinhaPaciente></li>)}</ul>
      : <div className="vazia pequena"><h3>{termo || tag ? "Ninguém encontrado" : aba === "arquivados" ? "Nenhum arquivado" : "Comece pelos pacientes"}</h3><p>{termo || tag ? "Tente outro nome ou tire a etiqueta." : aba === "arquivados" ? "Quem você arquivar fica guardado aqui." : "Cadastre a primeira pessoa ou traga sua lista."}</p>{!termo && !tag && aba === "ativos" && podeCadastrar && <span className="acoes">{<Link className="botao discreto" href="/pacientes/importar">Importar dados</Link>}{configurar && <Link className="botao discreto" href="/ajustes/dados">Ver com pacientes fictícios</Link>}</span>}</div>}
    {aba === "ativos" && ativos >= 300 && <p className="suave pequeno">Mostrando os primeiros 300. <Link href="/pacientes">Ver todos</Link></p>}
  </section>;
}
/** A linha abre a ficha. Durante a seleção, marca e desmarca. */
function LinhaPaciente({ id, marcado = false, virar, children }: { id: string; marcado?: boolean; virar?: (id: string) => void; children: ReactNode }) {
  return virar ? <label className="linha-marcar"><input type="checkbox" checked={marcado} onChange={() => virar(id)} />{children}</label> : <Link href={`/pacientes/${id}`}>{children}</Link>;
}
export function NovoPaciente({ botao, inicial }: { botao?: string; inicial?: boolean }) {
  return <BotaoJanela inicial={inicial} botao={botao ? <><UserPlus size={16} aria-hidden />{botao}</> : <UserPlus size={16} aria-hidden />} rotulo={botao ? undefined : "Novo paciente"} classe={botao ? "botao" : "icone cheio"} titulo="Novo paciente" sobre="Cadastro" icone={<UserPlus size={20} />}>
    <Formulario acao={salvarPaciente} botao="Cadastrar" className="campos"><label className="campo">Nome completo<input name="nome" required minLength={2} maxLength={120} autoFocus data-foco /></label>
      <details><summary>Dados adicionais</summary><div className="campos"><div className="par"><label className="campo">Nascimento<input name="nascimento" type="date" min="1900-01-02" /></label><label className="campo">Sexo<select name="sexo" defaultValue=""><option value="">Não informado</option><option value="feminino">Feminino</option><option value="masculino">Masculino</option></select><small>Usado nas fórmulas de cálculo.</small></label></div>
        <div className="par"><label className="campo">Telefone<Telefone name="telefone" /></label><label className="campo">E-mail<input name="email" type="email" maxLength={254} /></label></div>
        <label className="marcar"><input type="checkbox" name="aceita_whatsapp" /><span>Autoriza contato por WhatsApp</span></label><label className="marcar"><input type="checkbox" name="recusa_estagiaria" /><span>Não quer participação de estagiária</span></label></div></details></Formulario></BotaoJanela>;
}
