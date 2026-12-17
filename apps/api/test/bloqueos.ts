import { sql } from 'drizzle-orm';
import { db } from '../src/db/client.ts';

const TOPE_MS = 5000;

async function consultasEsperandoUnBloqueo(): Promise<number> {
  const filas = await db.execute<{ total: number }>(sql`
    select count(*)::int as total
    from pg_stat_activity
    where datname = current_database()
      and pid <> pg_backend_pid()
      and wait_event_type = 'Lock'
  `);
  return filas[0]?.total ?? 0;
}

export async function esperarConsultasBloqueadas(cantidad = 1): Promise<void> {
  const tope = performance.now() + TOPE_MS;
  while ((await consultasEsperandoUnBloqueo()) < cantidad) {
    if (performance.now() > tope) {
      throw new Error(`En ${TOPE_MS} ms no hubo ${cantidad} consultas esperando un bloqueo`);
    }
  }
}
