import { Inject, Injectable } from "@nestjs/common";
import type { IListarProductoresUseCase } from "../../domain/ports/in/gestionar-productores.port";
import {
    LIMITE_POR_DEFECTO,
    MAX_LIMITE,
    PAGINA_POR_DEFECTO,
    PRODUCTOR_REPOSITORY,
    type ConsultaProductores,
    type IProductorRepository,
    type PaginaProductores,
} from "../../domain/ports/out/productor.repository";

@Injectable()
export class ListarProductoresService implements IListarProductoresUseCase {
    constructor(
        @Inject(PRODUCTOR_REPOSITORY)
        private readonly productorRepository: IProductorRepository,
    ) {}

    // RF-10.1 / RF-10.2: el administrador filtra por estado, consentimiento, municipio o texto.
    // RNF-03.1: siempre por páginas (por defecto 20, como máximo 100).
    async ejecutar(consulta: ConsultaProductores): Promise<PaginaProductores> {
        const { pagina: pedida, limite: pedido, ...filtros } = consulta;
        const pagina = Math.max(PAGINA_POR_DEFECTO, Math.trunc(pedida ?? PAGINA_POR_DEFECTO));
        const limite = Math.min(MAX_LIMITE, Math.max(1, Math.trunc(pedido ?? LIMITE_POR_DEFECTO)));
        const { total, datos } = await this.productorRepository.listarPagina(filtros, pagina, limite);
        return { datos, total, pagina, limite };
    }
}
