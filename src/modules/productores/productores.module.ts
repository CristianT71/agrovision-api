import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { TypeOrmProductorEntity } from "./infrastructure/adapters/out/persistence/typeorm-productor.entity";
import { TypeOrmProductorRepository } from "./infrastructure/adapters/out/persistence/typeorm-productor.repository";
import { ProductoresController } from "./infrastructure/adapters/in/http/productores.controller";

import { PRODUCTOR_REPOSITORY } from "./domain/ports/out/productor.repository";
import { BORRADO_CUENTA_REPOSITORY } from "./domain/ports/out/borrado-cuenta.repository";
import { TypeOrmBorradoCuentaRepository } from "./infrastructure/adapters/out/persistence/typeorm-borrado-cuenta.repository";
import { EliminarCuentaProductorService } from "./application/use-cases/eliminar-cuenta-productor.service";
import { AlmacenamientoModule } from "../../common/almacenamiento/almacenamiento.module";

// Casos de uso
import { CompletarPerfilProductorService } from "./application/use-cases/completar-perfil-productor.service";
import { ListarProductoresService } from "./application/use-cases/listar-productores.service";
import { ObtenerProductorService } from "./application/use-cases/obtener-productor.service";
import { ValidarProductorService } from "./application/use-cases/validar-productor.service";
import { ConsentimientoProductorService } from "./application/use-cases/consentimiento-productor.service";

@Module({
    imports: [TypeOrmModule.forFeature([TypeOrmProductorEntity]), AlmacenamientoModule],
    controllers: [ProductoresController],
    providers: [
        CompletarPerfilProductorService,
        ListarProductoresService,
        ObtenerProductorService,
        ValidarProductorService,
        ConsentimientoProductorService,
        EliminarCuentaProductorService,
        { provide: BORRADO_CUENTA_REPOSITORY, useClass: TypeOrmBorradoCuentaRepository },
        {
            provide: PRODUCTOR_REPOSITORY,
            useClass: TypeOrmProductorRepository,
        },
    ],
    // Otros módulos necesitan el puerto (ej. consulta de productores desde solicitudes)
    exports: [PRODUCTOR_REPOSITORY],
})
export class ProductoresModule {}
