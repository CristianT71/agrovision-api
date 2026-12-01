import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from "@nestjs/common";
import { DataSource } from "typeorm";
import {
    ALMACENAMIENTO_ARCHIVOS,
    type IAlmacenamientoArchivos,
} from "../../../common/almacenamiento/almacenamiento.port";
import { AjustesService } from "../../ajustes/application/use-cases/ajustes.service";
import { aniosDeRetencion } from "../../ajustes/domain/ajustes";

const UN_DIA = 24 * 60 * 60 * 1000;
const ESPERA_INICIAL = 5 * 60 * 1000;

// Borra, una vez al día, las solicitudes cerradas que superaron el plazo elegido en Ajustes.
// Con «Nunca borrar» (por defecto) no toca nada. El borrado no se puede deshacer.
@Injectable()
export class RetencionSolicitudesService implements OnApplicationBootstrap, OnModuleDestroy {
    private readonly logger = new Logger(RetencionSolicitudesService.name);
    private temporizadores: NodeJS.Timeout[] = [];

    constructor(
        private readonly db: DataSource,
        private readonly ajustes: AjustesService,
        @Inject(ALMACENAMIENTO_ARCHIVOS)
        private readonly almacenamiento: IAlmacenamientoArchivos,
    ) {}

    onApplicationBootstrap(): void {
        const tarea = () =>
            void this.aplicar().catch((error: unknown) =>
                this.logger.error(
                    `No se pudo aplicar la retención: ${error instanceof Error ? error.message : String(error)}`,
                ),
            );
        // unref: estos temporizadores no deben impedir que el proceso (o una prueba) termine
        this.temporizadores = [setTimeout(tarea, ESPERA_INICIAL).unref(), setInterval(tarea, UN_DIA).unref()];
    }

    onModuleDestroy(): void {
        this.temporizadores.forEach((t) => clearTimeout(t));
    }

    // Devuelve cuántas solicitudes borró
    async aplicar(ahora = new Date()): Promise<number> {
        const { retencionSolicitudes } = await this.ajustes.obtenerSistema();
        const anios = aniosDeRetencion(retencionSolicitudes);
        if (anios === null) return 0;

        const limite = new Date(ahora);
        limite.setFullYear(limite.getFullYear() - anios);

        const { borradas, archivos } = await this.db.transaction(async (tx) => {
            const filas: { id: string }[] = await tx.query(
                `SELECT id FROM solicitudes
                 WHERE estado IN ('Resuelta', 'Descartada') AND COALESCE(fecha_resolucion, fecha) < $1 FOR UPDATE`,
                [limite],
            );
            const ids = filas.map((fila) => fila.id);
            if (ids.length === 0) return { borradas: 0, archivos: [] as string[] };

            const rutas: { ruta: string }[] = await tx.query(
                `SELECT ruta FROM fotos_solicitud WHERE solicitud_id = ANY($1::uuid[]) AND ruta IS NOT NULL
                 UNION ALL SELECT ruta FROM anexos_resolucion WHERE solicitud_id = ANY($1::uuid[])
                 UNION ALL SELECT a.ruta FROM adjuntos_mensaje a
                           JOIN mensajes m ON m.id = a.mensaje_id WHERE m.solicitud_id = ANY($1::uuid[])`,
                [ids],
            );
            await tx.query(`DELETE FROM notificaciones WHERE referencia_id::text = ANY($1::text[])`, [ids]);
            // Fotos, anexos, mensajes y permisos de contacto caen en cascada
            await tx.query(`DELETE FROM solicitudes WHERE id = ANY($1::uuid[])`, [ids]);
            return { borradas: ids.length, archivos: rutas.map((r) => r.ruta) };
        });

        const resultados = await Promise.allSettled(archivos.map((ruta) => this.almacenamiento.eliminarPrivado(ruta)));
        const fallidos = resultados.filter((r) => r.status === "rejected").length;
        if (borradas > 0) {
            this.logger.warn(`Retención de ${retencionSolicitudes}: ${borradas} solicitudes borradas.`);
        }
        if (fallidos > 0) this.logger.error(`Retención: quedaron ${fallidos} archivos sin borrar.`);
        return borradas;
    }
}
