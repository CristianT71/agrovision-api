import type { DataSource } from "typeorm";
import type { AjustesService } from "../../ajustes/application/use-cases/ajustes.service";
import { aniosDeRetencion } from "../../ajustes/domain/ajustes";
import type { IAlmacenamientoArchivos } from "../../../common/almacenamiento/almacenamiento.port";
import { RetencionSolicitudesService } from "./retencion.service";
import { CrearNotificacionesService } from "../../notificaciones/application/use-cases/crear-notificaciones.service";
import type { INotificacionRepository } from "../../notificaciones/domain/ports/out/notificacion.repository";

jest.mock("uuid", () => ({ v4: () => crypto.randomUUID() }));

describe("retención de solicitudes", () => {
    const consultas: string[] = [];
    let ids: { id: string }[];
    const tx = {
        query: jest.fn((sql: string) => {
            consultas.push(sql);
            if (sql.includes("FOR UPDATE")) return Promise.resolve(ids);
            if (sql.startsWith("SELECT ruta")) return Promise.resolve([{ ruta: "solicitudes/a.jpg" }]);
            return Promise.resolve([]);
        }),
    };
    const db = { transaction: (f: (t: typeof tx) => unknown) => f(tx) } as unknown as DataSource;
    const eliminarPrivado = jest.fn().mockResolvedValue(undefined);

    const servicio = (retencionSolicitudes: string) =>
        new RetencionSolicitudesService(
            db,
            { obtenerSistema: () => Promise.resolve({ retencionSolicitudes }) } as unknown as AjustesService,
            { eliminarPrivado } as unknown as IAlmacenamientoArchivos,
        );

    beforeEach(() => {
        consultas.length = 0;
        ids = [{ id: "s-1" }];
        jest.clearAllMocks();
    });

    it("solo entiende los plazos ofrecidos; cualquier otra cosa no borra", () => {
        expect(aniosDeRetencion("Nunca borrar")).toBeNull();
        expect(aniosDeRetencion("2 años")).toBe(2);
        expect(aniosDeRetencion("3 días")).toBeNull();
        expect(aniosDeRetencion("")).toBeNull();
    });

    it("con «Nunca borrar» no consulta ni borra nada", async () => {
        expect(await servicio("Nunca borrar").aplicar()).toBe(0);
        expect(tx.query).not.toHaveBeenCalled();
    });

    it("borra solo las cerradas más antiguas que el plazo, y sus archivos", async () => {
        expect(await servicio("2 años").aplicar(new Date("2026-12-01T00:00:00Z"))).toBe(1);

        const [sql, parametros] = tx.query.mock.calls[0] as unknown as [string, Date[]];
        expect(sql).toContain("estado IN ('Resuelta', 'Descartada')");
        expect(parametros[0].getUTCFullYear()).toBe(2024);
        expect(consultas.some((c) => c.startsWith("DELETE FROM solicitudes"))).toBe(true);
        expect(eliminarPrivado).toHaveBeenCalledWith("solicitudes/a.jpg");
    });

    it("sin solicitudes vencidas no ejecuta ningún borrado", async () => {
        ids = [];
        expect(await servicio("1 año").aplicar()).toBe(0);
        expect(consultas.some((c) => c.startsWith("DELETE"))).toBe(false);
    });
});

describe("avisos según las preferencias", () => {
    const guardarVarias = jest.fn().mockResolvedValue(undefined);
    const apagaron = jest.fn().mockResolvedValue(new Set(["admin-2"]));
    const servicio = new CrearNotificacionesService(
        { guardarVarias } as unknown as INotificacionRepository,
        {
            listarIdsActivosPorRol: () => Promise.resolve(["admin-1", "admin-2"]),
            obtenerCorreosDeAviso: () => Promise.resolve([]),
        },
        { enviar: jest.fn() },
        { apagaron },
    );
    const aviso = { tipo: "despliegue_modelo" as const, titulo: "Modelo", descripcion: "Cambió" };

    beforeEach(() => jest.clearAllMocks());

    it("no avisa a quien apagó ese evento", async () => {
        expect(await servicio.notificarRol("admin", { ...aviso, preferencia: "despliegues" })).toBe(1);
        expect(apagaron).toHaveBeenCalledWith(["admin-1", "admin-2"], "despliegues");
    });

    it("un aviso sin interruptor llega a todos", async () => {
        expect(await servicio.notificarRol("admin", aviso)).toBe(2);
        expect(apagaron).not.toHaveBeenCalled();
    });
});
