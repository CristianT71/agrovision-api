import { normalizarTelefono } from "../../../../common/utils/telefono";

// Un solo número que entra con un código que no cambia y sin SMS. Es lo que pide Google Play para revisar
// una app con acceso por código: quien revisa no puede recibir un SMS en un celular colombiano.
// Solo sirve como productor; los demás números no se ven afectados.
export interface CuentaPrueba {
    telefono: string;
    codigo: string;
}

export const CUENTA_PRUEBA = "CUENTA_PRUEBA";

const SEIS_DIGITOS = /^\d{6}$/;

// Sin ninguna de las dos variables no hay cuenta de prueba. A medias o mal escritas, la API no arranca.
export function leerCuentaPrueba({ telefono, codigo }: { telefono?: string; codigo?: string }): CuentaPrueba | null {
    const numero = (telefono ?? "").trim();
    const clave = (codigo ?? "").trim();
    if (!numero && !clave) return null;

    const normalizado = normalizarTelefono(numero);
    if (!normalizado) {
        throw new Error("OTP_PRUEBA_TELEFONO no es un número válido (ejemplo: +573001234567).");
    }
    if (!SEIS_DIGITOS.test(clave)) {
        throw new Error("OTP_PRUEBA_CODIGO necesita exactamente 6 dígitos.");
    }

    return { telefono: normalizado, codigo: clave };
}
