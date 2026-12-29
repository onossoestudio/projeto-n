import { Cabeca } from "@/componentes/Cabeca";
import { dataBR, diaCurto, hora } from "@/comum";
import { Formulario } from "@/componentes/Formulario";
import { apagarAudio, resumirConsulta, salvarTranscricao, transcrever } from "@/servidor/acoes-ia";
import { ficha } from "@/servidor/ficha";
import { dados } from "@/servidor/contexto";
import { nomeDoMotor } from "@/servidor/ia";
import { transcricaoLigada } from "@/servidor/transcricao";
import { item } from "@/servidor/item";
import { notFound } from "next/navigation";
export const metadata = { title: "Gravação" };
export const maxDuration = 300;
type L = { criado_em: Date; arquivo_id: string | null; transcricao: string; transcrita_por: string | null; apagar_audio_em: string };
export default async function P({ params }: { params: Promise<{ id: string; item: string }> }) {
  const { id, item: i } = await params;
  const { p, nutri } = await ficha(id);
  if (!nutri) notFound();
  const motor = await dados(nomeDoMotor);
  const g = await item<L>("gravacao", id, i, "criado_em, arquivo_id, transcricao, transcrita_por, apagar_audio_em::text"), Id = <input type="hidden" name="id" value={i} />;
  return <><Cabeca sobre={`Gravação de ${diaCurto(g.criado_em)}, ${hora(g.criado_em)}`} titulo={p.nome} voltar={[`/pacientes/${id}/gravacoes`, "Voltar para as gravações"]} />
    <div className="pilha"><section className="cartela"><h2>Áudio</h2>
      {g.arquivo_id ? <><audio controls preload="metadata" src={`/api/arquivos/${g.arquivo_id}`} /><p className="suave">O áudio será apagado em {dataBR(g.apagar_audio_em)}.</p><Formulario acao={apagarAudio} botao="Apagar áudio agora" tipo="discreto" confirmar="Apagar de vez">{Id}</Formulario></> : <p className="suave">O áudio já foi apagado.</p>}</section>
    <section className="cartela"><h2>Texto da consulta</h2>
      {g.transcrita_por === "simulador" && <p className="aviso">Este texto é um exemplo do app. O áudio não foi transcrito. Apague antes de escrever o texto real.</p>}
      {g.transcrita_por === "servico" && <p className="suave">Transcrito automaticamente. Confira nomes, números e medidas com o áudio.</p>}
      {!g.transcricao && <>{transcricaoLigada()
        ? g.arquivo_id && <><p className="suave">O áudio vai para o {transcricaoLigada()} e volta em texto. Leva até alguns minutos.</p><Formulario acao={transcrever} botao="Transcrever áudio">{Id}</Formulario></>
        : <><p className="suave">A transcrição automática espera a chave do serviço. Por enquanto, cole o texto aqui ou crie um exemplo para testar o resumo.</p><Formulario acao={transcrever} botao="Criar texto de exemplo" tipo="discreto">{Id}</Formulario></>}</>}
      <Formulario key={g.transcrita_por} acao={salvarTranscricao} botao="Salvar texto" className="campos">{Id}<label className="campo">Texto<textarea name="texto" rows={14} maxLength={400000} defaultValue={g.transcricao} /></label></Formulario></section>
    {g.transcricao && <section className="cartela"><h2>Resumo para o prontuário</h2><p className="suave">Cria um rascunho separado em dito, medido, hipótese e conduta. Só vale depois que você revisar.{!motor && " Sem chave de IA, o rascunho é de teste."}</p><Formulario acao={resumirConsulta} botao="Criar rascunho">{Id}</Formulario></section>}</div></>;
}
