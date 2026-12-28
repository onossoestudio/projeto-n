import { NextResponse, type NextRequest } from "next/server";

/** Política de conteúdo por visita: só roda script com o número sorteado para esta página. */
export function proxy(pedido: NextRequest) {
  // Endereço de fábrica da hospedagem leva ao oficial. As rotas de /api ficam: o relógio da hospedagem não segue desvio.
  const { VERCEL_ENV, APP_URL } = process.env, casa = pedido.headers.get("host") ?? "";
  if (VERCEL_ENV === "production" && APP_URL && casa.endsWith(".vercel.app") && casa !== new URL(APP_URL).host && pedido.method === "GET" && !pedido.nextUrl.pathname.startsWith("/api/"))
    return NextResponse.redirect(new URL(pedido.nextUrl.pathname + pedido.nextUrl.search, APP_URL), 307);
  const numero = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV === "development";
  // O leitor de PDF do navegador usa estilo e objeto próprios. O arquivo não roda script nem busca nada de fora.
  const folha = /^\/api\/(app\/)?folha\//.test(pedido.nextUrl.pathname);
  const politica = folha ? "default-src 'none'; style-src 'unsafe-inline'; object-src 'self'; base-uri 'none'; frame-ancestors 'none'" : [
    "default-src 'self'",
    `script-src 'self' 'nonce-${numero}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${numero}'`}`,
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws://localhost:3100" : ""}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // Só com https. No teste local da versão final, essa regra bloquearia o próprio app.
    ...(process.env.VERCEL ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
  const cabecalhos = new Headers(pedido.headers);
  cabecalhos.set("x-nonce", numero);
  cabecalhos.set("Content-Security-Policy", politica);
  const resposta = NextResponse.next({ request: { headers: cabecalhos } });
  resposta.headers.set("Content-Security-Policy", politica);
  resposta.headers.set("Cache-Control", "private, no-store");
  return resposta;
}

export const config = { matcher: ["/((?!_next/static|_next/image|icone.svg|icone-|manifest.webmanifest|paciente.webmanifest|sw.js|sem-conexao.html).*)"] };
