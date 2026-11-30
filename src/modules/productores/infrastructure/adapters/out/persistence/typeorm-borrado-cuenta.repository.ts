import { Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { IBorradoCuentaRepository } from "../../../../domain/ports/out/borrado-cuenta.repository";

type FilaRuta = { ruta: string };
type FilaId = { id: string };

// Todo en una transacción: o se borra la cuenta completa o no se borra nada. La telemetría es anónima y
// los registros de auditoría solo guardan identificadores, así que se conservan.
@Injectable()
export class TypeOrmBorradoCuentaRepository implements IBorradoCuentaRepository {
    constructor(private readonly db: DataSource) {}

    async borrarProductor(usuarioId: string): Promise<{ borrada: boolean; archivos: string[] }> {
        return await this.db.transaction(async (tx) => {
            const usuarios: FilaId[] = await tx.query(
                `SELECT id FROM usuarios WHERE id = $1 AND rol = 'productor' FOR UPDATE`,
                [usuarioId],
            );
            if (usuarios.length === 0) return { borrada: false, archivos: [] };

            const productores: FilaId[] = await tx.query(`SELECT id FROM productores WHERE usuario_id = $1`, [
                usuarioId,
            ]);
            const ids = productores.map((p) => p.id);
            const solicitudes: FilaId[] = await tx.query(
                `SELECT id FROM solicitudes WHERE productor_id = ANY($1::uuid[])`,
                [ids],
            );
            const idsSolicitud = solicitudes.map((s) => s.id);

            const archivos: FilaRuta[] = await tx.query(
                `SELECT ruta FROM fotos_solicitud WHERE solicitud_id = ANY($1::uuid[]) AND ruta IS NOT NULL
                 UNION ALL SELECT ruta FROM anexos_resolucion WHERE solicitud_id = ANY($1::uuid[])
                 UNION ALL SELECT a.ruta FROM adjuntos_mensaje a
                           JOIN mensajes m ON m.id = a.mensaje_id WHERE m.solicitud_id = ANY($1::uuid[])`,
                [idsSolicitud],
            );

            // Los avisos al equipo pueden nombrar al productor
            await tx.query(`DELETE FROM notificaciones WHERE referencia_id::text = ANY($1::text[])`, [
                [...idsSolicitud, ...ids],
            ]);
            // Fotos, anexos, mensajes y permisos de contacto caen en cascada con la solicitud
            await tx.query(`DELETE FROM solicitudes WHERE productor_id = ANY($1::uuid[])`, [ids]);
            await tx.query(`DELETE FROM detecciones_app WHERE productor_id = ANY($1::uuid[])`, [ids]);
            // Perfil, sesiones, códigos y ajustes caen en cascada con el usuario
            await tx.query(`DELETE FROM usuarios WHERE id = $1`, [usuarioId]);

            return { borrada: true, archivos: archivos.map((f) => f.ruta) };
        });
    }
}
