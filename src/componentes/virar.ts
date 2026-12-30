/** Troca o tema com um esmaecer da tela inteira. Sem suporte, ou para quem pediu menos movimento, troca na hora. */
export function virarTema(trocar: () => void) {
  if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(trocar); else trocar();
}
