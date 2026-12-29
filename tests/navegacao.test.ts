import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
/** Com tela de espera ali dentro, o navegador pré-carrega a ficha só de ela aparecer numa lista. O histórico diria "abriu a ficha" sem ninguém ter aberto. */
it("a ficha do paciente nunca é pré-carregada", () => {
  const raiz = join(process.cwd(), "src/app/(consultorio)");
  expect(existsSync(raiz)).toBe(true);
  expect((readdirSync(raiz, { recursive: true }) as string[]).filter((f) => /(^|\/)loading\.tsx$/.test(f))).toEqual([]);
});
