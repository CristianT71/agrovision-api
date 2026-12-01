// Opciones cerradas de cada ajuste: son las mismas que ofrece el panel y las únicas que acepta la API.
export const ZONAS_HORARIAS = ["Bogotá (UTC−5)", "Ciudad de México (UTC−6)", "Lima (UTC−5)", "Quito (UTC−5)"] as const;
export const UMBRALES_PLAGA = ["3 casos/semana", "5 casos/semana", "8 casos/semana", "10 casos/semana"] as const;
export const CARGAS_MAXIMAS = ["5 casos", "10 casos", "15 casos", "Sin límite"] as const;
export const EXPIRACIONES = ["1 día", "7 días", "15 días", "30 días"] as const;
// Cuánto se conservan las solicitudes ya cerradas antes de borrarlas
export const RETENCIONES = ["Nunca borrar", "1 año", "2 años", "5 años"] as const;

// "2 años" -> 2; "Nunca borrar" (o cualquier valor desconocido) -> null: ante la duda no se borra nada
export function aniosDeRetencion(valor: string): number | null {
    return (RETENCIONES as readonly string[]).includes(valor) && /^\d/.test(valor) ? parseInt(valor, 10) : null;
}

// "10 casos" -> 10; "Sin límite" -> null
export function cargaMaximaComoNumero(valor: string): number | null {
    const numero = parseInt(valor, 10);
    return Number.isNaN(numero) ? null : numero;
}

// "8 casos/semana" -> 8
export function umbralPlagaComoNumero(valor: string): number {
    const numero = parseInt(valor, 10);
    return Number.isNaN(numero) ? parseInt(AJUSTES_SISTEMA_POR_DEFECTO.umbralPlagaNueva, 10) : numero;
}

// "1 día" -> 1440; "7 días" -> 10080
export function minutosDeExpiracion(valor: string): number {
    const numero = parseInt(valor, 10);
    const dias = Number.isNaN(numero) ? parseInt(AJUSTES_SISTEMA_POR_DEFECTO.expiracionSesion, 10) : numero;
    return dias * 24 * 60;
}

// ---------- Personales: cada cuenta tiene los suyos ----------

export interface AjustesPersonales {
    zonaHoraria: string;
    pushNavegador: boolean;
    // Eventos del administrador
    casosSinAsignar: boolean;
    alertaPlagaNueva: boolean;
    despliegues: boolean;
    fallosOTA: boolean;
    // El administrador acepta enviar imágenes de los lotes al proveedor de IA
    aceptaImagenesIa: boolean;
    // Eventos del agrónomo
    nuevasSolicitudes: boolean;
}

export const AJUSTES_PERSONALES_POR_DEFECTO: AjustesPersonales = {
    zonaHoraria: "Bogotá (UTC−5)",
    pushNavegador: true,
    casosSinAsignar: true,
    alertaPlagaNueva: true,
    despliegues: true,
    fallosOTA: true,
    aceptaImagenesIa: false,
    nuevasSolicitudes: true,
};

const COMUNES: (keyof AjustesPersonales)[] = ["zonaHoraria", "pushNavegador"];

// Qué ajustes personales existen para cada rol: un agrónomo no tiene los eventos del administrador
export const CLAVES_PERSONALES_POR_ROL: Record<string, (keyof AjustesPersonales)[]> = {
    admin: [...COMUNES, "casosSinAsignar", "alertaPlagaNueva", "despliegues", "fallosOTA", "aceptaImagenesIa"],
    agronomo: [...COMUNES, "nuevasSolicitudes"],
};

// ---------- Del sistema: uno solo para toda la plataforma, lo cambia el administrador ----------

export interface AjustesSistema {
    asignacionAutomatica: boolean;
    cargaMaximaAgronomo: string;
    umbralPlagaNueva: string;
    expiracionSesion: string;
    retencionSolicitudes: string;
}

export const AJUSTES_SISTEMA_POR_DEFECTO: AjustesSistema = {
    asignacionAutomatica: false,
    cargaMaximaAgronomo: "10 casos", // RF-08.4
    umbralPlagaNueva: "5 casos/semana", // RF-06.7
    expiracionSesion: "7 días", // RNF-02.2
    retencionSolicitudes: "Nunca borrar",
};
