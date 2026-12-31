import { permite } from "@/nucleo/equipe";
import { BookOpen } from "lucide-react";
import { notFound } from "next/navigation";
import { AcaoItem } from "@/componentes/AcaoItem";
import { Cabeca, Cartao, Fila, Mais, Vazia } from "@/componentes/Cabeca";
import { FaltaFinalizar } from "@/componentes/FaltaFinalizar";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { Prontos } from "@/componentes/Prontos";
import { CRIAVEIS, TIPO_MODELO, type TipoModelo } from "@/nucleo/biblioteca";
import { LICENCIADOS } from "@/nucleo/licenciados";
import { novoModelo, receberLicenciado } from "@/servidor/acoes-documento";
import { dados } from "@/servidor/contexto";
export const metadata = { title: "Biblioteca" };
const CARA: Partial<Record<TipoModelo, [titulo: string, nota: string]>> = {
  plano: ["Planos prontos", "Escolha um deles em Novo plano, na ficha. Para guardar o seu, abra um plano e use Guardar como modelo."],
  refeicao: ["Refeições", "Use dentro de um plano, em Adicionar. Para guardar a sua, abra as opções da refeição no plano."],
  orientacao: ["Orientações", "Na ficha, em Orientações, toque em Usar modelo."],
  suplemento: ["Suplementação", "Suplementos, manipulados e fitoterápicos. Na ficha, em Suplementação, toque em Usar modelo e defina a dose."],
  pedido_exames: ["Listas de exames", "Na ficha, em Documentos, a lista vira um pedido de exames."],
  documento: ["Documentos", "Na ficha, em Documentos, comece por um destes textos."],
  mensagem: ["Mensagens", "Na ficha, em Dados cadastrais, toque em Mensagens prontas."],
  anamnese: ["Anamneses", "Na ficha, em Anamnese, escolha o roteiro."],
  pre_consulta: ["Pré-consulta", "Envie por link pela ficha ou pela aba Pré-consulta."],
  questionario: ["Questionários", "PHQ-9, GAD-7 e IPAQ têm o texto oficial. Não mude as perguntas deles: elas perdem a validade. São triagem, não diagnóstico."],
};
export default async function P({ params }: { params: Promise<{ tipo: string }> }) {
  const t = (await params).tipo as TipoModelo, cara = Object.hasOwn(CARA, t) ? CARA[t] : undefined;
  if (!cara) notFound();
  const tipos: TipoModelo[] = t === "suplemento" ? ["suplemento", "manipulado", "fitoterapico"] : [t];
  const d = await dados(async (tx, q) => !permite(q, "biblioteca") && t !== "mensagem" ? null : { nutri: q.funcao === "nutricionista", ms: (await tx.query<{ id: string; tipo: TipoModelo; nome: string; perfil: string | null }>("select id, tipo, nome, perfil from app.modelo where tipo = any($1) and arquivado_em is null order by nome", [tipos])).rows });
  if (!d) notFound();
  const { nutri, ms } = d, faltam = LICENCIADOS.filter((l) => !ms.some((m) => m.nome === l.nome)), criaveis = CRIAVEIS.filter((x) => (tipos as string[]).includes(x));
  const novo = (classe: string) => nutri && criaveis.length > 0 && <BotaoJanela botao={<>{Mais}Novo modelo</>} classe={classe} sobre={cara[0]} titulo="Novo modelo"><Formulario acao={novoModelo} botao="Criar modelo" className="campos">{criaveis.length > 1 ? <label className="campo">Tipo<select name="tipo">{criaveis.map((x) => <option key={x} value={x}>{TIPO_MODELO[x]}</option>)}</select></label> : <input type="hidden" name="tipo" value={t} />}<label className="campo">Nome<input name="nome" required minLength={2} maxLength={120} autoFocus data-foco /></label></Formulario></BotaoJanela>;
  return <>
    <Cabeca interna titulo={cara[0]} nota={cara[1]}>{nutri && ms.length > 0 && <Prontos o={t} />}</Cabeca>
    {ms.length ? <Fila novo={novo("") || undefined}>{ms.map((m) => <Cartao key={m.id} href={`/biblioteca/modelos/${m.id}`} titulo={m.nome} sobre={m.tipo !== t ? TIPO_MODELO[m.tipo] : m.perfil ?? undefined} acao={nutri && <AcaoItem fazer={{ que: "arquivar", tabela: "modelo", id: m.id }} botao="Excluir" confirmar="Mover para a lixeira" />} />)}</Fila>
      : <section className="cartela"><Vazia icone={<BookOpen size={24} />} titulo="Nada aqui ainda" acoes={nutri && <>{novo("botao")}<Prontos o={t} /></>}>{nutri ? "Traga os prontos e mude o que quiser, ou crie o seu." : "A nutricionista ainda não guardou nada aqui."}</Vazia></section>}
    {t === "questionario" && nutri && faltam.length > 0 && <section className="bloco" id="com-licenca"><h2>Questionários com licença</h2><FaltaFinalizar>Estes textos têm dono e só entram com autorização. Quando ela chegar, cole o texto oficial aqui: a pontuação já está pronta.</FaltaFinalizar>
        <ul className="lista">{faltam.map((l) => <li key={l.chave} className="linha"><div><span className="nome">{l.nome}</span><p className="suave">{l.perfil}</p></div><BotaoJanela botao="Ver como liberar" classe="botao discreto" sobre="Questionário com licença" titulo={l.nome}>
          <p>Direitos de {l.dono}. {l.pedir}</p><p><a href={l.onde} target="_blank" rel="noreferrer">Abrir a página do pedido</a></p>
          <Formulario acao={receberLicenciado} botao="Guardar na biblioteca" className="campos"><input type="hidden" name="chave" value={l.chave} />
            <label className="campo">Texto oficial em português<textarea name="texto" rows={10} required maxLength={30000} /><small>Uma pergunta por linha, {l.itens} no total. Embaixo dela, as opções, uma por linha e começando com hífen{l.chave !== "bristol" && ", com os pontos no fim entre parênteses"}. Se as opções forem as mesmas em todas, escreva só uma vez, antes da primeira pergunta. {l.dica}</small></label>
            <label className="campo">Autorização<input name="licenca" required maxLength={300} placeholder="Número, data ou e-mail da resposta" /></label>
            <label className="marcar"><input type="checkbox" name="confirmo" required /><span>Tenho autorização do titular para usar este questionário neste sistema</span></label></Formulario></BotaoJanela></li>)}</ul></section>}</>;
}
