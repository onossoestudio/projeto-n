import { Baby } from "lucide-react";
import { notFound } from "next/navigation";
import { dataBR, dataISO, num } from "@/comum";
import { AcaoItem } from "@/componentes/AcaoItem";
import { Cabeca, Vazia } from "@/componentes/Cabeca";
import { EditorGestacao } from "@/componentes/EditorGestacao";
import { Grafico } from "@/componentes/Grafico";
import { REFERENCIA_GANHO, faixasDeGanho, idadeGestacional, inicioGestacao, type Base } from "@/nucleo/gestacao";
import { dados } from "@/servidor/contexto";
import { ficha } from "@/servidor/ficha";
export const metadata = { title: "Gestação" };
type G = Base & { id: string; peso_anterior: string | null; altura: string | null; gemelar: boolean; encerrada_em: string | null; versao: string };
export default async function P({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { pode, p, clinica } = await ficha(id);
  if (!pode("avaliacoes")) notFound();
  const { todas, pesos } = await dados(async (tx) => ({
    todas: (await tx.query<G>("select id, base, data_base::text, semanas, dias, peso_anterior, altura, gemelar, encerrada_em::text, atualizado_em::text versao from app.gestacao where paciente_id = $1 order by encerrada_em is not null, criado_em desc", [id])).rows,
    pesos: (await tx.query<{ data: string; peso: string; altura: string | null }>("select data::text, medidas ->> 'peso' peso, medidas ->> 'altura' altura from app.avaliacao where paciente_id = $1 and arquivado_em is null and medidas ? 'peso' order by data", [id])).rows,
  }));
  const g = todas.find((x) => !x.encerrada_em), hoje = dataISO(new Date());
  const antigas = todas.filter((x) => x.encerrada_em);
  const n = (v: string | null) => (v === null ? null : Number(v));
  if (!g) return (
    <><Cabeca sobre="Gestação" titulo={p.nome} /><section className="cartela"><Vazia icone={<Baby size={24} />} titulo="Nenhum acompanhamento aberto" acoes={clinica && <AcaoItem fazer={{ que: "criar", tabela: "gestacao", paciente: id, campos: { base: "dum", data_base: hoje, semanas: null, dias: null, peso_anterior: null, altura: pesos.at(-1)?.altura ? Number(pesos.at(-1)!.altura) : null, gemelar: false, encerrada_em: null } }} botao="Abrir acompanhamento" tipo="principal" />}>Ao abrir, o app calcula a idade gestacional e acompanha o ganho de peso.</Vazia>
      {antigas.length > 0 && <ul className="lista">{antigas.map((a) => <li key={a.id}>Encerrada em {dataBR(a.encerrada_em!)}</li>)}</ul>}</section></>
  );
  const ig = idadeGestacional(g, hoje), peso0 = n(g.peso_anterior), alt = n(g.altura), imc0 = peso0 && alt ? peso0 / (alt / 100) ** 2 : null;
  const faixa = imc0 && !g.gemelar && (p.idade ?? 0) >= 18 ? faixasDeGanho(imc0) : null, ini = inicioGestacao(g);
  const durante = pesos.filter((x) => x.data >= ini).map((x) => ({ ...x, s: idadeGestacional(g, x.data).dias / 7 })), ultimo = durante.at(-1);
  const ganho = peso0 && ultimo ? Number(ultimo.peso) - peso0 : null, marco = ([13, 27, 40] as const).find((m) => (ultimo?.s ?? 0) <= m) ?? 40;
  const valida = ig.dias >= 0 && ig.semanas <= 43;
  return (
    <>
      <Cabeca sobre="Gestação" titulo={p.nome} />
      <div className="com-painel"><section className="cartela">
        {valida ? <p className="destaque"><b>{ig.semanas}</b> {ig.semanas === 1 ? "semana" : "semanas"} e {ig.resto} {ig.resto === 1 ? "dia" : "dias"}. <span className="suave">Parto previsto para {dataBR(ig.prevista)}.</span></p> : <p className="aviso">A data informada não corresponde a uma gestação em curso. Confira abaixo.</p>}
        {ganho !== null && <p>Ganho até {dataBR(ultimo!.data)}: <b>{ganho > 0 ? "+" : ""}{num(ganho)} kg</b>, com {num(Math.floor(ultimo!.s), 0)} semanas.</p>}
        {faixa ? <><p className="suave">{faixa.nome} antes da gestação, IMC {num(imc0!)}. Esperado ao fim da semana {marco}: {num(faixa.marcos[marco][0], 2)} a {num(faixa.marcos[marco][1], 2)} kg.</p>
          <Grafico titulo="Ganho de peso" unidade="kg" eixo="semanas" series={[
            { nome: "Mínimo", estilo: "tracejada", pontos: ([13, 27, 40] as const).map((m) => ({ x: m, y: faixa.marcos[m][0] })) }, { nome: "Máximo", estilo: "tracejada", pontos: ([13, 27, 40] as const).map((m) => ({ x: m, y: faixa.marcos[m][1] })) },
            { nome: "Ganho", pontos: durante.map((x) => ({ x: x.s, y: Number(x.peso) - peso0!, rotulo: dataBR(x.data) })) }]} />
          <p className="suave pequeno">{REFERENCIA_GANHO}. Os marcos são o fim das semanas 13, 27 e 40.</p></>
          : <p className="suave">{g.gemelar ? "A referência de ganho não vale para mais de um bebê." : (p.idade ?? 0) < 18 ? "A referência de ganho vale para adultas." : "Informe peso anterior e altura para ver a faixa de ganho."}</p>}
      </section>
      <section className="cartela"><h2>Dados da gestação</h2><EditorGestacao editavel={clinica} id={g.id} versao={g.versao} inicial={{ base: g.base, data_base: g.data_base, semanas: g.semanas, dias: g.dias, peso_anterior: peso0, altura: alt, gemelar: g.gemelar, encerrada_em: g.encerrada_em }} /></section></div>
    </>
  );
}
