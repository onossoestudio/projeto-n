import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/servidor/banco", () => ({ banco: async () => null }));
import { conferirRespostas, partesDoPlano, planoDoDia, proxima } from "@/nucleo/paciente";
import { cifrar, credencial, hostAceito } from "@/servidor/push";
import { semDadosEscondidos } from "@/servidor/arquivos";
const u = (t: string) => Buffer.from(t, "base64url");
describe("avisos no celular", () => {
  it("bate com o exemplo oficial do RFC 8291", () => {
    const r = cifrar("When I grow up, I want to be a watermelon", "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "BTBZMqHH6r4Tts7J_aSIgg", { privada: u("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), sal: u("DGv6ra1nlYgDCS1FRnbzlw") });
    expect(r.toString("base64url")).toBe("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
  });
  it("o aparelho consegue abrir o que saiu", () => {
    const a = createECDH("prime256v1"); a.generateKeys();
    const seg = Buffer.alloc(16, 7), c = cifrar("Olá", a.getPublicKey().toString("base64url"), seg.toString("base64url")), sal = c.subarray(0, 16), dele = c.subarray(21, 86);
    const h = (i: Uint8Array, s: Uint8Array, x: Uint8Array, n: number) => Buffer.from(hkdfSync("sha256", i, s, x, n));
    const ikm = h(a.computeSecret(dele), seg, Buffer.concat([Buffer.from("WebPush: info\0"), a.getPublicKey(), dele]), 32);
    const d = createDecipheriv("aes-128-gcm", h(ikm, sal, Buffer.from("Content-Encoding: aes128gcm\0"), 16), h(ikm, sal, Buffer.from("Content-Encoding: nonce\0"), 12));
    d.setAuthTag(c.subarray(-16));
    expect(Buffer.concat([d.update(c.subarray(86, -16)), d.final()]).toString()).toBe("Olá\u0002");
  });
  it("assina a credencial com a chave certa", () => {
    const k = createECDH("prime256v1"); k.generateKeys();
    const p = k.getPublicKey(), t = /t=([^,]+), k=/.exec(credencial("https://web.push.apple.com", p.toString("base64url"), k.getPrivateKey().toString("base64url").padStart(43, "A"), "mailto:a@b.test"))![1]!.split(".");
    const chave = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: p.subarray(1, 33).toString("base64url"), y: p.subarray(33).toString("base64url") } });
    expect(verify("sha256", Buffer.from(`${t[0]}.${t[1]}`), { key: chave, dsaEncoding: "ieee-p1363" }, u(t[2]!))).toBe(true);
    expect(JSON.parse(u(t[1]!).toString()).aud).toBe("https://web.push.apple.com");
  });
  it("só chama serviço de aviso conhecido", () => {
    for (const x of ["https://web.push.apple.com/a", "https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/w"]) expect(hostAceito(x)).toBe(true);
    for (const x of ["http://web.push.apple.com/a", "https://localhost/a", "https://web.push.apple.com.mal.test/a", "https://web.push.apple.com:8080/a", "https://a@web.push.apple.com/a", "https://169.254.169.254/", ""]) expect(hostAceito(x)).toBe(false);
  });
});
describe("telas do paciente", () => {
  it("separa refeições do resto e esconde calorias", () => {
    const p = partesDoPlano([{ t: "nota", texto: "Total aproximado do dia: 1800 kcal" }, { t: "titulo", texto: "Café da manhã, 07:30" }, { t: "lista", itens: ["Pão: 50 g"] }, { t: "titulo", texto: "Almoço, 12:00" }, { t: "titulo", texto: "Água" }], 2, false);
    expect([p.antes.length, p.refeicoes.map((r) => r.hora), p.resto.map((r) => r.nome)]).toEqual([0, ["07:30", "12:00"], ["Água"]]);
    expect(proxima(p.refeicoes, "07:50")!.nome).toBe("Café da manhã"); expect(proxima(p.refeicoes, "08:30")!.nome).toBe("Almoço"); expect(proxima(p.refeicoes, "20:00")).toBeNull();
  });
  it("em cada dia vale o plano mais novo que cobre o dia", () => { const l = [{ n: 2, dias: [0, 6] }, { n: 1, dias: [0, 1, 2, 3, 4, 5, 6] }]; expect([planoDoDia(l, 6)!.n, planoDoDia(l, 3)!.n]).toEqual([2, 1]); });
  it("não aceita resposta fora das opções e cobra a obrigatória", () => {
    const ps = [{ id: "a", tipo: "unica" as const, texto: "A?", opcoes: ["x", "y"], obrigatoria: true }, { id: "b", tipo: "escala" as const, texto: "B?" }];
    expect(conferirRespostas(ps, { a: "z", b: "5" })).toEqual({ falta: "A?" });
    expect(conferirRespostas(ps, { a: "x", b: "11", c: "intruso" })).toEqual({ respostas: { a: "x" } });
  });
  it("tira os dados escondidos da foto", () => {
    const b = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, 6, 71, 80, 83, 0, 0xff, 0xdb, 0, 3, 1, 0xff, 0xda, 9, 9]);
    expect([...semDadosEscondidos(b)]).toEqual([0xff, 0xd8, 0xff, 0xdb, 0, 3, 1, 0xff, 0xda, 9, 9]);
  });
  it("PNG e WebP também perdem localização e texto, e continuam inteiros", () => {
    const bloco = (n: string, d: number[]) => { const c = Buffer.alloc(8); c.writeUInt32BE(d.length); c.write(n, 4, "latin1"); return Buffer.concat([c, Buffer.from(d), Buffer.alloc(4)]); }, cab = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
    const limpo = Buffer.concat([cab, bloco("IHDR", [1, 2, 3]), bloco("IDAT", [4]), bloco("IEND", [])]), sujo = Buffer.concat([cab, bloco("IHDR", [1, 2, 3]), bloco("eXIf", [9, 9]), bloco("tEXt", [8]), bloco("IDAT", [4]), bloco("IEND", [])]);
    expect(Buffer.from(semDadosEscondidos(sujo)).equals(limpo)).toBe(true);
    const parte = (n: string, d: number[]) => { const c = Buffer.alloc(8); c.write(n, 0, "latin1"); c.writeUInt32LE(d.length, 4); return Buffer.concat([c, Buffer.from(d), Buffer.alloc(d.length % 2)]); };
    const webp = (l: Buffer[]) => { const m = Buffer.concat(l), c = Buffer.alloc(12); c.write("RIFF", 0); c.writeUInt32LE(m.length + 4, 4); c.write("WEBP", 8); return Buffer.concat([c, m]); };
    expect(Buffer.from(semDadosEscondidos(webp([parte("VP8X", [0x0c, 0, 0]), parte("VP8 ", [5]), parte("EXIF", [7, 7, 7])]))).equals(webp([parte("VP8X", [0, 0, 0]), parte("VP8 ", [5])]))).toBe(true);
  });
});
