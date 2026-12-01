import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";

export interface RegistroAuditoriaVista {
    id: string;
    area: "modelos" | "reglas" | "ubicaciones" | "vuelos";
    accion: string;
    detalle: string | null;
    actor: string;
    fecha: Date;
}

// Las cuatro auditorías del sistema en una sola lista. Solo lectura: nada aquí permite cambiarlas.
const REGISTROS = `
    SELECT id, 'modelos' AS area, accion, motivo AS detalle, actor_usuario_id AS actor_id, fecha FROM auditoria_modelos
    UNION ALL SELECT id, 'reglas', accion, NULL, actor_usuario_id, fecha FROM auditoria_reglas_zona
    UNION ALL SELECT id, 'ubicaciones', accion, resultados::text || ' resultados', actor_usuario_id, fecha
              FROM auditoria_ubicaciones
    UNION ALL SELECT id, 'vuelos', accion, NULL, actor_usuario_id, fecha FROM auditoria_vuelos`;

@Injectable()
export class AuditoriaSistemaService {
    constructor(private readonly db: DataSource) {}

    async listar(
        pagina: number,
        limite: number,
        area?: string,
    ): Promise<{ items: RegistroAuditoriaVista[]; total: number; pagina: number; limite: number }> {
        const filtro = area ?? null;
        const [{ total }]: { total: string }[] = await this.db.query(
            `SELECT count(*) AS total FROM (${REGISTROS}) r WHERE $1::text IS NULL OR r.area = $1`,
            [filtro],
        );
        const items: RegistroAuditoriaVista[] = await this.db.query(
            `SELECT r.id, r.area, r.accion, r.detalle, r.fecha,
                    COALESCE(g.nombre, CASE u.rol WHEN 'admin' THEN 'Administrador ' || right(u.telefono, 4)
                                                  ELSE 'Cuenta eliminada' END) AS actor
             FROM (${REGISTROS}) r
             LEFT JOIN usuarios u ON u.id = r.actor_id
             LEFT JOIN agronomos g ON g.usuario_id = r.actor_id
             WHERE $1::text IS NULL OR r.area = $1
             ORDER BY r.fecha DESC, r.id
             LIMIT $2 OFFSET $3`,
            [filtro, limite, (pagina - 1) * limite],
        );

        return { items, total: Number(total), pagina, limite };
    }
}
