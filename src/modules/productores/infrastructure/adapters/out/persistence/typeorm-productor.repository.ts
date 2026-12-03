import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { FindOptionsWhere, ILike, Repository } from "typeorm";
import { IProductorRepository, FiltrosProductor } from "../../../../domain/ports/out/productor.repository";
import { Productor, EstadoProductor } from "../../../../domain/entities/productor.entity";
import { TypeOrmProductorEntity } from "./typeorm-productor.entity";
import { escaparLike } from "../../../../../../common/utils/escapar-like";

@Injectable()
export class TypeOrmProductorRepository implements IProductorRepository {
    constructor(
        @InjectRepository(TypeOrmProductorEntity)
        private readonly repository: Repository<TypeOrmProductorEntity>,
    ) {}

    // Mapper: Convierte el Esquema de TypeORM a Entidad pura de Dominio
    private toDomain(entity: TypeOrmProductorEntity): Productor {
        return new Productor(
            entity.id,
            entity.usuarioId,
            entity.nombre,
            entity.finca,
            entity.vereda,
            entity.municipio,
            entity.telefono,
            entity.estado as EstadoProductor,
            entity.consentimiento,
            entity.fechaConsentimiento,
            entity.usuario?.politicaDatosVersion ?? null,
            entity.usuario?.politicaDatosFecha ?? null,
        );
    }

    async findById(id: string): Promise<Productor | null> {
        const entity = await this.repository.findOne({ where: { id }, relations: { usuario: true } });
        if (!entity) return null;

        return this.toDomain(entity);
    }

    async findByUsuarioId(usuarioId: string): Promise<Productor | null> {
        const entity = await this.repository.findOne({ where: { usuarioId } });
        if (!entity) return null;

        return this.toDomain(entity);
    }

    async findByTelefono(telefono: string): Promise<Productor | null> {
        const entity = await this.repository.findOne({ where: { telefono } });
        if (!entity) return null;

        return this.toDomain(entity);
    }

    private condiciones(filtros?: FiltrosProductor): FindOptionsWhere<TypeOrmProductorEntity> | FindOptionsWhere<TypeOrmProductorEntity>[] {
        const base: FindOptionsWhere<TypeOrmProductorEntity> = {};
        if (filtros?.estado) base.estado = filtros.estado;
        // "consentimiento" es booleano: false también es un filtro válido
        if (filtros?.consentimiento !== undefined) base.consentimiento = filtros.consentimiento;
        if (filtros?.municipio) base.municipio = filtros.municipio;

        // Búsqueda libre (RF-03.5): el OR entre nombre, finca, vereda y municipio se expresa como
        // un arreglo de condiciones, repitiendo en cada una el resto de filtros
        const patron = filtros?.busqueda ? `%${escaparLike(filtros.busqueda)}%` : null;
        return patron
            ? [
                  { ...base, nombre: ILike(patron) },
                  { ...base, finca: ILike(patron) },
                  { ...base, vereda: ILike(patron) },
                  { ...base, municipio: ILike(patron) },
              ]
            : base;
    }

    async findAll(filtros?: FiltrosProductor): Promise<Productor[]> {
        const entities = await this.repository.find({
            where: this.condiciones(filtros),
            relations: { usuario: true },
            order: { nombre: "ASC" },
        });

        return entities.map((entity) => this.toDomain(entity));
    }

    // RNF-03.1: el orden incluye el id para que dos productores con el mismo nombre no cambien de página
    async listarPagina(
        filtros: FiltrosProductor,
        pagina: number,
        limite: number,
    ): Promise<{ total: number; datos: Productor[] }> {
        const [entities, total] = await this.repository.findAndCount({
            where: this.condiciones(filtros),
            relations: { usuario: true },
            order: { nombre: "ASC", id: "ASC" },
            skip: (pagina - 1) * limite,
            take: limite,
        });

        return { total, datos: entities.map((entity) => this.toDomain(entity)) };
    }

    async guardar(productor: Productor): Promise<Productor> {
        // Mapper inverso: Convierte Entidad de Dominio a esquema persistible de TypeORM
        const saved = await this.repository.save({
            id: productor.id,
            usuarioId: productor.usuarioId,
            nombre: productor.nombre,
            finca: productor.finca,
            vereda: productor.vereda,
            municipio: productor.municipio,
            telefono: productor.telefono,
            estado: productor.estado,
            consentimiento: productor.consentimiento,
            fechaConsentimiento: productor.fechaConsentimiento,
        });

        return this.toDomain(saved);
    }

    async guardarConsentimiento(productor: Productor): Promise<boolean> {
        // UPDATE condicionado al valor anterior: una operación concurrente que ya lo cambió no se pisa
        const resultado = await this.repository.update(
            { id: productor.id, consentimiento: !productor.consentimiento },
            { consentimiento: productor.consentimiento, fechaConsentimiento: productor.fechaConsentimiento },
        );

        return (resultado.affected ?? 0) > 0;
    }

    async guardarValidacion(productor: Productor): Promise<boolean> {
        // Solo cambia el estado: validar no puede restaurar un consentimiento ya revocado
        const resultado = await this.repository.update(
            { id: productor.id, estado: "registrado" },
            { estado: productor.estado },
        );

        return (resultado.affected ?? 0) > 0;
    }
}
