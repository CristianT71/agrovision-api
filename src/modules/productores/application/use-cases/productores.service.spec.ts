import { ConflictException, NotFoundException } from "@nestjs/common";
import { CompletarPerfilProductorService } from "./completar-perfil-productor.service";
import { ListarProductoresService } from "./listar-productores.service";
import { ObtenerProductorService } from "./obtener-productor.service";
import { ValidarProductorService } from "./validar-productor.service";
import { ConsentimientoProductorService } from "./consentimiento-productor.service";
import { Productor } from "../../domain/entities/productor.entity";
import type { IProductorRepository } from "../../domain/ports/out/productor.repository";
import { ReglaNegocioError } from "../../../../common/errors/regla-negocio.error";
import { escaparLike } from "../../../../common/utils/escapar-like";

// uuid se publica como ESM y Jest no lo carga: se reemplaza por el generador nativo
jest.mock("uuid", () => ({ v4: () => crypto.randomUUID() }));

const PERFIL = {
    usuarioId: "u-1",
    telefono: "+573114528801",
    nombre: " Carlos Arango ",
    finca: "La Esperanza",
    vereda: "El Cedro",
    municipio: "Pitalito",
};

const crearProductor = (consentimiento: boolean) => Productor.registrar({ id: "p-1", ...PERFIL, consentimiento });

describe("Productores - casos de uso", () => {
    let productor: Productor | null;
    let guardar: jest.Mock<Promise<Productor>, [Productor]>;
    let guardarConsentimiento: jest.Mock<Promise<boolean>, [Productor]>;
    let guardarValidacion: jest.Mock<Promise<boolean>, [Productor]>;
    let repositorio: IProductorRepository;
    let obtener: ObtenerProductorService;

    beforeEach(() => {
        productor = null;
        guardar = jest.fn((p: Productor) => Promise.resolve(p));
        guardarConsentimiento = jest.fn<Promise<boolean>, [Productor]>(() => Promise.resolve(true));
        guardarValidacion = jest.fn<Promise<boolean>, [Productor]>(() => Promise.resolve(true));
        repositorio = {
            findById: () => Promise.resolve(productor),
            findByUsuarioId: () => Promise.resolve(productor),
            findByTelefono: () => Promise.resolve(productor),
            findAll: () => Promise.resolve([]),
            listarPagina: () => Promise.resolve({ total: 0, datos: [] }),
            guardar,
            guardarConsentimiento,
            guardarValidacion,
        };
        obtener = new ObtenerProductorService(repositorio);
    });

    it("completa el perfil con los datos del token y fecha el consentimiento", async () => {
        const creado = await new CompletarPerfilProductorService(repositorio).ejecutar({
            ...PERFIL,
            consentimiento: true,
        });

        expect(creado.usuarioId).toBe("u-1");
        expect(creado.nombre).toBe("Carlos Arango");
        expect(creado.estado).toBe("registrado");
        expect(creado.fechaConsentimiento).toBeInstanceOf(Date);
    });

    it("no deja completar el perfil dos veces", async () => {
        productor = crearProductor(false);

        await expect(
            new CompletarPerfilProductorService(repositorio).ejecutar({ ...PERFIL, consentimiento: false }),
        ).rejects.toBeInstanceOf(ConflictException);
    });

    it("responde 404 si el productor no existe", async () => {
        await expect(obtener.ejecutar({ id: "p-x" })).rejects.toBeInstanceOf(NotFoundException);
    });

    it("no valida dos veces al mismo productor", async () => {
        productor = crearProductor(false);
        productor.validar();

        await expect(new ValidarProductorService(repositorio, obtener).ejecutar("p-1")).rejects.toBeInstanceOf(
            ReglaNegocioError,
        );
        expect(guardar).not.toHaveBeenCalled();
    });

    it("revoca el consentimiento solo con confirmación explícita (RF-10.3)", async () => {
        productor = crearProductor(true);
        const servicio = new ConsentimientoProductorService(repositorio, obtener);

        await expect(servicio.revocar({ id: "p-1" }, false)).rejects.toBeInstanceOf(ReglaNegocioError);

        const revocado = await servicio.revocar({ id: "p-1" }, true);
        expect(revocado.consentimiento).toBe(false);
        expect(revocado.permiteUsoDeFotos()).toBe(false);
    });

    it("validar escribe solo el estado, sin reescribir el perfil ni el consentimiento", async () => {
        productor = crearProductor(true);

        const validado = await new ValidarProductorService(repositorio, obtener).ejecutar("p-1");

        expect(validado.estado).toBe("validado");
        expect(guardarValidacion).toHaveBeenCalledTimes(1);
        expect(guardar).not.toHaveBeenCalled();
    });

    it("validar responde conflicto si otra operación cambió al productor entretanto", async () => {
        productor = crearProductor(false);
        guardarValidacion.mockResolvedValue(false);

        await expect(new ValidarProductorService(repositorio, obtener).ejecutar("p-1")).rejects.toBeInstanceOf(
            ConflictException,
        );
    });

    it("revocar responde conflicto si el consentimiento cambió entre la lectura y la escritura", async () => {
        productor = crearProductor(true);
        guardarConsentimiento.mockResolvedValue(false);

        await expect(
            new ConsentimientoProductorService(repositorio, obtener).revocar({ id: "p-1" }, true),
        ).rejects.toBeInstanceOf(ConflictException);
        expect(guardar).not.toHaveBeenCalled();
    });

    it("la búsqueda trata % y _ como texto literal", () => {
        expect(escaparLike("50%_café\\")).toBe("50\\%\\_café\\\\");
    });

    describe("listado paginado (RNF-03.1)", () => {
        const pedir = async (consulta: Parameters<ListarProductoresService["ejecutar"]>[0]) => {
            const listarPagina = jest.fn(() => Promise.resolve({ total: 10003, datos: [] as Productor[] }));
            const resultado = await new ListarProductoresService({ ...repositorio, listarPagina }).ejecutar(consulta);
            return { resultado, listarPagina };
        };

        it("sin parámetros devuelve la primera página de 20", async () => {
            const { resultado, listarPagina } = await pedir({});
            expect(listarPagina).toHaveBeenCalledWith({}, 1, 20);
            expect(resultado).toMatchObject({ total: 10003, pagina: 1, limite: 20 });
        });

        it("nunca entrega más de 100 por página ni páginas menores que 1", async () => {
            const { resultado, listarPagina } = await pedir({ pagina: 0, limite: 5000, municipio: "Pitalito" });
            expect(listarPagina).toHaveBeenCalledWith({ municipio: "Pitalito" }, 1, 100);
            expect(resultado).toMatchObject({ pagina: 1, limite: 100 });
        });
    });
});
