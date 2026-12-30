import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId } from 'react';
import { useForm } from 'react-hook-form';
import { crearAlumnoSchema, type Alumno, type CrearAlumnoInput } from '@studio/shared';
import { Aviso, Boton, Campo, Entrada } from '../../components/ui/index.tsx';
import { mostrarErrorDeApi } from '../../lib/formularios.ts';
import { useCrearAlumno } from '../alumnos/api.ts';

const estiloBotonGrande = 'h-12 w-full justify-center text-base';

const sonNumeros = (buscado: string) => /^\d+$/.test(buscado);

export function textoDelBotonDeAlta(buscado: string): string {
  return sonNumeros(buscado) ? `Crear un alumno con DNI ${buscado}` : `Crear a ${buscado}`;
}

function datosDesde(buscado: string): CrearAlumnoInput {
  if (sonNumeros(buscado)) return { nombre: '', apellido: '', dni: buscado, telefono: '' };
  const [nombre = '', ...resto] = buscado.split(/\s+/);
  return { nombre, apellido: resto.join(' '), telefono: '' };
}

export function AltaEnElMostrador({
  buscado,
  alCrear,
  alCancelar,
}: {
  buscado: string;
  alCrear: (alumno: Alumno) => void;
  alCancelar: () => void;
}) {
  const idTitulo = useId();
  const crear = useCrearAlumno();
  const inicial = datosDesde(buscado);
  const formulario = useForm({ resolver: zodResolver(crearAlumnoSchema), defaultValues: inicial });
  const { errors, isSubmitting } = formulario.formState;
  const { setFocus } = formulario;

  useEffect(() => {
    setFocus((['nombre', 'apellido'] as const).find((campo) => formulario.getValues(campo) === '') ?? 'telefono');
  }, [setFocus, formulario]);

  const enviar = formulario.handleSubmit(async (datos) => {
    try {
      alCrear(await crear.mutateAsync(datos));
    } catch (error) {
      mostrarErrorDeApi(error, formulario.setError);
    }
  });

  return (
    <form aria-labelledby={idTitulo} onSubmit={enviar} className="flex flex-col gap-3" noValidate>
      <h3 id={idTitulo} className="text-lg leading-6 font-semibold">
        Nuevo alumno
      </h3>
      {errors.root?.message !== undefined && <Aviso>{errors.root.message}</Aviso>}
      <Campo etiqueta="Nombre" error={errors.nombre?.message}>
        {(id) => <Entrada id={id} autoComplete="off" autoCapitalize="words" {...formulario.register('nombre')} />}
      </Campo>
      <Campo etiqueta="Apellido" error={errors.apellido?.message}>
        {(id) => <Entrada id={id} autoComplete="off" autoCapitalize="words" {...formulario.register('apellido')} />}
      </Campo>
      {inicial.dni !== undefined && (
        <Campo etiqueta="DNI" error={errors.dni?.message}>
          {(id) => <Entrada id={id} inputMode="numeric" autoComplete="off" {...formulario.register('dni')} />}
        </Campo>
      )}
      <Campo etiqueta="Teléfono" error={errors.telefono?.message}>
        {(id) => <Entrada id={id} type="tel" autoComplete="off" {...formulario.register('telefono')} />}
      </Campo>
      <Boton type="submit" className={estiloBotonGrande} disabled={isSubmitting}>
        Crear y seguir al cobro
      </Boton>
      <Boton variante="secundario" className="w-full justify-center" disabled={isSubmitting} onClick={alCancelar}>
        Cancelar
      </Boton>
    </form>
  );
}
