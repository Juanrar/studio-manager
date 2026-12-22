import { describe, expect, it } from 'vitest';
import type { TableroDelProfesor } from '@studio/shared';
import { detalleACsv, nombreDelCsv } from '../csv.ts';

describe('detalleACsv', () => {
  it('escribe cada clase con sus alumnos debajo y cierra con el total de las partes', () => {
    const csv = detalleACsv([
      {
        claseId: 1,
        fecha: '2026-03-03',
        estilo: 'Hip-Hop',
        asistentes: 2,
        monto: 1400,
        alumnos: [
          { alumnoId: 5, nombre: 'Martina', apellido: 'García', pack: 'Pack x4', valorClase: 1300, parte: 700 },
          { alumnoId: 6, nombre: 'Joaquín', apellido: 'Pérez', pack: 'Clase suelta', valorClase: 1500, parte: 700 },
        ],
      },
      {
        claseId: 2,
        fecha: '2026-03-10',
        estilo: 'Hip-Hop; avanzado',
        asistentes: 2,
        monto: 1300,
        alumnos: [
          { alumnoId: 5, nombre: 'Martina', apellido: 'García', pack: 'Pack x4', valorClase: 1300, parte: 650 },
          { alumnoId: 7, nombre: 'Lucía', apellido: 'Gómez', pack: 'Pack x8', valorClase: 1300, parte: 650 },
        ],
      },
    ]);

    expect(csv).toBe(
      [
        'Fecha;Clase;Alumno;Pack;Valor de la clase;Parte del profesor',
        '03/03/2026;Hip-Hop;2 alumnos;;;1400',
        ';;Martina García;Pack x4;1300;700',
        ';;Joaquín Pérez;Clase suelta;1500;700',
        '10/03/2026;"Hip-Hop; avanzado";2 alumnos;;;1300',
        ';;Martina García;Pack x4;1300;650',
        ';;Lucía Gómez;Pack x8;1300;650',
        'Total;;;;;2700',
      ].join('\r\n'),
    );
  });

  it('pone un apóstrofo delante de un texto que empieza con =, +, -, @, tabulación o retorno de carro', () => {
    const csv = detalleACsv([
      {
        claseId: 1,
        fecha: '2026-03-03',
        estilo: 'Hip-Hop',
        asistentes: 5,
        monto: 3250,
        alumnos: [
          { alumnoId: 5, nombre: '=1+1', apellido: 'García', pack: '+54 9 11', valorClase: 1300, parte: 650 },
          { alumnoId: 6, nombre: 'Joaquín', apellido: 'Pérez', pack: '-Pack especial', valorClase: 1300, parte: 650 },
          { alumnoId: 7, nombre: 'Lucía', apellido: 'Gómez', pack: '@SUMA(A1)', valorClase: 1300, parte: 650 },
          { alumnoId: 8, nombre: 'Ana', apellido: 'Ruiz', pack: '\tPack x4', valorClase: 1300, parte: 650 },
          { alumnoId: 9, nombre: 'Sol', apellido: 'Díaz', pack: '\rPack x8', valorClase: 1300, parte: 650 },
        ],
      },
    ]);

    expect(csv).toBe(
      [
        'Fecha;Clase;Alumno;Pack;Valor de la clase;Parte del profesor',
        '03/03/2026;Hip-Hop;5 alumnos;;;3250',
        ";;'=1+1 García;'+54 9 11;1300;650",
        ";;Joaquín Pérez;'-Pack especial;1300;650",
        ";;Lucía Gómez;'@SUMA(A1);1300;650",
        ";;Ana Ruiz;'\tPack x4;1300;650",
        `;;Sol Díaz;"'\rPack x8";1300;650`,
        'Total;;;;;3250',
      ].join('\r\n'),
    );
  });

  it('un estilo con fórmula y punto y coma sale entre comillas, con el apóstrofo adentro', () => {
    const csv = detalleACsv([
      {
        claseId: 1,
        fecha: '2026-03-03',
        estilo: '=HIPERVINCULO("http://x.com";"Salsa")',
        asistentes: 1,
        monto: 650,
        alumnos: [{ alumnoId: 5, nombre: 'Martina', apellido: 'García', pack: 'Pack x4', valorClase: 1300, parte: 650 }],
      },
    ]);

    expect(csv).toBe(
      [
        'Fecha;Clase;Alumno;Pack;Valor de la clase;Parte del profesor',
        `03/03/2026;"'=HIPERVINCULO(""http://x.com"";""Salsa"")";1 alumno;;;650`,
        ';;Martina García;Pack x4;1300;650',
        'Total;;;;;650',
      ].join('\r\n'),
    );
  });

  it('un monto negativo sale como número, sin apóstrofo', () => {
    const csv = detalleACsv([
      {
        claseId: 1,
        fecha: '2026-03-03',
        estilo: 'Salsa',
        asistentes: 1,
        monto: -500,
        alumnos: [{ alumnoId: 5, nombre: 'Martina', apellido: 'García', pack: 'Pack x4', valorClase: -1000, parte: -500 }],
      },
    ]);

    expect(csv).toBe(
      [
        'Fecha;Clase;Alumno;Pack;Valor de la clase;Parte del profesor',
        '03/03/2026;Salsa;1 alumno;;;-500',
        ';;Martina García;Pack x4;-1000;-500',
        'Total;;;;;-500',
      ].join('\r\n'),
    );
  });

  it('una clase de un alumno dice "1 alumno"', () => {
    const csv = detalleACsv([
      {
        claseId: 1,
        fecha: '2026-03-03',
        estilo: 'Salsa',
        asistentes: 1,
        monto: 650,
        alumnos: [{ alumnoId: 5, nombre: 'Martina', apellido: 'García', pack: 'Pack x4', valorClase: 1300, parte: 650 }],
      },
    ]);

    expect(csv).toBe(
      [
        'Fecha;Clase;Alumno;Pack;Valor de la clase;Parte del profesor',
        '03/03/2026;Salsa;1 alumno;;;650',
        ';;Martina García;Pack x4;1300;650',
        'Total;;;;;650',
      ].join('\r\n'),
    );
  });
});

describe('nombreDelCsv', () => {
  it('arma el nombre con apellido, nombre y período en minúsculas', () => {
    const ficha = {
      periodo: '2026-03',
      profesor: { id: 1, nombre: 'Erik', apellido: 'Zapata', aliasCbu: null, porcentajeBp: null },
    } as TableroDelProfesor;

    expect(nombreDelCsv(ficha)).toBe('sueldo-zapata-erik-2026-03.csv');
  });
});
