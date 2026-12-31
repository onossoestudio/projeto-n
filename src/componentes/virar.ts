/** Troca o tema com um esmaecer da tela inteira. Sem suporte, ou para quem pediu menos movimento, troca na hora. */
export function virarTema(trocar: () => void) {
  if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(trocar); else trocar();
}
/** Passa para o outro tema e guarda a escolha neste aparelho, dentro e fora da conta. */
export function trocarTema() {
  const r = document.documentElement;
  const escuro = r.dataset.tema ? r.dataset.tema === "escuro" : matchMedia("(prefers-color-scheme: dark)").matches;
  const novo = escuro ? "claro" : "escuro";
  virarTema(() => { r.dataset.tema = novo; });
  document.cookie = `tema=${novo}; path=/; max-age=31536000; samesite=lax`;
}
