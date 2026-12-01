import { Inject, Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
    BORRADO_CUENTA_REPOSITORY,
    type IBorradoCuentaRepository,
} from "../../domain/ports/out/borrado-cuenta.repository";
import {
    ALMACENAMIENTO_ARCHIVOS,
    type IAlmacenamientoArchivos,
} from "../../../../common/almacenamiento/almacenamiento.port";

// Derecho a suprimir los datos (Ley 1581) y requisito de Google Play: el productor elimina su cuenta
@Injectable()
export class EliminarCuentaProductorService {
    private readonly logger = new Logger(EliminarCuentaProductorService.name);

    constructor(
        @Inject(BORRADO_CUENTA_REPOSITORY)
        private readonly cuentas: IBorradoCuentaRepository,
        @Inject(ALMACENAMIENTO_ARCHIVOS)
        private readonly almacenamiento: IAlmacenamientoArchivos,
    ) {}

    async ejecutar(usuarioId: string): Promise<void> {
        const { borrada, archivos } = await this.cuentas.borrarProductor(usuarioId);
        if (!borrada) throw new NotFoundException("La cuenta no existe o ya fue eliminada.");

        // Los datos ya no están: un archivo que no se pueda borrar se registra, no revierte la eliminación
        const resultados = await Promise.allSettled(archivos.map((ruta) => this.almacenamiento.eliminarPrivado(ruta)));
        const fallidos = resultados.filter((r) => r.status === "rejected").length;
        if (fallidos > 0) this.logger.error(`Cuenta eliminada, pero quedaron ${fallidos} archivos sin borrar.`);
    }
}
