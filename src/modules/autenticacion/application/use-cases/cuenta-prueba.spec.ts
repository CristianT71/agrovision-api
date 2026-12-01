import { leerCuentaPrueba } from "./cuenta-prueba";

describe("leerCuentaPrueba", () => {
    it("no activa nada si no se definen las variables", () => {
        expect(leerCuentaPrueba({})).toBeNull();
        expect(leerCuentaPrueba({ telefono: " ", codigo: "" })).toBeNull();
    });

    it("normaliza el número y quita espacios del código", () => {
        expect(leerCuentaPrueba({ telefono: "57 300 123 4567", codigo: " 482913 " })).toEqual({
            telefono: "+573001234567",
            codigo: "482913",
        });
    });

    it.each([
        [{ codigo: "482913" }, "OTP_PRUEBA_TELEFONO"],
        [{ telefono: "123", codigo: "482913" }, "OTP_PRUEBA_TELEFONO"],
        [{ telefono: "+573001234567" }, "OTP_PRUEBA_CODIGO"],
        [{ telefono: "+573001234567", codigo: "12345" }, "OTP_PRUEBA_CODIGO"],
    ])("falla al arrancar si está a medias o mal escrita: %o", (entorno, variable) => {
        expect(() => leerCuentaPrueba(entorno)).toThrow(variable);
    });
});
