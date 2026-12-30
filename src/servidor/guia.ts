import "server-only";
import type { Consultavel } from "@/db/conexao";
export type Passo = { href: string; nome: string; texto: string; feito: boolean; opcional?: boolean };
/** O que falta para o consultório funcionar. Tudo sai do que já está salvo: ninguém marca passo à mão. */
export async function guiaDe(tx: Consultavel): Promise<{ passos: Passo[]; fechado: boolean }> {
  const c = (await tx.query<Record<"perfil" | "marca" | "servico" | "pix" | "voz" | "perguntas" | "paciente" | "consulta" | "pagina" | "equipe" | "fechado", boolean>>(`select
    c.contato is not null and c.nome_profissional is not null perfil, c.logo_id is not null marca, exists (select 1 from app.programa where arquivado_em is null) servico, coalesce(jsonb_typeof(c.regras -> 'pix') = 'object', false) pix, c.regras ? 'voz' voz,
    exists (select 1 from app.modelo where tipo in ('pre_consulta', 'anamnese') and arquivado_em is null) perguntas, exists (select 1 from app.paciente where not demonstracao) paciente,
    exists (select 1 from app.consulta x join app.paciente p on p.id = x.paciente_id where not p.demonstracao) consulta, exists (select 1 from app.pagina_publica where publicada) pagina,
    (select count(*) from app.equipe()) > 1 equipe, coalesce(c.regras ->> 'guia' = 'fechado', false) fechado from app.consultorio c`)).rows[0]!;
  return { fechado: c.fechado, passos: [
    { href: "/ajustes", nome: "Complete seu perfil", texto: "Nome, contato e assinatura saem em tudo o que o paciente recebe.", feito: c.perfil },
    { href: "/personalizacao", nome: "Coloque sua marca", texto: "Logo e letra aparecem no app, no PDF e no espaço do paciente.", feito: c.marca },
    { href: "/gestao/programas", nome: "Cadastre seus serviços", texto: "Consulta avulsa e programas, com nome e valor seus.", feito: c.servico },
    { href: "/ajustes/regras", nome: "Informe sua chave Pix", texto: "A cobrança sai com valor e código prontos para pagar.", feito: c.pix },
    { href: "/ajustes/voz", nome: "Defina seu jeito de falar", texto: "As mensagens prontas passam a soar como você.", feito: c.voz },
    { href: "/pre-consulta", nome: "Escolha as perguntas da pré-consulta", texto: "A pessoa responde pelo celular antes de chegar.", feito: c.perguntas },
    { href: "/pacientes/novo", nome: "Cadastre o primeiro paciente", texto: "Também dá para trazer uma planilha em Importar dados.", feito: c.paciente },
    { href: "/agenda/nova", nome: "Marque a primeira consulta", texto: "Ela aparece no resumo do dia, com o preparo a um toque.", feito: c.consulta },
    { href: "/ajustes/pagina", nome: "Publique sua página", texto: "Quem recebe o link pede um horário, e você confirma.", feito: c.pagina, opcional: true },
    { href: "/equipe", nome: "Convide sua equipe", texto: "Você escolhe o que a secretária e a estagiária podem fazer.", feito: c.equipe, opcional: true },
  ] };
}
