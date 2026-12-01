export interface IPreferenciasEventos {
    // De esos usuarios, cuáles apagaron el aviso. Sin nada guardado, el aviso está encendido.
    apagaron(usuarioIds: string[], preferencia: string): Promise<Set<string>>;
}

export const PREFERENCIAS_EVENTOS = "PREFERENCIAS_EVENTOS";
