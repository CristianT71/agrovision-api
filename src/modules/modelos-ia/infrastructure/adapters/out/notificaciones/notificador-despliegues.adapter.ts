import { Injectable, Logger } from "@nestjs/common";
import type { INotificadorDespliegues } from "../../../../domain/ports/out/notificador-despliegues.port";
import { CrearNotificacionesService } from "../../../../../notificaciones/application/use-cases/crear-notificaciones.service";

@Injectable()
export class NotificadorDesplieguesAdapter implements INotificadorDespliegues {
    private readonly logger = new Logger(NotificadorDesplieguesAdapter.name);

    constructor(private readonly notificaciones: CrearNotificacionesService) {}

    // El cambio del modelo ya está guardado: si el aviso falla no se revierte, solo se registra
    async avisar(titulo: string, descripcion: string): Promise<void> {
        try {
            await this.notificaciones.notificarRol("admin", {
                tipo: "despliegue_modelo",
                preferencia: "despliegues",
                titulo,
                descripcion,
            });
        } catch (error) {
            this.logger.warn(
                `No se pudo avisar del despliegue: ${error instanceof Error ? error.message : String(error)}`,
            );
        }
    }
}
