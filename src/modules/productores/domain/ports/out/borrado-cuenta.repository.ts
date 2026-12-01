// Borra todo lo que identifica a un productor. Devuelve las rutas de los archivos privados que
// quedaron sin dueño, para eliminarlos del disco una vez confirmada la transacción.
export interface IBorradoCuentaRepository {
    borrarProductor(usuarioId: string): Promise<{ borrada: boolean; archivos: string[] }>;
}

export const BORRADO_CUENTA_REPOSITORY = "BORRADO_CUENTA_REPOSITORY";
