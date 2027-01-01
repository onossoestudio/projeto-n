import { expect, it } from "vitest";
import { conflito, outraAlergia } from "@/nucleo/alergia";
const g = (id: string) => ({ id, nome: id }), nivel = (a: ReturnType<typeof g>, t: string) => conflito(a, [t])?.nivel ?? null;

it.each([
  ["trigo", "Espaguete ao sugo"], ["trigo", "2 pães franceses"], ["trigo", "Pastéis assados"], ["ovo", "3 claras mexidas"], ["leite", "Cottage light"], ["castanhas", "Mix de oleaginosas"],
  ["crustaceos", "Camarões grelhados"], ["peixe", "Peixes assados"], ["leite", "Queijos brancos"], ["castanhas", "Castanhas do Pará"],
])("%s: %s trava", (a, t) => expect(nivel(g(a), t)).toBe("contem"));

it("nome do grupo digitado à mão protege como a caixa marcada", () => {
  for (const n of ["Leite", "leite de vaca", "APLV", "Alergia a leite", "Laticínios"]) expect(nivel(outraAlergia(n), "Queijo minas")).toBe("contem");
  for (const n of ["Glúten", "Doença celíaca"]) expect(nivel(outraAlergia(n), "Pão francês")).toBe("contem");
  expect(nivel(outraAlergia("Nozes"), "Castanha de caju")).toBe("contem");
  for (const t of ["Camarão", "Lula grelhada"]) expect(nivel(outraAlergia("Frutos do mar"), t)).toBe("contem");
});
it("plural dos dois lados, e sabor de produto zero", () => {
  expect(nivel(outraAlergia("Camarões"), "Camarão cozido")).toBe("contem");
  expect(nivel(outraAlergia("Limão"), "Suco de limões")).toBe("contem");
  expect(nivel(outraAlergia("Morango"), "Gelatina zero morango")).toBe("contem");
  expect(nivel(outraAlergia("Kiwi"), "Kiwis")).toBe("contem");
});
it("o que não é continua não sendo", () => {
  expect(nivel(g("leite"), "Leite de coco")).toBeNull(); expect(nivel(g("trigo"), "Pão de queijo")).toBeNull(); expect(nivel(g("trigo"), "Ganho de massa magra")).toBeNull();
  expect(nivel(g("trigo"), "Macarrão sem glúten")).not.toBeNull(); expect(nivel(g("lactose"), "Leite zero lactose")).toBe("conferir"); expect(nivel(g("ovo"), "Alface")).toBeNull();
  expect(nivel(g("latex"), "Banana")).toBe("conferir"); expect(nivel(outraAlergia("Látex"), "Banana")).toBe("conferir");
});
