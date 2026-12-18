-- Cada clase guarda su titular. Generada con drizzle-kit y editada a mano: las clases que ya existen
-- copian el titular actual de su horario. Las clases únicas quedan sin titular.

ALTER TABLE "clase" ADD COLUMN "profesor_titular_id" bigint;--> statement-breakpoint
ALTER TABLE "clase" ADD CONSTRAINT "clase_profesor_titular_id_profesor_id_fk" FOREIGN KEY ("profesor_titular_id") REFERENCES "public"."profesor"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
UPDATE "clase" SET "profesor_titular_id" = "horario"."profesor_id"
FROM "horario"
WHERE "horario"."id" = "clase"."horario_id";
