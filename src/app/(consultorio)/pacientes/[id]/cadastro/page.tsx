import { notFound } from "next/navigation";
import { cpfBR, dataBR, diaCurto, telefoneBR } from "@/comum";
import { Cabeca } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { BotaoJanela } from "@/componentes/Janela";
import { LinhaCampo } from "@/componentes/LinhaCampo";
import { LinksPaciente, Notas } from "@/componentes/PainelFicha";
import { arquivarPaciente, excluirPaciente, registrarTermo, revogarTermo, salvarPermissoes } from "@/servidor/acoes";
import { salvarTags } from "@/servidor/acoes-gestao";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";

export const metadata = { title: "Dados cadastrais" };
const TERMOS: Record<string, string> = { teleconsulta: "Teleconsulta", gravacao_presencial: "Gravação presencial", gravacao_online: "Gravação online", uso_de_ia: "Uso de inteligência artificial" };
const SEXO: Record<string, string> = { feminino: "Feminino", masculino: "Masculino" };
type Termo = { id: string; tipo: string; meio: string; responsavel_nome: string | null; aceito_em: Date };

export default async function Cadastro({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { p, pode, nutri, clinica, le } = await ficha(id);
  if (!pode("cadastro")) notFound();
  const d = await dados(async (tx) => ({
    // CPF e endereço são lidos só aqui: a estagiária nunca recebe esta página.
    doc: (await tx.query<{ cpf: string | null; endereco: string | null }>("select cpf, endereco from app.paciente where id = $1", [id])).rows[0]!,
    termos: (await tx.query<Termo>("select id, tipo, meio, responsavel_nome, aceito_em from app.termo_aceite where paciente_id = $1 and revogado_em is null order by aceito_em desc", [id])).rows,
  }));
  return (
    <>
      <Cabeca sobre="Dados cadastrais" titulo={p.nome} voltar={le ? undefined : [`/pacientes/${id}`, "Voltar para a ficha"]} />
      <div className="com-painel"><div className="pilha">
        <section className="cartela"><h2>Contato</h2>
          <LinhaCampo id={id} campo="telefone" rotulo="Telefone" tipo="tel" valor={p.telefone ? telefoneBR(p.telefone) : null} max={30} />
          <LinhaCampo id={id} campo="email" rotulo="E-mail" tipo="email" valor={p.email} max={254} /></section>
        <section className="cartela"><h2>Pessoal</h2>
          <LinhaCampo id={id} campo="nome" rotulo="Nome completo" valor={p.nome} max={120} />
          <LinhaCampo id={id} campo="como_chamar" rotulo="Como chamar" valor={p.como_chamar} max={60} ajuda="Usado nas mensagens." />
          <LinhaCampo id={id} campo="nascimento" rotulo="Nascimento" tipo="date" valor={p.nascimento} mostrar={p.nascimento ? dataBR(p.nascimento) : undefined} falta="Informar" />
          <LinhaCampo id={id} campo="sexo" rotulo="Sexo" valor={p.sexo} mostrar={p.sexo ? SEXO[p.sexo] : undefined} opcoes={[["", "Não informado"], ...Object.entries(SEXO)] as [string, string][]} ajuda="Usado nas fórmulas de cálculo." falta="Informar" /></section>
        <section className="cartela"><h2>Documento e endereço</h2>
          <LinhaCampo id={id} campo="cpf" rotulo="CPF" valor={d.doc.cpf ? cpfBR(d.doc.cpf) : null} max={14} ajuda="Para recibo e contrato." />
          <LinhaCampo id={id} campo="endereco" rotulo="Endereço" valor={d.doc.endereco} max={300} /></section>
        <section className="cartela"><h2>Anotação administrativa</h2>
          <LinhaCampo id={id} campo="anotacao_administrativa" rotulo="Anotação" tipo="longo" valor={p.anotacao_administrativa} max={1000} ajuda="A secretária lê. Não escreva dado de saúde." /></section>
        <section className="cartela"><h2>Autorizações</h2><Formulario acao={salvarPermissoes} botao="Salvar autorizações" tipo="discreto" className="campos"><input type="hidden" name="id" value={id} />
          <label className="marcar"><input type="checkbox" name="aceita_whatsapp" defaultChecked={p.aceita_whatsapp} /><span>Autoriza contato por WhatsApp</span></label>
          <label className="marcar"><input type="checkbox" name="aceita_email" defaultChecked={p.aceita_email} /><span>Autoriza lembretes por e-mail</span></label>
          <label className="marcar"><input type="checkbox" name="recusa_estagiaria" defaultChecked={p.recusa_estagiaria} /><span>Não quer participação de estagiária<small>A estagiária deixa de ver esta ficha, a não ser que a nutricionista abra em Equipe.</small></span></label></Formulario></section>
      </div>
      <aside className="pilha">
        {nutri && <Notas paciente={id} nutri />}
        <section className="cartela"><h2>Etiquetas</h2><Formulario acao={salvarTags} botao="Salvar etiquetas" tipo="discreto" className="campos"><input type="hidden" name="paciente" value={id} />
          <label className="campo"><span className="armadilha">Etiquetas, separadas por vírgula</span><input name="tags" maxLength={600} defaultValue={p.tags.join(", ")} placeholder="Separadas por vírgula" /><small>A secretária também vê. Não use diagnóstico como etiqueta.</small></label></Formulario></section>
        <section className="cartela" id="termos"><div className="linha titulo"><h2>Termos aceitos</h2><BotaoJanela botao="Registrar aceite" classe="botao discreto" sobre="Termos" titulo="Registrar aceite"><Formulario acao={registrarTermo} botao="Registrar aceite" className="campos"><input type="hidden" name="paciente" value={id} />
            <label className="campo">Termo<select name="tipo">{Object.entries(TERMOS).map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
            <label className="campo">Como aceitou<select name="meio"><option value="assinado">Documento assinado</option><option value="verbal">Verbalmente</option></select></label>
            <label className="campo">Responsável<input name="responsavel" maxLength={120} /><small>Obrigatório para menor de 16 anos.</small></label></Formulario></BotaoJanela></div>
          {d.termos.length ? <ul className="lista">{d.termos.map((t) => <li key={t.id} className="linha"><div><span className="nome">{TERMOS[t.tipo]}</span><p className="suave pequeno">{t.meio === "assinado" ? "Assinado" : "Aceite verbal"} em {diaCurto(t.aceito_em)}{t.responsavel_nome && `, por ${t.responsavel_nome}`}</p></div>
            <Formulario acao={revogarTermo} botao="Revogar" tipo="discreto" confirmar="Revogar aceite"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="paciente" value={id} /></Formulario></li>)}</ul> : <p className="vazio">Nenhum termo registrado.</p>}</section>
        {clinica && !p.arquivado_em && <LinksPaciente p={p} nutri={nutri} pre />}
        <section className="cartela"><h2>{p.arquivado_em ? "Paciente arquivado" : "Arquivar"}</h2><p className="suave">{p.arquivado_em ? "Reative para voltar à lista." : "Sai da lista de ativos. Nada é apagado."}</p>
          <div className="acoes"><Formulario acao={arquivarPaciente} botao={p.arquivado_em ? "Reativar paciente" : "Arquivar paciente"} tipo="discreto" confirmar={p.arquivado_em ? undefined : "Confirmar arquivamento"}><input type="hidden" name="id" value={id} /><input type="hidden" name="arquivar" value={p.arquivado_em ? "nao" : "sim"} /></Formulario>
            {nutri && !p.excluido_em && <Formulario acao={excluirPaciente} botao="Excluir paciente" tipo="discreto" confirmar="Confirmar: vai para a Lixeira"><input type="hidden" name="id" value={id} /></Formulario>}
            {nutri && <form method="post" action="/api/exportar"><input type="hidden" name="paciente" value={id} /><button className="botao discreto">Baixar ficha completa</button></form>}</div>
          {nutri && <p className="suave pequeno">A ficha completa leva os dados e os anexos para entregar à pessoa, quando ela pedir.</p>}</section>
      </aside></div>
    </>
  );
}
