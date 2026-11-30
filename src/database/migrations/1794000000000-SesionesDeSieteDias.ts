import { MigrationInterface, QueryRunner } from "typeorm";

// La inactividad del panel pasa de minutos a días. Un valor guardado con las opciones anteriores
// ("30 minutos", "4 horas"…) se descarta para que rija el nuevo valor por defecto de 7 días.
export class SesionesDeSieteDias1794000000000 implements MigrationInterface {
    name = "SesionesDeSieteDias1794000000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`UPDATE "ajustes_sistema" SET "datos" = "datos" - 'expiracionSesion' WHERE "id" = 1`);
    }

    // El valor anterior no se conserva: al revertir rige el valor por defecto del código
    public async down(): Promise<void> {}
}
