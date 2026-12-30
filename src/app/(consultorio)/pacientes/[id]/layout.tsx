import { ArrowLeft, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { FUSO, TIPO, hora, idadeTexto, iniciaisDe } from "@/comum";
import { Iniciar, type DeHoje } from "@/componentes/Iniciar";
import { MenuFicha, type ItemMenu } from "@/componentes/MenuFicha";
import { dados } from "@/servidor/contexto";
import { cuidadoDe } from "@/servidor/cuidados";
import { ficha } from "@/servidor/ficha";

export default async function LayoutFicha({ params, children }: { params: Promise<{ id: string }>; children: ReactNode }) {
  const { id } = await params;
  const { p, funcao, pode, clinica, nutri, le, cuida } = await ficha(id);
  const d = await dados(async (tx) => {
    await tx.query("select app.registrar_leitura($1)", [id]);
    return {
      cuidado: cuida ? await cuidadoDe(tx, id) : null,
      hoje: nutri ? (await tx.query<{ id: string; inicio: Date; tipo: string; modalidade: string }>("select id, inicio, tipo, modalidade from app.consulta where paciente_id = $1 and situacao in ('agendada', 'confirmada') and (inicio at time zone $2)::date = (now() at time zone $2)::date order by inicio", [id, FUSO])).rows.map((c): DeHoje => ({ id: c.id, texto: `${hora(c.inicio)}, ${TIPO[c.tipo]!.toLowerCase()}`, online: c.modalidade === "online" })) : [],
      grava: nutri && (await tx.query<{ ok: boolean }>("select app.consentiu($1, 'gravacao_presencial') ok", [id])).rows[0]!.ok,
      anamnese: nutri && (await tx.query("select 1 from app.formulario where paciente_id = $1 and tipo = 'anamnese' and arquivado_em is null limit 1", [id])).rows.length > 0,
    };
  });
  // Só com o cadastro e a agenda, a ficha cabe em uma tela: não precisa de menu lateral.
  if (!le) return <div data-ficha>{children}</div>;
  const se = (ok: boolean, ...l: ItemMenu[]) => (ok ? l : []), fertil = p.sexo !== "masculino" && (p.idade ?? 20) >= 10 && (p.idade ?? 20) < 60;
  const grupos: [string, ItemMenu[]][] = [
    ["Cadastro", [...(clinica ? [] : [["", "Contato e agenda", "consultas"] as ItemMenu]), ...se(nutri || (!clinica && pode("cadastro")), ["cadastro", "Dados cadastrais"]), ...se(clinica, ["agenda", "Agenda"]), ...se(!clinica || pode("recebimentos"), ["programa", "Serviços e pagamentos"])]],
    ["Atendimento", [...se(clinica, ["", "Consultas", "consultas"], ["preparo", "Preparo da consulta", "prepara"]), ...se(pode("anamnese"), ["anamnese", "Anamnese"], ["questionarios", "Questionários"]), ...se(pode("prontuario"), ["prontuario", "Prontuário"]), ...se(nutri, ["gravacoes", "Gravações"]), ["linha", "Linha do tempo"], ...se(pode("assistente"), ["assistente", "Assistente"])]],
    ["Avaliação", [...se(pode("avaliacoes") && fertil, ["gestacao", "Gestação"]), ...se(pode("avaliacoes"), ["avaliacoes", "Avaliação física"], ["calculo", "Cálculo energético"]), ...se(pode("exames"), ["exames", "Exames"]), ...se(nutri, ["relatorio", "Relatório de evolução"])]],
    ["Plano", se(pode("planos"), ["planos", "Prescrição alimentar"], ["suplementacao", "Suplementação"], ["orientacoes", "Orientações"])],
    ["Aplicativo", [...se(nutri, ["conversa", "Chat"]), ...se(pode("diario"), ["diario", "Diário"], ["monitoramento", "Monitoramento"]), ...se(nutri, ["aplicativo", "Acesso e entregas"])]],
    ["Arquivos", [...se(pode("documentos"), ["documentos", "Documentos"]), ...se(clinica, ["arquivos", "Anexos e fotos"]), ...se(!clinica && (pode("avaliacoes") || pode("exames")), ["arquivos", "Fotos e laudos"])]],
  ];
  const alergias = d.cuidado?.alergias ?? [];
  return (
    <div className="ficha" data-ficha>
      <MenuFicha base={`/pacientes/${id}`} grupos={grupos.filter(([, l]) => l.length)}
        quem={{ iniciais: iniciaisDe(p.nome), nome: p.nome, nota: `${idadeTexto(p)}${p.arquivado_em ? ", arquivado" : ""}${p.demonstracao ? ", demonstração" : ""}` }}
        antes={<><Link className="voltar-lista" title="Voltar para os pacientes" href={funcao === "nutricionista" ? "/" : "/pacientes"}><ArrowLeft size={16} aria-hidden /><span>Pacientes</span></Link>{nutri && !p.arquivado_em && <Iniciar paciente={{ id, nome: p.nome }} hoje={d.hoje} podeGravar={d.grava} temAnamnese={d.anamnese} />}</>} />
      <div className="conteudo">
        {alergias.length > 0 && <p className="faixa-alergia"><TriangleAlert size={16} aria-hidden /><span><b>Alergias:</b> {alergias.map((a) => a.nome).join(", ")}</span><Link href={`/pacientes/${id}#cuidados`}>Ver cuidados</Link></p>}
        {children}
      </div>
    </div>
  );
}
