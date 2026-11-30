import type { RolUsuario } from "./usuario.entity";

// RNF-02.2: la sesión se cierra tras un tiempo SIN ENTRAR y cada uso reinicia la cuenta. Cada código
// nuevo es un SMS que se paga: por eso el panel dura 7 días y la app del productor, que trabaja en
// campo y a veces sin señal, 30 días.
const MINUTOS_INACTIVIDAD: Record<RolUsuario, number> = {
    admin: 7 * 24 * 60,
    agronomo: 7 * 24 * 60,
    productor: 30 * 24 * 60,
};

// Tope técnico del token firmado: quien usa la cuenta no vuelve a pedir código antes de un año.
// La sesión se puede revocar antes en el servidor (cerrar sesión o desactivar la cuenta).
const DIAS_MAXIMOS = 365;

export type MotivoSesionInvalida = "cerrada" | "inactividad" | "vencida";

// Sesión de login guardada en el servidor. Su id viaja en el token (jti): así la API puede
// cerrarla por inactividad o al cerrar sesión, aunque el token siga siendo válido en su firma.
export class SesionUsuario {
    constructor(
        public readonly id: string,
        public readonly usuarioId: string,
        public readonly rol: RolUsuario,
        public readonly creadaEn: Date,
        public readonly expiraEn: Date,
        public ultimaActividad: Date,
        public revocadaEn: Date | null = null,
    ) {}

    public static iniciar(datos: { id: string; usuarioId: string; rol: RolUsuario }): SesionUsuario {
        const ahora = new Date();
        const expiraEn = new Date(ahora.getTime() + DIAS_MAXIMOS * 24 * 60 * 60 * 1000);

        return new SesionUsuario(datos.id, datos.usuarioId, datos.rol, ahora, expiraEn, ahora);
    }

    // Segundos de vida del token: coinciden con el vencimiento de la sesión
    public segundosDeVida(): number {
        return Math.round((this.expiraEn.getTime() - this.creadaEn.getTime()) / 1000);
    }

    // Devuelve por qué la sesión ya no sirve, o null si sigue vigente.
    // minutosInactividadPanel es lo que configuró el administrador para el panel; la app del productor no lo usa.
    public motivoInvalida(ahora = new Date(), minutosInactividadPanel?: number): MotivoSesionInvalida | null {
        if (this.revocadaEn) return "cerrada";
        if (ahora >= this.expiraEn) return "vencida";

        const inactivoMs = ahora.getTime() - this.ultimaActividad.getTime();
        const minutos =
            this.rol === "productor" || minutosInactividadPanel === undefined
                ? MINUTOS_INACTIVIDAD[this.rol]
                : minutosInactividadPanel;
        if (inactivoMs > minutos * 60 * 1000) return "inactividad";

        return null;
    }

    // Guardar la actividad en cada petición llenaría la base de escrituras: basta cada minuto
    public necesitaRegistrarActividad(ahora = new Date()): boolean {
        return ahora.getTime() - this.ultimaActividad.getTime() >= 60 * 1000;
    }

    public revocar(ahora = new Date()): void {
        if (!this.revocadaEn) this.revocadaEn = ahora;
    }
}
