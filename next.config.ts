import type { NextConfig } from "next";

const producao = process.env.NODE_ENV === "production";

export default {
  poweredByHeader: false,
  // Vai para a tela de cadastro, que só diz se a instalação envia e-mail.
  env: { EMAIL_LIGADO: process.env.RESEND_API_KEY && process.env.EMAIL_REMETENTE ? "1" : "" },
  devIndicators: false,
  reactStrictMode: true,
  serverExternalPackages: ["@electric-sql/pglite", "pg", "pdfkit", "docx"],
  outputFileTracingIncludes: { "/**": ["./src/db/migracoes/**"] },
  experimental: { serverActions: { bodySizeLimit: "1mb" } },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          ...(producao ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
        ],
      },
    ];
  },
} satisfies NextConfig;
