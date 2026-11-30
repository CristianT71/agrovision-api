import { NotFoundException } from "@nestjs/common";
import { EliminarCuentaProductorService } from "./eliminar-cuenta-productor.service";
import type { IBorradoCuentaRepository } from "../../domain/ports/out/borrado-cuenta.repository";
import type { IAlmacenamientoArchivos } from "../../../../common/almacenamiento/almacenamiento.port";

describe("EliminarCuentaProductorService", () => {
    const eliminarPrivado = jest.fn<Promise<void>, [string]>();
    const almacenamiento = { eliminarPrivado } as unknown as IAlmacenamientoArchivos;
    const conResultado = (borrada: boolean, archivos: string[]): IBorradoCuentaRepository => ({
        borrarProductor: () => Promise.resolve({ borrada, archivos }),
    });

    beforeEach(() => eliminarPrivado.mockReset().mockResolvedValue(undefined));

    it("borra los datos y después los archivos que quedaron sin dueño", async () => {
        const servicio = new EliminarCuentaProductorService(conResultado(true, ["a.jpg", "b.pdf"]), almacenamiento);

        await servicio.ejecutar("u-1");

        expect(eliminarPrivado.mock.calls.map(([ruta]) => ruta)).toEqual(["a.jpg", "b.pdf"]);
    });

    it("un archivo que no se puede borrar no deshace la eliminación", async () => {
        eliminarPrivado.mockRejectedValueOnce(new Error("disco"));
        const servicio = new EliminarCuentaProductorService(conResultado(true, ["a.jpg", "b.jpg"]), almacenamiento);

        await expect(servicio.ejecutar("u-1")).resolves.toBeUndefined();
        expect(eliminarPrivado).toHaveBeenCalledTimes(2);
    });

    it("responde 404 si la cuenta no existe y no toca archivos", async () => {
        const servicio = new EliminarCuentaProductorService(conResultado(false, []), almacenamiento);

        await expect(servicio.ejecutar("u-x")).rejects.toBeInstanceOf(NotFoundException);
        expect(eliminarPrivado).not.toHaveBeenCalled();
    });
});
