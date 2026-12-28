import { crc32 } from "node:zlib";
/** Pacote .zip sem compressão, montado aos poucos para não ocupar memória. */
export async function* empacotar(itens: AsyncIterable<{ nome: string; bytes: Uint8Array }>): AsyncGenerator<Uint8Array> {
  const indice: Buffer[] = []; let pos = 0, n = 0;
  for await (const { nome, bytes } of itens) {
    const rotulo = Buffer.from(nome, "utf8"), crc = crc32(bytes), local = Buffer.alloc(30), geral = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(33, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(bytes.length, 18); local.writeUInt32LE(bytes.length, 22); local.writeUInt16LE(rotulo.length, 26);
    geral.writeUInt32LE(0x02014b50, 0); geral.writeUInt16LE(20, 4); local.copy(geral, 6, 4, 30); geral.writeUInt32LE(pos, 42);
    indice.push(geral, rotulo);
    yield local; yield rotulo; yield bytes;
    pos += 30 + rotulo.length + bytes.length; n++;
  }
  const dir = Buffer.concat(indice), fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(n, 8); fim.writeUInt16LE(n, 10); fim.writeUInt32LE(dir.length, 12); fim.writeUInt32LE(pos, 16);
  yield dir; yield fim;
}
