import { crc32 } from "node:zlib";
import { zipSinCompresion, type EntradaZip } from "./zip-sin-compresion";

async function armar(entradas: EntradaZip[]): Promise<Buffer> {
    async function* fuente() {
        yield* entradas;
    }
    const trozos: Buffer[] = [];
    for await (const trozo of zipSinCompresion(fuente())) trozos.push(trozo);
    return Buffer.concat(trozos);
}

describe("zipSinCompresion", () => {
    it("guarda cada archivo con su nombre, tamaño y suma de control", async () => {
        const zip = await armar([
            { nombre: "etiquetas.csv", contenido: Buffer.from("a,b\n") },
            { nombre: "fotos/ñame.jpg", contenido: Buffer.from([1, 2, 3]) },
        ]);

        // Fin del directorio: 2 entradas
        const fin = zip.length - 22;
        expect(zip.readUInt32LE(fin)).toBe(0x06054b50);
        expect(zip.readUInt16LE(fin + 10)).toBe(2);

        // Primera entrada del directorio apunta al inicio del archivo
        const central = zip.readUInt32LE(fin + 16);
        expect(zip.readUInt32LE(central)).toBe(0x02014b50);
        expect(zip.readUInt32LE(central + 16)).toBe(crc32(Buffer.from("a,b\n")));
        expect(zip.readUInt32LE(central + 24)).toBe(4);
        expect(zip.readUInt32LE(central + 42)).toBe(0);
        expect(zip.includes(Buffer.from("fotos/ñame.jpg", "utf-8"))).toBe(true);
    });

    it("un zip sin archivos sigue siendo válido", async () => {
        const zip = await armar([]);

        expect(zip.length).toBe(22);
        expect(zip.readUInt16LE(10)).toBe(0);
    });
});
