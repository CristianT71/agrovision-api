import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { AjustesService } from "../../../../../../ajustes/application/use-cases/ajustes.service";

// Las imágenes de un lote salen hacia un proveedor externo de IA: solo si quien las envía lo aceptó
@Injectable()
export class ConsentimientoIaGuard implements CanActivate {
    constructor(private readonly ajustes: AjustesService) {}

    async canActivate(contexto: ExecutionContext): Promise<boolean> {
        const { user } = contexto.switchToHttp().getRequest<{ user: { id: string; rol: string } }>();
        const preferencias = await this.ajustes.obtenerPersonales(user.id, user.rol);
        if (preferencias.aceptaImagenesIa !== true) {
            throw new ForbiddenException(
                "Antes de usar el asistente debes aceptar el envío de imágenes al proveedor de IA.",
            );
        }
        return true;
    }
}
