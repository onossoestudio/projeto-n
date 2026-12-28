/** No computador não há relógio da hospedagem: o próprio servidor dá uma volta a cada 15 minutos. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL || process.env.NEXT_PHASE === "phase-production-build") return;
  const volta = () => void import("./servidor/rotinas").then((m) => m.darVolta()).catch(() => console.error("falha na rotina"));
  setTimeout(volta, 20_000).unref(); setInterval(volta, 15 * 60_000).unref();
}
