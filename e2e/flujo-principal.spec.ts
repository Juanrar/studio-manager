import { expect, test, type Page } from '@playwright/test';
import type { TableroDelMes } from '@studio/shared';
import { entrarALaApi } from './datos-de-ejemplo.ts';
import { ADMIN_E2E, URL_E2E } from './entorno.ts';

function hoyEnBuenosAires(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

function nombreDelDia(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-').map(Number) as [number, number, number];
  const diaUtc = new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay();
  return DIAS[diaUtc === 0 ? 6 : diaUtc - 1]!;
}

const formateadorPesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

function enPesos(monto: number): string {
  return formateadorPesos.format(monto).replace(/\s/g, '');
}

async function ingresosDelMes(periodo: string): Promise<number> {
  const api = await entrarALaApi(URL_E2E, ADMIN_E2E);
  const tablero = await api<TableroDelMes>(`/api/tablero?periodo=${periodo}`);
  return tablero.actual.ingresos;
}

async function irA(page: Page, pantalla: string) {
  await page.getByRole('navigation', { name: 'Menú' }).getByRole('link', { name: pantalla }).click();
}

async function crearAlumno(page: Page, nombre: string, apellido: string) {
  await irA(page, 'Alumnos');
  await page.getByRole('button', { name: 'Nuevo alumno' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Nuevo alumno' });
  await dialogo.getByLabel('Nombre', { exact: true }).fill(nombre);
  await dialogo.getByLabel('Apellido', { exact: true }).fill(apellido);
  await dialogo.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('link', { name: `${apellido}, ${nombre}` })).toBeVisible();
}

test('recepción de punta a punta: pago, asistencia, cobro en el acto y liquidación', async ({ page }) => {
  const hoy = hoyEnBuenosAires();
  const ingresosPrevios = await ingresosDelMes(hoy.slice(0, 7));

  await test.step('iniciar sesión', async () => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(ADMIN_E2E.email);
    await page.getByLabel('Contraseña').fill(ADMIN_E2E.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('heading', { name: 'Agenda de hoy' })).toBeVisible();
  });

  await test.step('dar de alta a un profesor con 50%', async () => {
    await irA(page, 'Profesores');
    await page.getByRole('button', { name: 'Nuevo profesor' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Nuevo profesor' });
    await dialogo.getByLabel('Nombre', { exact: true }).fill('Erik');
    await dialogo.getByLabel('Apellido', { exact: true }).fill('Zapata');
    await dialogo.getByLabel('Porcentaje por alumno (%)').fill('50');
    await dialogo.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('row', { name: /Zapata/ })).toContainText('50%');
  });

  await test.step('armar una clase para hoy', async () => {
    await irA(page, 'Horarios');
    await page.getByRole('button', { name: 'Nueva clase' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Nueva clase' });
    await dialogo.getByLabel('Estilo').fill('Hip-Hop');
    await dialogo.getByLabel('Día', { exact: true }).selectOption({ label: nombreDelDia(hoy) });
    await dialogo.getByLabel('Empieza').fill('19:00');
    await dialogo.getByLabel('Termina').fill('20:30');
    await dialogo.getByLabel('Profesor titular').selectOption({ label: 'Erik Zapata' });
    await dialogo.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByRole('heading', { name: nombreDelDia(hoy) })).toBeVisible();
  });

  await test.step('correr la clase de hoy una hora en la grilla y aplicarlo a todas las semanas', async () => {
    await irA(page, 'Grilla');
    const clase = page.getByRole('button', { name: /^Hip-Hop, 19:00 a 20:30/ });
    await clase.scrollIntoViewIfNeeded();
    const caja = (await clase.boundingBox())!;
    await page.mouse.move(caja.x + caja.width / 2, caja.y + 10);
    await page.mouse.down();
    await page.mouse.move(caja.x + caja.width / 2, caja.y + 40, { steps: 5 });
    await page.mouse.move(caja.x + caja.width / 2, caja.y + 10 + 63, { steps: 5 });
    await page.mouse.up();
    const aviso = page.getByRole('status');
    await expect(aviso).toContainText('Hip-Hop pasa al');
    await aviso.getByRole('button', { name: 'Aplicar a todas las semanas' }).click();
    await expect(page.getByRole('button', { name: /^Hip-Hop, 20:00 a 21:30/ })).toBeVisible();

    await irA(page, 'Horarios');
    await expect(page.getByRole('row', { name: /Hip-Hop/ })).toContainText('20:00 a 21:30');
  });

  await test.step('cobrarle un pack x4 a una alumna', async () => {
    await crearAlumno(page, 'Martina', 'García');
    await page.getByRole('link', { name: 'García, Martina' }).click();
    const ficha = page.getByRole('dialog', { name: 'Ficha de Martina García' });
    await ficha.getByRole('button', { name: 'Registrar pago' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Registrar pago' });
    await dialogo.getByLabel('Pack').selectOption({ label: 'Pack x4 · $5.200 · 4 clases' });
    await dialogo.getByRole('button', { name: 'Registrar' }).click();
    await expect(ficha.getByText('Vigente')).toBeVisible();
    await ficha.getByRole('tab', { name: 'Pagos' }).click();
    await expect(ficha.getByRole('row', { name: /Pack x4/ })).toContainText('4 de 4');
    await ficha.getByRole('button', { name: 'Cerrar' }).click();
  });

  await test.step('dar de alta a un alumno sin pack', async () => {
    await crearAlumno(page, 'Joaquín', 'Pérez');
  });

  await test.step('tomar asistencia y cobrar una clase suelta en el acto', async () => {
    await irA(page, 'Agenda');
    const fila = page.getByRole('region', { name: 'Agenda de hoy' }).getByRole('listitem').filter({ hasText: 'Hip-Hop' });
    const terminadas = page.getByRole('button', { name: /terminada/ });
    await expect(fila.or(terminadas).first()).toBeVisible();
    if (await terminadas.isVisible()) await terminadas.click();
    await expect(fila).toContainText('20:00');
    await fila.getByRole('link').click();
    await expect(page.getByRole('heading', { name: 'Asistencia · Hip-Hop' })).toBeVisible();

    const panel = page.getByRole('complementary', { name: 'Anotar en Hip-Hop' });
    const buscador = panel.getByRole('searchbox', { name: 'Buscar alumno para anotar' });
    await buscador.fill('García');
    await expect(panel.getByRole('button', { name: 'García, Martina' })).toHaveAccessibleDescription('Pack x4 · quedan 4');
    await panel.getByRole('button', { name: 'Anotar a Martina García' }).click();
    await expect(page.getByRole('row', { name: /García, Martina/ })).toContainText('Pack x4');
    await expect(panel.getByRole('status')).toHaveText('Se anotó a Martina García');

    await buscador.fill('Pérez');
    await expect(panel.getByRole('button', { name: 'Pérez, Joaquín' })).toHaveAccessibleDescription('Sin pack');
    await panel.getByRole('button', { name: 'Cobrar a Joaquín Pérez' }).click();
    const cobro = panel.getByRole('form', { name: 'Cobrar y anotar' });
    await expect(cobro).toContainText('No compró ningún pack todavía.');
    await cobro.getByRole('button', { name: `Cobrar ${enPesos(1500)} y anotar` }).click();
    await expect(page.getByRole('row', { name: /Pérez, Joaquín/ })).toContainText('Clase suelta');
    await expect(panel.getByRole('status')).toHaveText('Se anotó a Joaquín Pérez');
  });

  await test.step('ver el sueldo del profesor y los ingresos del mes', async () => {
    await page.goto(`/liquidaciones?periodo=${hoy.slice(0, 7)}`);
    await expect(page.getByRole('region', { name: 'Ingresos del mes' })).toContainText(enPesos(ingresosPrevios + 6700));

    await page.getByRole('tab', { name: 'Liquidar' }).click();
    await page.getByRole('textbox', { name: 'Buscar profesor' }).fill('Zapata');
    const erik = page.getByRole('list', { name: 'Profesores' }).getByRole('button', { name: /Zapata, Erik/ });
    await erik.click();
    await expect(erik).toContainText('$1.400');
    await expect(erik).toContainText('Sin cerrar');
  });
});
