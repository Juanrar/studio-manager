ALTER TABLE "pago" ADD COLUMN "reactivo_al_alumno" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "pago" SET "reactivo_al_alumno" = true
WHERE EXISTS (
	SELECT 1 FROM "cambio_estado_alumno" AS "cambio"
	WHERE "cambio"."alumno_id" = "pago"."alumno_id"
		AND "cambio"."activo"
		AND "cambio"."registrado_en" = "pago"."fecha"
		AND "cambio"."registrado_por" = "pago"."registrado_por"
);
