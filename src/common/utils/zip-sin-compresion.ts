import { crc32 } from "node:zlib";

export interface EntradaZip {
    nombre: string;
    contenido: Buffer;
}

// ZIP mínimo sin compresión (las fotos JPEG no se comprimen más). Entrega los trozos a medida que llegan
// las entradas, así no hay que tener todas las fotos en memoria. Sin ZIP64: hasta 65535 archivos y 4 GB.
export async function* zipSinCompresion(entradas: AsyncIterable<EntradaZip>): AsyncGenerator<Buffer> {
    const directorio: Buffer[] = [];
    let posicion = 0;

    for await (const { nombre, contenido } of entradas) {
        const nombreBytes = Buffer.from(nombre, "utf-8");
        const suma = crc32(contenido);

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4); // versión necesaria
        local.writeUInt16LE(0x0800, 6); // nombres en UTF-8
        local.writeUInt16LE(0x21, 12); // fecha fija 1980-01-01: no se filtra cuándo se tomó la foto
        local.writeUInt32LE(suma, 14);
        local.writeUInt32LE(contenido.length, 18);
        local.writeUInt32LE(contenido.length, 22);
        local.writeUInt16LE(nombreBytes.length, 26);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0x0800, 8);
        central.writeUInt16LE(0x21, 14);
        central.writeUInt32LE(suma, 16);
        central.writeUInt32LE(contenido.length, 20);
        central.writeUInt32LE(contenido.length, 24);
        central.writeUInt16LE(nombreBytes.length, 28);
        central.writeUInt32LE(posicion, 42);
        directorio.push(central, nombreBytes);

        yield local;
        yield nombreBytes;
        yield contenido;
        posicion += local.length + nombreBytes.length + contenido.length;
    }

    const indice = Buffer.concat(directorio);
    const total = directorio.length / 2;
    const fin = Buffer.alloc(22);
    fin.writeUInt32LE(0x06054b50, 0);
    fin.writeUInt16LE(total, 8);
    fin.writeUInt16LE(total, 10);
    fin.writeUInt32LE(indice.length, 12);
    fin.writeUInt32LE(posicion, 16);

    yield indice;
    yield fin;
}
