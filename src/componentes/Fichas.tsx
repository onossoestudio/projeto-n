"use client";
import { PontoDeVolta, useRetomar } from "./Rascunhos";
import { Telefone } from "./Telefone";
import { Archive, ArchiveRestore, Pencil, Search, Trash2, Upload, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { dataBR, idadeTexto, iniciaisDe, telefoneBR } from "@/comum";
import { arquivarPaciente, excluirPaciente, salvarPaciente } from "@/servidor/acoes";
import { Vazia } from "./Cabeca";
import { NovoPaciente } from "./Carteira";
import { Formulario } from "./Formulario";
import { Janela } from "./Janela";

export type NaLista = { id: string; nome: string; idade: number | null; tags: string[]; ultima: string | null; proxima: string | null; arquivado: boolean; telefone: string | null;
  /** Só vai para quem cuida do cadastro. */
  dados: { como_chamar: string | null; nascimento: string | null; sexo: string | null; email: string | null; anotacao_administrativa: string | null; aceita_whatsapp: boolean; recusa_estagiaria: boolean } | null };
type Fazer = { o: "alterar" | "arquivar" | "excluir"; p: NaLista };
const limpo = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Aba Pacientes: achar, cadastrar, alterar, arquivar e excluir no mesmo lugar. */
export function Fichas({ lista, pode, exclui, contato, busca, arquivados, novo }: { lista: NaLista[]; pode: boolean; exclui: boolean; contato: boolean; busca: string; arquivados: boolean; novo: boolean }) {
  const [termo, setTermo] = useState(busca), [guardados, setGuardados] = useState(arquivados), [fazer, setFazer] = useState<Fazer | null>(null);
  const t = limpo(termo), numeros = t.replace(/\D/g, ""), fechar = () => setFazer(null);
  const achados = lista.filter((p) => p.arquivado === guardados && (!t || limpo(`${p.nome} ${p.dados?.como_chamar ?? ""} ${p.tags.join(" ")}`).includes(t) || (numeros.length > 3 && !!p.telefone?.includes(numeros))));
  useRetomar("ficha", (e) => { const p = lista.find((x) => x.id === e && x.dados); if (p && pode) setFazer({ o: "alterar", p }); });
  const quantos = (a: boolean) => lista.filter((p) => p.arquivado === a).length;
  return <section className="cartela fichas" aria-label="Pacientes">
    <div className="ferramentas"><label className="lupa"><Search size={16} aria-hidden /><input type="search" placeholder={contato ? "Nome, etiqueta ou telefone" : "Nome ou etiqueta"} aria-label="Buscar paciente" value={termo} onChange={(e) => setTermo(e.target.value)} /></label>
      {pode && <><Link className="botao discreto" href="/pacientes/importar"><Upload size={16} aria-hidden />Importar</Link><NovoPaciente botao="Cadastrar paciente" inicial={novo} /></>}</div>
    <div className="abas" role="group" aria-label="Lista">{([[false, "Ativos"], [true, "Arquivados"]] as const).map(([a, n]) => <button type="button" key={n} aria-pressed={guardados === a} onClick={() => setGuardados(a)}>{n}<span className="conta-aba">{quantos(a)}</span></button>)}</div>
    {achados.length ? <ul className="limpo">{achados.map((p) => <li key={p.id}>
      <Link href={`/pacientes/${p.id}`}><span className="iniciais" aria-hidden>{iniciaisDe(p.nome)}</span><span><b className="reservado">{p.nome}</b><small>{idadeTexto(p)}{p.tags.length > 0 && `. ${p.tags.join(", ")}`}</small></span>
        {contato && <small className="some numero reservado">{p.telefone ? telefoneBR(p.telefone) : "Sem telefone"}</small>}<small className="some">{p.proxima ? `Próxima em ${dataBR(p.proxima)}` : p.ultima ? `Última em ${dataBR(p.ultima)}` : "Sem consulta"}</small></Link>
      {pode && <span className="ficha-acoes">
        <button type="button" className="icone" title="Alterar" aria-label={`Alterar ${p.nome}`} onClick={() => setFazer({ o: "alterar", p })}><Pencil size={16} aria-hidden /></button>
        <button type="button" className="icone" title={p.arquivado ? "Reativar" : "Arquivar"} aria-label={`${p.arquivado ? "Reativar" : "Arquivar"} ${p.nome}`} onClick={() => setFazer({ o: "arquivar", p })}>{p.arquivado ? <ArchiveRestore size={16} aria-hidden /> : <Archive size={16} aria-hidden />}</button>
        {exclui && <button type="button" className="icone" title="Excluir" aria-label={`Excluir ${p.nome}`} onClick={() => setFazer({ o: "excluir", p })}><Trash2 size={16} aria-hidden /></button>}</span>}</li>)}</ul>
      : <Vazia icone={<UserRound size={24} />} titulo={t ? "Ninguém encontrado" : guardados ? "Nenhum arquivado" : "Comece pelos pacientes"}>{t ? "Tente outro nome ou etiqueta." : guardados ? "Quem você arquivar fica guardado aqui." : "Cadastre a primeira pessoa ou importe sua lista."}</Vazia>}
    {lista.length >= 2000 && <p className="suave pequeno">Mostrando os primeiros 2.000. Use a busca do topo para achar os outros.</p>}
    {fazer?.o === "alterar" && <PontoDeVolta chave="ficha" estado={fazer.p.id}><Janela fechar={fechar} sobre="Cadastro" titulo="Alterar paciente" icone={<Pencil size={20} />}><Alterar p={fazer.p} /></Janela></PontoDeVolta>}
    {fazer?.o === "arquivar" && <Janela fechar={fechar} sobre={fazer.p.nome} titulo={fazer.p.arquivado ? "Reativar paciente?" : "Arquivar paciente?"} icone={fazer.p.arquivado ? <ArchiveRestore size={20} /> : <Archive size={20} />}>
      <Formulario acao={arquivarPaciente} botao={fazer.p.arquivado ? "Reativar" : "Arquivar"} className="campos"><input type="hidden" name="id" value={fazer.p.id} /><input type="hidden" name="arquivar" value={fazer.p.arquivado ? "nao" : "sim"} />
        <p>{fazer.p.arquivado ? "Volta para a lista de ativos, com tudo o que já tinha." : "Sai da lista de ativos e dos lembretes. A ficha continua guardada em Arquivados."}</p></Formulario></Janela>}
    {fazer?.o === "excluir" && <Janela fechar={fechar} sobre={fazer.p.nome} titulo="Excluir paciente?" icone={<Trash2 size={20} />}>
      <Formulario acao={excluirPaciente} botao="Excluir" className="campos"><input type="hidden" name="id" value={fazer.p.id} />
        <p>A ficha vai para a Lixeira, e você pode restaurar quando quiser. O acesso ao aplicativo do paciente é encerrado agora: ao restaurar, convide de novo.</p>
        <p className="suave">Pagamentos e consultas continuam nos relatórios. Para quem só parou de vir, prefira arquivar.</p></Formulario></Janela>}
  </section>;
}
function Alterar({ p }: { p: NaLista }) {
  const d = p.dados!;
  return <Formulario acao={salvarPaciente} botao="Salvar" className="campos"><input type="hidden" name="id" value={p.id} />
    <label className="campo">Nome completo<input name="nome" required minLength={2} maxLength={120} defaultValue={p.nome} data-foco /></label>
    <label className="campo">Como chamar<input name="como_chamar" maxLength={60} defaultValue={d.como_chamar ?? ""} /></label>
    <div className="par"><label className="campo">Nascimento<input name="nascimento" type="date" min="1900-01-02" defaultValue={d.nascimento ?? ""} /></label><label className="campo">Sexo<select name="sexo" defaultValue={d.sexo ?? ""}><option value="">Não informado</option><option value="feminino">Feminino</option><option value="masculino">Masculino</option></select></label></div>
    <div className="par"><label className="campo">Telefone<Telefone name="telefone" defaultValue={p.telefone ? telefoneBR(p.telefone) : ""} /></label><label className="campo">E-mail<input name="email" type="email" maxLength={254} defaultValue={d.email ?? ""} /></label></div>
    <label className="campo">Anotação administrativa<textarea name="anotacao_administrativa" rows={2} maxLength={2000} defaultValue={d.anotacao_administrativa ?? ""} /><small>A secretária lê. Não escreva dado de saúde.</small></label>
    <label className="marcar"><input type="checkbox" name="aceita_whatsapp" defaultChecked={d.aceita_whatsapp} /><span>Autoriza contato por WhatsApp</span></label>
    <label className="marcar"><input type="checkbox" name="recusa_estagiaria" defaultChecked={d.recusa_estagiaria} /><span>Não quer participação de estagiária</span></label>
    <Link href={`/pacientes/${p.id}/cadastro`}>CPF, endereço, etiquetas e termos</Link></Formulario>;
}
