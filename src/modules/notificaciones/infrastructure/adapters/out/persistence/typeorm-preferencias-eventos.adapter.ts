import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { IPreferenciasEventos } from "../../../../domain/ports/out/preferencias-eventos.port";

@Injectable()
export class TypeOrmPreferenciasEventosAdapter implements IPreferenciasEventos {
    constructor(private readonly db: DataSource) {}

    async apagaron(usuarioIds: string[], preferencia: string): Promise<Set<string>> {
        const filas: { usuario_id: string }[] = await this.db.query(
            `SELECT usuario_id FROM ajustes_usuario WHERE usuario_id = ANY($1::uuid[]) AND datos ->> $2 = 'false'`,
            [usuarioIds, preferencia],
        );
        return new Set(filas.map((fila) => fila.usuario_id));
    }
}
