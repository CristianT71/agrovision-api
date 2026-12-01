import { UnauthorizedException } from "@nestjs/common";
import { SesionesService } from "./sesiones.service";
import { SesionUsuario } from "../../domain/entities/sesion-usuario.entity";
import { Usuario, type RolUsuario } from "../../domain/entities/usuario.entity";
import type { IUsuarioRepository } from "../../domain/ports/out/usuario.repository";
import type { ISesionUsuarioRepository } from "../../domain/ports/out/sesion-usuario.repository";

const MINUTO = 60 * 1000;

// Sesión creada hace "haceMinutos" y con su última actividad hace "inactivaMinutos"
const crearSesion = (rol: RolUsuario, haceMinutos: number, inactivaMinutos: number) => {
    const ahora = Date.now();
    const creadaEn = new Date(ahora - haceMinutos * MINUTO);
    const expiraEn = new Date(creadaEn.getTime() + 365 * 24 * 60 * MINUTO);
    return new SesionUsuario("s-1", "u-1", rol, creadaEn, expiraEn, new Date(ahora - inactivaMinutos * MINUTO));
};

describe("SesionesService", () => {
    let sesion: SesionUsuario | null;
    let registrarActividad: jest.Mock<Promise<void>, [string, Date]>;
    let revocar: jest.Mock<Promise<void>, [string, Date]>;
    let servicio: SesionesService;
    let minutosPanel: number;
    let consultasPolitica: jest.Mock<Promise<number>, []>;
    let usuario: Usuario | null;

    beforeEach(() => {
        sesion = crearSesion("agronomo", 10, 5);
        registrarActividad = jest.fn<Promise<void>, [string, Date]>(() => Promise.resolve());
        revocar = jest.fn<Promise<void>, [string, Date]>(() => Promise.resolve());

        const repositorio: ISesionUsuarioRepository = {
            crear: jest.fn(),
            findById: () => Promise.resolve(sesion),
            registrarActividad,
            revocar,
        };
        minutosPanel = 30;
        consultasPolitica = jest.fn<Promise<number>, []>(() => Promise.resolve(minutosPanel));
        usuario = new Usuario("u-1", "+573001112233", "agronomo", "activo", new Date());
        const usuarios = { findById: () => Promise.resolve(usuario) } as unknown as IUsuarioRepository;
        servicio = new SesionesService(repositorio, { minutosInactividadPanel: consultasPolitica }, usuarios);
    });

    it("acepta una sesión con actividad reciente y renueva su actividad", async () => {
        await servicio.verificar("s-1");

        expect(registrarActividad).toHaveBeenCalledWith("s-1", expect.any(Date));
    });

    it("rechaza una sesión abierta si la cuenta se desactivó después de crearla", async () => {
        usuario!.estado = "inactivo";

        await expect(servicio.verificar("s-1")).rejects.toBeInstanceOf(UnauthorizedException);
        expect(registrarActividad).not.toHaveBeenCalled();
    });

    it("rechaza una sesión cuyo usuario ya no existe", async () => {
        usuario = null;

        await expect(servicio.verificar("s-1")).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("no escribe en la base si la última actividad fue hace menos de un minuto", async () => {
        sesion = crearSesion("agronomo", 10, 0);

        await servicio.verificar("s-1");

        expect(registrarActividad).not.toHaveBeenCalled();
    });

    it("una petición de sondeo no renueva la actividad de la sesión", async () => {
        await servicio.verificar("s-1", { esSondeo: true });

        expect(registrarActividad).not.toHaveBeenCalled();
    });

    it("un sondeo con la sesión vencida por inactividad sigue siendo rechazado", async () => {
        minutosPanel = 30;
        sesion = crearSesion("admin", 60, 31);

        await expect(servicio.verificar("s-1", { esSondeo: true })).rejects.toThrow("inactividad");
    });

    it("cierra la sesión del panel tras el tiempo configurado sin actividad (RNF-02.2)", async () => {
        minutosPanel = 7 * 24 * 60;
        sesion = crearSesion("admin", 8 * 24 * 60, 7 * 24 * 60 + 1);

        await expect(servicio.verificar("s-1")).rejects.toThrow("inactividad");
    });

    it("con 7 días mantiene una sesión creada hace un mes si se usó hace 6 días y reinicia la cuenta", async () => {
        minutosPanel = 7 * 24 * 60;
        sesion = crearSesion("agronomo", 30 * 24 * 60, 6 * 24 * 60);

        await expect(servicio.verificar("s-1")).resolves.toBeUndefined();
        expect(registrarActividad).toHaveBeenCalled();
    });

    it("usa la inactividad configurada: con 15 minutos cierra una sesión inactiva hace 20", async () => {
        minutosPanel = 15;
        sesion = crearSesion("agronomo", 60, 20);

        await expect(servicio.verificar("s-1")).rejects.toThrow("inactividad");
    });

    it("usa la inactividad configurada: con 4 horas mantiene una sesión inactiva hace 2", async () => {
        minutosPanel = 240;
        sesion = crearSesion("admin", 180, 120);

        await expect(servicio.verificar("s-1")).resolves.toBeUndefined();
    });

    it("el ajuste del panel no cambia la sesión del productor ni la consulta", async () => {
        minutosPanel = 15;
        sesion = crearSesion("productor", 60, 20);

        await expect(servicio.verificar("s-1")).resolves.toBeUndefined();
        expect(consultasPolitica).not.toHaveBeenCalled();
    });

    it("la sesión del productor en la app no se cierra por 30 minutos sin actividad", async () => {
        sesion = crearSesion("productor", 60, 31);

        await expect(servicio.verificar("s-1")).resolves.toBeUndefined();
    });

    it("rechaza una sesión cerrada (RF-01.8)", async () => {
        sesion = crearSesion("agronomo", 10, 1);
        sesion.revocar();

        await expect(servicio.verificar("s-1")).rejects.toThrow("cerrada");
    });

    it("rechaza un token sin sesión en el servidor", async () => {
        sesion = null;

        await expect(servicio.verificar("s-x")).rejects.toBeInstanceOf(UnauthorizedException);
        await expect(servicio.verificar(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("cerrar sesión la revoca en el servidor", async () => {
        await servicio.cerrar("s-1");

        expect(revocar).toHaveBeenCalledWith("s-1", expect.any(Date));
    });

    it("el token dura un año: lo que cierra antes la sesión es la inactividad", () => {
        const panel = SesionUsuario.iniciar({ id: "a", usuarioId: "u", rol: "agronomo" });
        const app = SesionUsuario.iniciar({ id: "b", usuarioId: "u", rol: "productor" });

        expect(panel.segundosDeVida()).toBe(365 * 24 * 60 * 60);
        expect(app.segundosDeVida()).toBe(365 * 24 * 60 * 60);
    });
});
