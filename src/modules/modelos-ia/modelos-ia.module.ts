import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";

import { TypeOrmModeloIaEntity } from "./infrastructure/adapters/out/persistence/typeorm-modelo-ia.entity";
import { TypeOrmMetricaModeloEntity } from "./infrastructure/adapters/out/persistence/typeorm-metrica-modelo.entity";
import { TypeOrmAuditoriaModeloEntity } from "./infrastructure/adapters/out/persistence/typeorm-auditoria-modelo.entity";
import { TypeOrmModeloIaRepository } from "./infrastructure/adapters/out/persistence/typeorm-modelo-ia.repository";
import { Ed25519FirmadorModelosAdapter } from "./infrastructure/adapters/out/firmador/ed25519-firmador-modelos.adapter";
import { UrlsArtefactosAdapter } from "./infrastructure/adapters/out/urls/urls-artefactos.adapter";
import { TypeOrmConsultaAdopcionAdapter } from "./infrastructure/adapters/out/persistence/typeorm-consulta-adopcion.adapter";
import { ModelosController } from "./infrastructure/adapters/in/http/modelos.controller";
import { ManifiestoModelosController } from "./infrastructure/adapters/in/http/manifiesto-modelos.controller";
import { AlmacenamientoModule } from "../../common/almacenamiento/almacenamiento.module";

import { MODELO_IA_REPOSITORY } from "./domain/ports/out/modelo-ia.repository";
import { NOTIFICADOR_DESPLIEGUES } from "./domain/ports/out/notificador-despliegues.port";
import { NotificadorDesplieguesAdapter } from "./infrastructure/adapters/out/notificaciones/notificador-despliegues.adapter";
import { NotificacionesModule } from "../notificaciones/notificaciones.module";
import { FIRMADOR_MODELOS } from "./domain/ports/out/firmador-modelos.port";
import { URLS_ARTEFACTOS } from "./domain/ports/out/urls-artefactos.port";
import { CONSULTA_ADOPCION } from "./domain/ports/out/consulta-adopcion.port";

// Casos de uso
import { SubirModeloService } from "./application/use-cases/subir-modelo.service";
import { CompletarArtefactosService } from "./application/use-cases/completar-artefactos.service";
import { ListarModelosService } from "./application/use-cases/listar-modelos.service";
import { ObtenerModeloService } from "./application/use-cases/obtener-modelo.service";
import { RegistrarMetricasService } from "./application/use-cases/registrar-metricas.service";
import { CambiarCanalService } from "./application/use-cases/cambiar-canal.service";
import { ListarAuditoriaModeloService } from "./application/use-cases/listar-auditoria-modelo.service";
import { ActivarKillSwitchService } from "./application/use-cases/activar-kill-switch.service";
import { ObtenerManifiestoService } from "./application/use-cases/obtener-manifiesto.service";
import { DescargarArtefactoService } from "./application/use-cases/descargar-artefacto.service";

@Module({
    // Los artefactos van a almacenamiento privado y se firman con la clave de MODEL_SIGNING_PRIVATE_KEY.
    // La app los descarga por la superficie pública (ManifiestoModelosController).
    imports: [
        TypeOrmModule.forFeature([TypeOrmModeloIaEntity, TypeOrmMetricaModeloEntity, TypeOrmAuditoriaModeloEntity]),
        AlmacenamientoModule,
        ConfigModule,
        NotificacionesModule,
    ],
    controllers: [ModelosController, ManifiestoModelosController],
    providers: [
        SubirModeloService,
        CompletarArtefactosService,
        ListarModelosService,
        ObtenerModeloService,
        RegistrarMetricasService,
        CambiarCanalService,
        ListarAuditoriaModeloService,
        ActivarKillSwitchService,
        ObtenerManifiestoService,
        DescargarArtefactoService,
        {
            provide: NOTIFICADOR_DESPLIEGUES,
            useClass: NotificadorDesplieguesAdapter,
        },
        {
            provide: MODELO_IA_REPOSITORY,
            useClass: TypeOrmModeloIaRepository,
        },
        {
            provide: FIRMADOR_MODELOS,
            useClass: Ed25519FirmadorModelosAdapter,
        },
        {
            provide: URLS_ARTEFACTOS,
            useClass: UrlsArtefactosAdapter,
        },
        {
            provide: CONSULTA_ADOPCION,
            useClass: TypeOrmConsultaAdopcionAdapter,
        },
    ],
    // Las detecciones resuelven la versión que envía la app contra este inventario (RF-07.1)
    exports: [MODELO_IA_REPOSITORY],
})
export class ModelosIaModule {}
