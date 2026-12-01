import { Controller, Get, Header, Query, ServiceUnavailableException, StreamableFile, UseGuards } from "@nestjs/common";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";
import { Throttle } from "@nestjs/throttler";
import { DataSource } from "typeorm";
import { Readable } from "node:stream";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { JwtAuthGuard } from "../../../common/guards/jwt-auth.guard";
import { RolesGuard } from "../../../common/guards/roles.guard";
import { Roles } from "../../../common/decorators/roles.decorator";
import { AuditoriaSistemaService } from "../application/auditoria.service";
import { DatasetReentrenamientoService } from "../application/dataset.service";

// La versión sale del package.json que acompaña al programa (en la nube, /app/package.json)
const { version } = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf-8")) as { version: string };

export class ConsultarAuditoriaDto {
    @IsOptional() @Type(() => Number) @IsInt() @Min(1) pagina?: number;
    @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limite?: number;
    @IsOptional() @IsIn(["modelos", "reglas", "ubicaciones", "vuelos"]) area?: string;
}

// RNF-OBS-02: para saber desde fuera si la API y su base de datos responden. Sin sesión y sin datos.
@Controller("salud")
export class SaludController {
    constructor(private readonly db: DataSource) {}

    @Get()
    async salud() {
        try {
            await this.db.query("SELECT 1");
        } catch {
            throw new ServiceUnavailableException("La base de datos no responde.");
        }
        return { estado: "ok" };
    }
}

@Controller("sistema")
@UseGuards(JwtAuthGuard, RolesGuard)
export class SistemaController {
    // RF-AJU-04: lo que muestra «Información del sistema» en Ajustes
    @Get("info")
    @Roles("admin", "agronomo")
    info() {
        return {
            version,
            entorno: process.env.NODE_ENV === "production" ? "Producción" : "Desarrollo",
            soporte: process.env.SOPORTE_CONTACTO?.trim() || null,
            iniciadoEn: new Date(Date.now() - process.uptime() * 1000).toISOString(),
        };
    }
}

@Controller("auditoria")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin")
export class AuditoriaController {
    constructor(private readonly auditoria: AuditoriaSistemaService) {}

    @Get()
    async listar(@Query() dto: ConsultarAuditoriaDto) {
        return await this.auditoria.listar(dto.pagina ?? 1, dto.limite ?? 20, dto.area);
    }
}

// RF-MOD-08 y RF-MAP-07: fotos diagnosticadas para reentrenar, sin datos personales ni metadatos
@Controller("datasets/reentrenamiento")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("admin")
export class DatasetController {
    constructor(private readonly dataset: DatasetReentrenamientoService) {}

    @Get("resumen")
    async resumen() {
        return await this.dataset.resumen();
    }

    @Get()
    @Throttle({ usuario: { limit: 4, ttl: 60_000 } })
    @Header("Cache-Control", "private, no-store")
    async descargar() {
        const trozos = await this.dataset.exportar();
        return new StreamableFile(Readable.from(trozos), {
            type: "application/zip",
            disposition: 'attachment; filename="dataset-reentrenamiento.zip"',
        });
    }
}
