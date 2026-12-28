import { Cabeca } from "@/componentes/Cabeca";
import { Formulario } from "@/componentes/Formulario";
import { importarPacientes } from "@/servidor/acoes";
import { semEstagiaria } from "@/servidor/contexto";
export const metadata = { title: "Importar planilha" };
export default async function Importar() {
  await semEstagiaria();
  return (
    <>
      <Cabeca sobre="Importar dados" titulo="Importar planilha" nota="Salve a planilha como CSV. A primeira linha precisa ter os títulos das colunas. Listas exportadas de outros sistemas funcionam: o app reconhece os nomes de coluna mais comuns e ignora o resto." />
      <div className="metades">
      <section className="bloco">
        <table><thead><tr><th>Coluna</th><th>Exemplo</th></tr></thead><tbody><tr><td>Nome (obrigatória)</td><td>Maria Exemplo</td></tr><tr><td>Telefone</td><td>(51) 90000-0000</td></tr><tr><td>E-mail</td><td>maria@exemplo.com</td></tr><tr><td>Nascimento</td><td>25/03/1990</td></tr></tbody></table>
      </section>
      <section className="bloco">
        <Formulario acao={importarPacientes} botao="Importar pacientes" className="campos">
          <label className="campo">Arquivo CSV<input name="arquivo" type="file" accept=".csv,text/csv" required /><small>Se alguma linha tiver erro, nada é importado e o app mostra onde corrigir.</small></label>
        </Formulario>
      </section></div>
    </>
  );
}
