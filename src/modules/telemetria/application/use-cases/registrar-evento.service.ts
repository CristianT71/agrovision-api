import { BadRequestException, Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { v4 as uuidv4 } from "uuid";
import type { IRegistrarEventoUseCase } from "../../domain/ports/in/telemetria.port";
import { TELEMETRIA_REPOSITORY, type ITelemetriaRepository } from "../../domain/ports/out/telemetria.repository";
import { EventoTelemetria } from "../../domain/entities/evento-telemetria.entity";
import { ReglaNegocioError } from "../../../../common/errors/regla-negocio.error";
import { CrearNotificacionesService } from "../../../notificaciones/application/use-cases/crear-notificaciones.service";

// La telemetría llega sin sesión: como mucho un aviso por día, por muchos eventos que manden
const HORAS_ENTRE_AVISOS_OTA = 24;

@Injectable()
export class RegistrarEventoService implements IRegistrarEventoUseCase {
    private readonly logger = new Logger(RegistrarEventoService.name);

    constructor(
        @Inject(TELEMETRIA_REPOSITORY)
        private readonly repositorio: ITelemetriaRepository,
        @Optional()
        private readonly notificaciones?: CrearNotificacionesService,
    ) {}

    async ejecutar(mapa: Record<string, unknown>): Promise<void> {
        let evento: EventoTelemetria;
        try {
            evento = EventoTelemetria.desdeMapa(uuidv4(), mapa, new Date());
        } catch (error) {
            // Un evento mal formado es un error del cliente (400), no un conflicto de negocio
            if (error instanceof ReglaNegocioError) throw new BadRequestException(error.message);
            throw error;
        }

        await this.repositorio.guardar(evento);

        if (evento.datos.tipo === "model_update" && evento.datos.exito === false) {
            await this.avisarFalloOta(evento.datos.versionDestino);
        }
    }

    private async avisarFalloOta(version: string | null): Promise<void> {
        if (!this.notificaciones) return;
        try {
            const desde = new Date(Date.now() - HORAS_ENTRE_AVISOS_OTA * 60 * 60 * 1000);
            if (await this.notificaciones.seEmitioDesde("fallo_ota", desde)) return;

            await this.notificaciones.notificarRol("admin", {
                tipo: "fallo_ota",
                preferencia: "fallosOTA",
                titulo: "Un celular no pudo actualizar el modelo",
                descripcion: `Falló la actualización a la versión ${version}. Revisa el panel de telemetría.`,
            });
        } catch (error) {
            // El evento ya quedó guardado: un aviso fallido no debe devolver error a la app
            this.logger.warn(
                `No se pudo avisar del fallo OTA: ${error instanceof Error ? error.message : String(error)}`,
            );
        }
    }
}
