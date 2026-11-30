import { MigrationInterface, QueryRunner } from "typeorm";

// El modelo 3.0.0 responde con estos identificadores (pest_id de sus etiquetas). Las fichas se crearon desde
// el panel con un id automático "Pest_<uuid>", así que la app no las encontraba y el análisis terminaba en error.
export class IdsCatalogoDelModelo1794100000000 implements MigrationInterface {
    name = "IdsCatalogoDelModelo1794100000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        const ids = [
            ["Deficiencia de Boro-B", "Deficiencia_Boro"],
            ["Deficiencia de Calcio-Ca", "Deficiencia_Calcio"],
            ["Deficiencia de Hierro-Fe", "Deficiencia_Hierro"],
            ["Deficiencia de Nitrógeno-N", "Deficiencia_Nitrogeno"],
            ["Deficiencia de Fósforo-P", "Deficiencia_Fosforo"],
            ["Deficiencia de Magnesio-Mg", "Deficiencia_Magnesio"],
            ["Deficiencia de Manganeso-Mn", "Deficiencia_Manganeso"],
            ["Deficiencia de Zinc-Zn", "Deficiencia_Zinc"],
            ["Hormigas (hormigueros)", "Hormigas_hormigueros"],
        ];

        // El id de catálogo es inmutable por disparador: se suspende solo para esta corrección
        await queryRunner.query(`ALTER TABLE plagas DISABLE TRIGGER tr_plagas_catalogo_actualizar`);
        for (const [nombre, catalogId] of ids) {
            // En la misma sentencia queda la baja del id anterior, para que los celulares retiren esa ficha.
            // Donde la ficha no exista o ya tenga el id correcto no se hace nada.
            await queryRunner.query(
                `WITH vieja AS (
                    SELECT id, catalog_id FROM plagas
                    WHERE nombre_comun = $1 AND catalog_id LIKE 'Pest\\_%'
                      AND NOT EXISTS (SELECT 1 FROM plagas WHERE catalog_id = $2)
                    LIMIT 1
                ), nueva AS (
                    UPDATE plagas p SET catalog_id = $2, catalog_version = p.catalog_version + 1,
                           updated_at = date_trunc('milliseconds', clock_timestamp())
                    FROM vieja WHERE p.id = vieja.id
                    RETURNING vieja.catalog_id AS anterior
                )
                INSERT INTO plagas_catalogo_bajas (catalog_id, deleted_at)
                SELECT anterior, date_trunc('milliseconds', clock_timestamp()) FROM nueva
                ON CONFLICT (catalog_id) DO UPDATE SET deleted_at = EXCLUDED.deleted_at`,
                [nombre, catalogId],
            );
        }
        await queryRunner.query(`ALTER TABLE plagas ENABLE TRIGGER tr_plagas_catalogo_actualizar`);
    }

    // Volver a los ids automáticos dejaría otra vez la app sin esas fichas
    public async down(): Promise<void> {}
}
