// Avisa a los administradores cuando cambia lo que reciben los celulares
export interface INotificadorDespliegues {
    avisar(titulo: string, descripcion: string): Promise<void>;
}

export const NOTIFICADOR_DESPLIEGUES = "NOTIFICADOR_DESPLIEGUES";
