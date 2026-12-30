import "server-only";
import * as docx from "docx";
import PDFDocument from "pdfkit";
import { dataBR, num } from "@/comum";
import type { Consultavel } from "@/db/conexao";
import { AVISO_IA, type Bloco, type Folha, type Marca } from "@/nucleo/folha";
import { deposito } from "./arquivos";

export type Imagens = { logo: Uint8Array | null; assinatura: Uint8Array | null; fotos: Record<string, Uint8Array> };
type LM = { nome: string; registro_profissional: string; nome_profissional: string | null; contato: string | null; endereco: string | null; folha: Marca["ajustes"]; logo: string | null; assinatura: string | null; nutri: string };

export async function marcaDe(tx: Consultavel): Promise<{ marca: Marca; chaves: { logo: string | null; assinatura: string | null } }> {
  const l = (await tx.query<LM>(`select c.nome, c.registro_profissional, c.nome_profissional, c.contato, c.endereco, c.folha,
     (select chave from app.arquivo where id = c.logo_id) logo, (select chave from app.arquivo where id = c.assinatura_id) assinatura,
     (select e.nome from app.equipe() e where e.funcao = 'nutricionista' limit 1) nutri from app.consultorio c`)).rows[0]!;
  return { marca: { consultorio: l.nome, profissional: l.nome_profissional || l.nutri || l.nome, registro: l.registro_profissional, contato: l.contato, endereco: l.endereco, ajustes: l.folha }, chaves: { logo: l.logo, assinatura: l.assinatura } };
}
const ler = (c: string | null) => (c ? deposito().ler(c).catch(() => null) : Promise.resolve(null));
export async function imagensDe(tx: Consultavel, f: Folha, chaves: { logo: string | null; assinatura: string | null }): Promise<Imagens> {
  const ids = f.blocos.flatMap((b) => (b.t === "foto" ? [b.arquivo] : []));
  // PDF e Word aceitam JPEG e PNG. WebP fica de fora.
  const ks = ids.length ? (await tx.query<{ id: string; chave: string }>("select id, chave from app.arquivo where id = any($1::uuid[]) and mime in ('image/jpeg', 'image/png')", [ids])).rows : [];
  const fotos: Record<string, Uint8Array> = {};
  for (const k of ks) { const b = await ler(k.chave); if (b) fotos[k.id] = b; }
  return { logo: await ler(chaves.logo), assinatura: f.assinar ? await ler(chaves.assinatura) : null, fotos };
}
/** As fontes do PDF cobrem português. O que não cobrem é trocado por algo legível. */
const limpo = (t: string) => t.replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/−/g, "-").replace(/μ/g, "µ").replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/[^\u0000-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, "");
const rodape = (m: Marca) => [m.profissional, m.registro, m.contato].filter(Boolean).join(", ");

/** Uma linha por gráfico, em preto. Cada ponto leva o valor quando cabe; o primeiro e o último sempre. */
function desenhar(doc: PDFKit.PDFDocument, b: Extract<Bloco, { t: "grafico" }>, L: number) {
  const y0 = doc.y, A = 128, base = y0 + 24 + A, x0 = 56 + 8, larg = L - 48, ps = b.pontos.map((p) => ({ x: Date.parse(`${p.data}T12:00:00Z`), y: p.valor, data: p.data }));
  const xs = ps.map((p) => p.x), ys = ps.map((p) => p.y), a = Math.min(...xs), z = Math.max(...xs), folga = (Math.max(...ys) - Math.min(...ys)) * 0.24 || 1, m = Math.min(...ys) - folga, M = Math.max(...ys) + folga;
  const X = (v: number) => x0 + ((v - a) / (z - a || 1)) * larg, Y = (v: number) => base - ((v - m) / (M - m)) * A;
  doc.font("Helvetica-Bold").fontSize(10.5).fillColor("#000000").text(limpo(`${b.titulo} (${b.unidade})`), 56, y0, { width: L, lineBreak: false });
  for (const i of [0, 1, 2, 3]) doc.moveTo(56, base - (A * i) / 3).lineTo(56 + L, base - (A * i) / 3).lineWidth(0.5).strokeColor("#dddddd").stroke();
  ps.forEach((p, i) => (i ? doc.lineTo(X(p.x), Y(p.y)) : doc.moveTo(X(p.x), Y(p.y)))); doc.lineWidth(1.5).lineJoin("round").strokeColor("#000000").stroke();
  // Da ponta para dentro: o último valor nunca fica sem lugar.
  const usados: number[] = [], cabe = (x: number) => usados.every((u) => Math.abs(u - x) >= 40);
  for (const i of [ps.length - 1, 0, ...ps.map((_, n) => n).slice(1, -1)]) {
    const p = ps[i]!, x = X(p.x), y = Y(p.y); doc.circle(x, y, 3).fillColor("#000000").fill();
    if (!cabe(x)) continue; usados.push(x);
    doc.font("Helvetica").fontSize(9).text(num(p.y), Math.max(56, x - 24), y - 16, { width: 48, align: x - 24 < 56 ? "left" : "center", lineBreak: false });
  }
  doc.fontSize(8.5).fillColor("#555555").text(dataBR(ps[0]!.data), 56, base + 8, { width: 96, lineBreak: false }).text(dataBR(ps.at(-1)!.data), 56 + L - 96, base + 8, { width: 96, align: "right", lineBreak: false }).fillColor("#000000");
  doc.x = 56; doc.y = base + 32;
}
export function paraPDF(f: Folha, m: Marca, img: Imagens): Promise<Buffer> {
  return new Promise((ok, falha) => {
    const doc = new PDFDocument({ size: "A4", layout: m.ajustes.paisagem ? "landscape" : "portrait", margins: { top: 56, bottom: 74, left: 56, right: 56 }, bufferPages: true, info: { Title: limpo(f.titulo), Author: limpo(m.profissional) } });
    const partes: Buffer[] = [];
    doc.on("data", (b: Buffer) => partes.push(b)); doc.on("end", () => ok(Buffer.concat(partes))); doc.on("error", falha);
    const L = doc.page.width - 112, fundo = () => doc.page.height - 74;
    const cabe = (h: number) => { if (doc.y + h > fundo()) doc.addPage(); };
    const linha = () => { doc.moveTo(56, doc.y).lineTo(56 + L, doc.y).lineWidth(0.5).strokeColor("#bbbbbb").stroke(); };
    doc.fillColor("#000000");
    if (img.logo) { try { doc.image(Buffer.from(img.logo), 56, 44, { fit: [130, 48] }); doc.y = 100; } catch { /* imagem inválida: segue sem logo */ } }
    else doc.font("Helvetica-Bold").fontSize(11).text(limpo(m.consultorio), 56, 56);
    doc.moveDown(1.2).font("Helvetica-Bold").fontSize(20).text(limpo(f.titulo), 56, undefined, { width: L });
    doc.moveDown(0.3).font("Helvetica").fontSize(10).fillColor("#555555").text(limpo([f.paciente, f.data].filter(Boolean).join(". ")), { width: L }).fillColor("#000000");
    doc.moveDown(0.8); linha(); doc.moveDown(0.8);
    for (const b of f.blocos) {
      doc.x = 56;
      if (b.t === "titulo") { cabe(56); doc.moveDown(0.6).font("Helvetica-Bold").fontSize(13).text(limpo(b.texto), { width: L }).moveDown(0.3); }
      else if (b.t === "sub") { cabe(40); doc.moveDown(0.2).font("Helvetica-Bold").fontSize(10.5).text(limpo(b.texto), { width: L }).moveDown(0.15); }
      else if (b.t === "texto") doc.font("Helvetica").fontSize(10.5).text(limpo(b.texto), { width: L, lineGap: 2 }).moveDown(0.5);
      else if (b.t === "nota") doc.font("Helvetica").fontSize(9).fillColor("#555555").text(limpo(b.texto), { width: L, lineGap: 1 }).fillColor("#000000").moveDown(0.4);
      else if (b.t === "lista") { doc.font("Helvetica").fontSize(10.5); for (const i of b.itens) { const h = doc.heightOfString(limpo(i), { width: L - 14 }); cabe(Math.min(h, 60)); const y = doc.y; doc.text("–", 56, y); doc.text(limpo(i), 70, y, { width: L - 14, lineGap: 1.5 }); } doc.x = 56; doc.moveDown(0.5); }
      else if (b.t === "tabela") {
        const n = b.cab.length, larg = n === 1 ? [L] : [L * 0.42, ...Array.from({ length: n - 1 }, () => (L * 0.58) / (n - 1))];
        const fila = (cs: string[], forte: boolean) => {
          doc.font(forte ? "Helvetica-Bold" : "Helvetica").fontSize(9.5);
          const h = Math.max(...cs.map((c, i) => doc.heightOfString(limpo(c) || " ", { width: larg[i]! - 8 }))) + 8; cabe(h + 4);
          const y = doc.y; let x = 56; cs.forEach((c, i) => { doc.text(limpo(c), x, y + 4, { width: larg[i]! - 8 }); x += larg[i]!; });
          doc.y = y + h; doc.x = 56; linha();
        };
        fila(b.cab, true); b.linhas.forEach((l) => fila(l, false)); doc.moveDown(0.6);
      } else if (b.t === "grafico") { cabe(192); desenhar(doc, b, L); }
      else if (b.t === "foto" && img.fotos[b.arquivo]) { try { cabe(170); const y = doc.y; doc.image(Buffer.from(img.fotos[b.arquivo]!), 56, y, { fit: [220, 160] }); doc.y = y + 166; } catch { /* segue sem a foto */ } }
      else if (b.t === "quebra") doc.addPage();
    }
    if (f.assinar) {
      cabe(110); doc.moveDown(2);
      if (img.assinatura) { try { const y = doc.y; doc.image(Buffer.from(img.assinatura), 56, y, { fit: [160, 56] }); doc.y = y + 60; } catch { /* segue com a linha */ } } else doc.moveDown(2);
      doc.moveTo(56, doc.y).lineTo(276, doc.y).lineWidth(0.7).strokeColor("#000000").stroke(); doc.moveDown(0.3);
      doc.font("Helvetica-Bold").fontSize(10).text(limpo(m.profissional), 56); doc.font("Helvetica").text(limpo(m.registro));
    }
    if (f.codigo) { cabe(40); doc.moveDown(1).font("Helvetica").fontSize(8.5).fillColor("#555555").text(limpo(`Código de conferência: ${f.codigo}${f.endereco ? `. Confira em ${f.endereco}` : ""}`), 56, undefined, { width: L }).fillColor("#000000"); }
    if (f.comIA) { cabe(24); doc.moveDown(0.5).font("Helvetica").fontSize(8.5).fillColor("#555555").text(AVISO_IA, 56, undefined, { width: L }).fillColor("#000000"); }
    const { start, count } = doc.bufferedPageRange();
    for (let i = start; i < start + count; i++) {
      doc.switchToPage(i); doc.page.margins.bottom = 0;
      if (m.ajustes.marcaDagua) { doc.save().opacity(0.05).font("Helvetica-Bold").fontSize(56).rotate(-32, { origin: [doc.page.width / 2, doc.page.height / 2] }).text(limpo(m.consultorio).slice(0, 28), 0, doc.page.height / 2 - 28, { width: doc.page.width, align: "center", lineBreak: false }).restore(); }
      const y = doc.page.height - 52;
      doc.font("Helvetica").fontSize(8).fillColor("#555555").text(limpo(rodape(m)), 56, y, { width: L - 60, height: 10, ellipsis: true, lineBreak: false });
      doc.text(`${i - start + 1} de ${count}`, 56 + L - 60, y, { width: 60, align: "right", lineBreak: false });
      const extra = [m.endereco, m.ajustes.rodape].filter(Boolean).join(". "); if (extra) doc.text(limpo(extra), 56, y + 12, { width: L, height: 10, ellipsis: true, lineBreak: false });
    }
    doc.end();
  });
}

export function paraWord(f: Folha, m: Marca, img: Imagens): Promise<Buffer> {
  const { Paragraph: P, TextRun: T, Table, TableRow, TableCell, WidthType, HeadingLevel: H, ImageRun, Footer, Packer, Document, PageBreak, PageOrientation } = docx;
  const tipo = (b: Uint8Array): "png" | "jpg" => (b[0] === 0x89 ? "png" : "jpg");
  const imagem = (b: Uint8Array, l: number, a: number) => new P({ children: [new ImageRun({ type: tipo(b), data: b, transformation: { width: l, height: a } })] });
  const pequeno = (t: string) => new P({ children: [new T({ text: t, size: 17, color: "555555" })], spacing: { before: 120 } });
  const corpo: (docx.Paragraph | docx.Table)[] = [new P({ children: [new T({ text: m.consultorio, bold: true })] }), new P({ text: f.titulo, heading: H.TITLE }), pequeno([f.paciente, f.data].filter(Boolean).join(". "))];
  for (const b of f.blocos) {
    if (b.t === "titulo") corpo.push(new P({ text: b.texto, heading: H.HEADING_1 }));
    else if (b.t === "grafico") corpo.push(new P({ text: `${b.titulo} (${b.unidade})`, heading: H.HEADING_2 }), ...b.pontos.map((p) => new P({ text: `${dataBR(p.data)}: ${num(p.valor)}`, bullet: { level: 0 } })));
    else if (b.t === "sub") corpo.push(new P({ text: b.texto, heading: H.HEADING_2 }));
    else if (b.t === "texto") corpo.push(new P({ children: b.texto.split("\n").map((l, i) => new T({ text: l, ...(i && { break: 1 }) })), spacing: { after: 120 } }));
    else if (b.t === "nota") corpo.push(pequeno(b.texto));
    else if (b.t === "lista") corpo.push(...b.itens.map((i) => new P({ text: i, bullet: { level: 0 } })));
    else if (b.t === "tabela") corpo.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [b.cab, ...b.linhas].map((l, i) => new TableRow({ tableHeader: i === 0, children: l.map((c) => new TableCell({ children: [new P({ children: [new T({ text: c, bold: i === 0 })] })] })) })) }), new P(""));
    else if (b.t === "foto" && img.fotos[b.arquivo]) corpo.push(imagem(img.fotos[b.arquivo]!, 260, 180));
    else if (b.t === "quebra") corpo.push(new P({ children: [new PageBreak()] }));
  }
  if (f.assinar) { corpo.push(new P("")); if (img.assinatura) corpo.push(imagem(img.assinatura, 160, 56)); corpo.push(new P("______________________________"), new P({ children: [new T({ text: m.profissional, bold: true })] }), new P(m.registro)); }
  if (f.codigo) corpo.push(pequeno(`Código de conferência: ${f.codigo}${f.endereco ? `. Confira em ${f.endereco}` : ""}`));
  if (f.comIA) corpo.push(pequeno(AVISO_IA));
  return Packer.toBuffer(new Document({
    creator: m.profissional, title: f.titulo, styles: { default: { document: { run: { font: "Helvetica", size: 21, color: "000000" } }, title: { run: { size: 40, bold: true, color: "000000" } }, heading1: { run: { size: 27, bold: true, color: "000000" }, paragraph: { spacing: { before: 280, after: 80 } } }, heading2: { run: { size: 22, bold: true, color: "000000" }, paragraph: { spacing: { before: 160, after: 40 } } } } },
    sections: [{ properties: { page: { size: { orientation: m.ajustes.paisagem ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT } } }, footers: { default: new Footer({ children: [new P({ children: [new T({ text: [rodape(m), m.endereco, m.ajustes.rodape].filter(Boolean).join(". "), size: 16, color: "555555" })] })] }) }, children: corpo }],
  }));
}
