import { Equals, IsBoolean, IsIn, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from "class-validator";
import { Transform, Type } from "class-transformer";
import type { EstadoProductor } from "../../../../../domain/entities/productor.entity";
import {
    LIMITE_POR_DEFECTO,
    MAX_LIMITE,
    PAGINA_POR_DEFECTO,
} from "../../../../../domain/ports/out/productor.repository";

const ESTADOS_PRODUCTOR: EstadoProductor[] = ["registrado", "validado"];

// Lo envía la app móvil tras el primer login por OTP
export class CompletarPerfilProductorDto {
    @IsString({ message: "El nombre debe ser un texto." })
    @Length(3, 150, { message: "El nombre debe tener entre 3 y 150 caracteres." })
    nombre: string;

    @IsString({ message: "La finca debe ser un texto." })
    @Length(2, 150, { message: "La finca debe tener entre 2 y 150 caracteres." })
    finca: string;

    @IsString({ message: "La vereda debe ser un texto." })
    @Length(2, 100, { message: "La vereda debe tener entre 2 y 100 caracteres." })
    vereda: string;

    @IsString({ message: "El municipio debe ser un texto." })
    @Length(2, 100, { message: "El municipio debe tener entre 2 y 100 caracteres." })
    municipio: string;

    @IsBoolean({ message: "El consentimiento debe ser true o false." })
    consentimiento: boolean;
}

export class ConsultarProductoresDto {
    @IsOptional()
    @IsIn(ESTADOS_PRODUCTOR, { message: `El estado debe ser uno de: ${ESTADOS_PRODUCTOR.join(", ")}` })
    estado?: EstadoProductor;

    // Llega como texto en la query (?consentimiento=false también es un filtro válido)
    @IsOptional()
    @Transform(({ value }: { value: unknown }) => (value === "true" ? true : value === "false" ? false : value))
    @IsBoolean({ message: "consentimiento debe ser true o false" })
    consentimiento?: boolean;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    municipio?: string;

    // RF-03.5: texto libre sobre nombre o finca
    @IsOptional()
    @IsString()
    @MaxLength(150)
    busqueda?: string;

    // RNF-03.1: paginación en el servidor, igual que /solicitudes y /detecciones
    @IsOptional()
    @Type(() => Number)
    @IsInt({ message: "La página debe ser un número entero." })
    @Min(1, { message: "La página empieza en 1." })
    pagina: number = PAGINA_POR_DEFECTO;

    @IsOptional()
    @Type(() => Number)
    @IsInt({ message: "El límite debe ser un número entero." })
    @Min(1, { message: "El límite debe ser al menos 1." })
    @Max(MAX_LIMITE, { message: `El límite no puede superar ${MAX_LIMITE}.` })
    limite: number = LIMITE_POR_DEFECTO;
}

// RF-10.3: la revocación solo procede con confirmación explícita
export class RevocarConsentimientoDto {
    @Equals(true, { message: "Debes confirmar explícitamente la revocación del consentimiento." })
    confirmacion: boolean;
}

export class EliminarCuentaDto {
    // Borrar es irreversible: se exige confirmarlo de forma explícita
    @Equals(true, { message: "Confirma que quieres eliminar tu cuenta y tus datos." })
    confirmacion: boolean;
}
