import { Module } from "@nestjs/common";
import { AlmacenamientoModule } from "../../common/almacenamiento/almacenamiento.module";
import { AjustesModule } from "../ajustes/ajustes.module";
import { AuditoriaSistemaService } from "./application/auditoria.service";
import { DatasetReentrenamientoService } from "./application/dataset.service";
import { RetencionSolicitudesService } from "./application/retencion.service";
import {
    AuditoriaController,
    DatasetController,
    SaludController,
    SistemaController,
} from "./infrastructure/plataforma.controller";

// Funciones transversales de la plataforma: salud, información, auditoría, dataset y retención
@Module({
    imports: [AlmacenamientoModule, AjustesModule],
    controllers: [SaludController, SistemaController, AuditoriaController, DatasetController],
    providers: [AuditoriaSistemaService, DatasetReentrenamientoService, RetencionSolicitudesService],
})
export class PlataformaModule {}
