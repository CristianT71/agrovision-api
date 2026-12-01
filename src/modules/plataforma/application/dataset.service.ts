import { Inject, Injectable, Logger } from "@nestjs/common";
import { DataSource } from "typeorm";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import {
    ALMACENAMIENTO_ARCHIVOS,
    type IAlmacenamientoArchivos,
} from "../../../common/almacenamiento/almacenamiento.port";
import { zipSinCompresion, type EntradaZip } from "../../../common/utils/zip-sin-compresion";

interface FotoEtiquetada {
    ruta: string;
    angulo: string | null;
    etiqueta: string;
    tipo_resultado: string;
    cultivo: string | null;
    organo: string | null;
}

const MAXIMO_FOTOS = 5000;

// Solo casos que un agrónomo resolvió con un diagnóstico y de productores que aceptaron que sus fotos se
// usen para entrenar. No salen nombres, teléfonos, fincas, ubicaciones ni fechas.
const CONSULTA = `
    SELECT f.ruta, f.angulo, s.tipo_resultado, s.cultivo, s.organo,
           CASE WHEN s.tipo_resultado = 'Planta sana' THEN 'Hoja sana' ELSE s.plaga_identificada END AS etiqueta
    FROM fotos_solicitud f
    JOIN solicitudes s ON s.id = f.solicitud_id
    JOIN productores p ON p.id = s.productor_id
    WHERE s.estado = 'Resuelta' AND p.consentimiento = true AND f.ruta IS NOT NULL
      AND s.tipo_resultado IN ('Confirma diagnóstico IA', 'Corrige diagnóstico IA', 'Plaga nueva', 'Planta sana')
      AND (s.tipo_resultado = 'Planta sana' OR s.plaga_identificada IS NOT NULL)
    ORDER BY f.id
    LIMIT ${MAXIMO_FOTOS}`;

const celda = (valor: string | null) => {
    const texto = valor ?? "";
    // Comillas siempre, y sin que una hoja de cálculo lo interprete como fórmula
    return `"${(/^[=+\-@]/.test(texto) ? `'${texto}` : texto).replace(/"/g, '""')}"`;
};

@Injectable()
export class DatasetReentrenamientoService {
    private readonly logger = new Logger(DatasetReentrenamientoService.name);

    constructor(
        private readonly db: DataSource,
        @Inject(ALMACENAMIENTO_ARCHIVOS)
        private readonly almacenamiento: IAlmacenamientoArchivos,
    ) {}

    async resumen(): Promise<{ fotos: number }> {
        const filas: FotoEtiquetada[] = await this.db.query(CONSULTA);
        return { fotos: filas.length };
    }

    async exportar(): Promise<AsyncGenerator<Buffer>> {
        const filas: FotoEtiquetada[] = await this.db.query(CONSULTA);
        return zipSinCompresion(this.entradas(filas));
    }

    private async *entradas(filas: FotoEtiquetada[]): AsyncGenerator<EntradaZip> {
        const csv = ["archivo,etiqueta,revision,cultivo,organo,angulo"];

        for (const fila of filas) {
            let contenido: Buffer;
            try {
                // Volver a codificar descarta EXIF y GPS; antes se aplica la orientación que traía la foto
                contenido = await sharp(await this.almacenamiento.leerPrivado(fila.ruta))
                    .rotate()
                    .jpeg({ quality: 92 })
                    .toBuffer();
            } catch (error) {
                this.logger.warn(`Foto omitida del dataset: ${error instanceof Error ? error.message : String(error)}`);
                continue;
            }

            // Nombre al azar: el de origen podría identificar la solicitud
            const nombre = `fotos/${randomUUID()}.jpg`;
            const datos = [nombre, fila.etiqueta, fila.tipo_resultado, fila.cultivo, fila.organo, fila.angulo];
            csv.push(datos.map(celda).join(","));
            yield { nombre, contenido };
        }

        // BOM para que Excel lea bien las tildes
        yield { nombre: "etiquetas.csv", contenido: Buffer.from(`\uFEFF${csv.join("\n")}\n`, "utf-8") };
    }
}
