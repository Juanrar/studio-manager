# Estructura de base de datos

Diseño de la base para la versión web del sistema de gestión del estudio de danza. Motor: PostgreSQL.

## Contexto del negocio

- El sistema lo usa solo el personal del estudio: administradores y recepción. Los alumnos no entran al sistema.
- Se venden packs de N clases (x4, x8, x16) y la clase suelta. La clase suelta es un pack de 1 clase.
- Un pack vence 1 mes después de la compra. Las clases que no se usaron se pierden.
- Un pack sirve para cualquier clase del estudio.
- Al profesor se le paga un porcentaje de lo que vale cada clase de cada alumno que asistió.

## Decisiones principales

1. **Separar el horario de la clase dictada.** `horario` es lo que se repite cada semana ("Hip-Hop, martes 19:00"). `clase` es la de una fecha, con el profesor que la dio de verdad. La asistencia apunta a la clase. Así se pueden registrar suplencias y cancelaciones, y el historial no cambia si mañana se modifica el horario.
2. **El pago guarda lo que se cobró.** `pago.monto` es lo que pagó el alumno ese día. Si el precio del pack sube, los pagos anteriores y los sueldos ya calculados no cambian.
3. **El valor de cada asistencia se fija al registrarla, y el porcentaje sigue a la clase.** `asistencia.valor_clase` = `pago.monto / pago.cantidad_clases`, redondeado, y no cambia después. `asistencia.porcentaje_bp` es el porcentaje que rige para el profesor de la clase en la fecha de la clase. Se guarda al registrar la asistencia y se recalcula en tres casos:
   - Se carga un porcentaje nuevo del profesor. Su `vigente_desde` es hoy o un día posterior. La API rechaza una fecha anterior a hoy con 422. Pasan al porcentaje nuevo las asistencias de las clases que el profesor da desde su `vigente_desde`, incluido ese mismo día, hasta el día anterior al porcentaje siguiente si ya hay uno cargado. Las clases anteriores a hoy no cambian.
   - Una clase cambia de fecha, porque se mueve o porque su horario cambia de día. Solo se mueve una clase de hoy en adelante, a un día de hoy en adelante. Un cambio de horario alcanza solo a las clases sin cambios propios que no empezaron.
   - Una clase cambia de profesor, por una suplencia o porque su horario cambia de profesor. Una suplencia se puede cargar en una clase que ya pasó si el mes no está liquidado para ninguno de los dos profesores.

   Un mes liquidado no cambia. Un mes se cierra recién desde el primer día del mes siguiente. Los porcentajes nuevos, las clases movidas y los cambios de horario alcanzan solo a clases de hoy en adelante, así que nunca tocan un mes cerrado. Una suplencia en un mes liquidado para alguno de los dos profesores responde 422.

   Hay dos casos abiertos en "Para decidir" de [porcentaje según la fecha de la clase](features/porcentaje-segun-la-fecha-de-la-clase.md). Un porcentaje cargado hoy cambia las asistencias de una clase de hoy que ya se dio. Mover una clase de hoy que ya empezó le cambia el porcentaje.

   El sueldo es la suma de `valor_clase * porcentaje_bp / 10000`.
4. **Las clases restantes se calculan, no se guardan.** Restantes = `pago.cantidad_clases - asistencias del pago`. Con un contador aparte (`cantidad_restante` en la app original) el número se desincronizaba al borrar o cambiar asistencias.
5. **Nada que tenga historial se borra.** Packs, clases, profesores y alumnos se marcan `activo = false`. Un pago mal cargado se anula (`anulado_en`), no se elimina.
6. **El pago copia los datos del pack.** `pago.cantidad_clases` copia `pack.cantidad_clases` al momento de la compra. Si el pack cambia, el pago conserva lo que el alumno compró.
7. **El dinero se guarda como entero, en pesos.** No hay centavos en el sistema: los precios del estudio son montos redondos. Todas las columnas de dinero son `bigint`. Un pack de $8.000 se guarda como `8000`. Así no hay decimales de punto flotante ni conversiones de string, porque el driver de Postgres devuelve `numeric` como string.
8. **Los porcentajes se guardan como entero, en puntos básicos.** `porcentaje_bp` va de 1 a 10000, donde 10000 es el 100% y 5000 es el 50%. Un profesor que cobra el 52,5% se guarda como `5250`. Mismo motivo que el dinero.

### Redondeo

El único redondeo del sistema pasa en dos lugares y siempre es al entero más cercano (medio para arriba):

- `valor_clase = round(pago.monto / pago.cantidad_clases)`
- monto del profesor por asistencia = `round(valor_clase * porcentaje_bp / 10000)`

La diferencia por redondeo es de como máximo un peso por asistencia, y queda del lado del estudio.

## Diagrama

```mermaid
erDiagram
    usuario ||--o{ sesion_usuario : "inicia"
    usuario ||--o{ pago : registra
    usuario ||--o{ asistencia : registra
    alumno ||--o{ pago : compra
    pack ||--o{ pago : "se vende en"
    pago ||--o{ asistencia : "se consume en"
    alumno ||--o{ asistencia : asiste
    alumno ||--o{ cambio_estado_alumno : "se da de baja o se reactiva"
    usuario ||--o{ cambio_estado_alumno : registra
    profesor ||--o{ horario : "dicta (titular)"
    profesor ||--o{ clase : "dicta (real)"
    profesor ||--o{ porcentaje_profesor : "tiene"
    horario ||--o{ clase : "genera"
    clase ||--o{ asistencia : "recibe"
    profesor ||--o{ liquidacion : "cobra"

    usuario {
        bigint id PK
        text nombre
        text email UK
        text password_hash
        rol rol
        boolean activo
    }
    alumno {
        bigint id PK
        text nombre
        text apellido
        text dni UK
        text email
        text telefono
        date fecha_nacimiento
        text contacto_emergencia
        text notas
        boolean activo
    }
    cambio_estado_alumno {
        bigint id PK
        bigint alumno_id FK
        boolean activo
        bigint registrado_por FK
        timestamptz registrado_en
    }
    profesor {
        bigint id PK
        text nombre
        text apellido
        text dni UK
        text email
        text telefono
        text alias_cbu
        boolean activo
    }
    porcentaje_profesor {
        bigint id PK
        bigint profesor_id FK
        smallint porcentaje_bp
        date vigente_desde
    }
    pack {
        bigint id PK
        text nombre
        int cantidad_clases
        bigint precio
        boolean activo
    }
    pago {
        bigint id PK
        bigint alumno_id FK
        bigint pack_id FK
        int cantidad_clases
        bigint monto
        medio_pago medio
        timestamptz fecha
        date vence_el
        bigint registrado_por FK
        timestamptz anulado_en
    }
    horario {
        bigint id PK
        text estilo
        text nivel
        smallint dia_semana
        time hora_inicio
        time hora_fin
        bigint profesor_id FK
        boolean activo
        date vigente_desde
    }
    clase {
        bigint id PK
        bigint horario_id FK
        date semana
        date fecha
        time hora_inicio
        time hora_fin
        text estilo
        text nivel
        bigint profesor_id FK
        bigint profesor_titular_id FK
        estado_clase estado
    }
    asistencia {
        bigint id PK
        bigint clase_id FK
        bigint alumno_id FK
        bigint pago_id FK
        bigint valor_clase
        smallint porcentaje_bp
        bigint registrado_por FK
        timestamptz registrado_en
    }
    liquidacion {
        bigint id PK
        bigint profesor_id FK
        date periodo
        bigint monto
        timestamptz pagado_en
    }
```

## Tablas

### Tipos

```sql
create type rol as enum ('admin', 'recepcion');
create type medio_pago as enum ('efectivo', 'transferencia', 'mercado_pago', 'otro');
create type estado_clase as enum ('programada', 'dictada', 'cancelada');
```

### usuario

Personal que entra al sistema. `admin` gestiona precios, packs, profesores y sueldos. `recepcion` registra alumnos, pagos y asistencias.

```sql
create table usuario (
  id            bigint generated always as identity primary key,
  nombre        text not null,
  email         text not null unique,
  password_hash text not null,
  rol           rol  not null,
  activo        boolean not null default true,
  creado_en     timestamptz not null default now()
);
```

### sesion_usuario

Sesiones de login. La cookie guarda solo el `id`. Cerrar sesión o bloquear a un usuario es borrar sus filas.

```sql
create table sesion_usuario (
  id          text primary key,              -- valor aleatorio, no secuencial
  usuario_id  bigint not null references usuario (id) on delete cascade,
  expira_en   timestamptz not null,
  creado_en   timestamptz not null default now()
);

create index sesion_usuario_usuario_idx on sesion_usuario (usuario_id);
```

### alumno

`email` es opcional: mucha gente que llega a tomar una clase suelta no lo da. `dni` es opcional por el mismo motivo, pero si se carga no se puede repetir.

```sql
create table alumno (
  id                  bigint generated always as identity primary key,
  nombre              text not null,
  apellido            text not null,
  dni                 text unique,
  email               text,
  telefono            text,
  fecha_nacimiento    date,
  contacto_emergencia text,
  notas               text,
  activo              boolean not null default true,
  creado_en           timestamptz not null default now()
);

create index alumno_busqueda_idx on alumno (lower(apellido), lower(nombre));
```

### cambio_estado_alumno

Cada baja y cada reactivación de un alumno. `alumno.activo` es el estado actual y esta tabla es su historia: se escriben en la misma transacción. `registrado_por` es `null` cuando la baja la hizo el sistema, porque el alumno pasó 2 meses sin comprar un pack. Esos 2 meses se cuentan desde la última reactivación si es posterior a la última compra.

```sql
create table cambio_estado_alumno (
  id              bigint generated always as identity primary key,
  alumno_id       bigint not null references alumno (id),
  activo          boolean not null,                 -- el estado después del cambio
  registrado_por  bigint references usuario (id),  -- null: lo hizo el sistema
  registrado_en   timestamptz not null
);

create index cambio_estado_alumno_alumno_idx on cambio_estado_alumno (alumno_id, registrado_en);
```

### profesor

```sql
create table profesor (
  id         bigint generated always as identity primary key,
  nombre     text not null,
  apellido   text not null,
  dni        text unique,
  email      text,
  telefono   text,
  alias_cbu  text,
  activo     boolean not null default true,
  creado_en  timestamptz not null default now()
);
```

### porcentaje_profesor

Historial del porcentaje que cobra cada profesor. El vigente en una fecha es el de `vigente_desde` más reciente que no sea posterior a esa fecha. Una fila nueva rige desde hoy o desde un día posterior, y al cargarla pasan a ella las asistencias ya anotadas de las clases que cubre (decisión 3). Si el porcentaje cambia en junio, las asistencias de mayo siguen con el anterior.

```sql
create table porcentaje_profesor (
  id            bigint generated always as identity primary key,
  profesor_id   bigint not null references profesor (id),
  porcentaje_bp smallint not null check (porcentaje_bp > 0 and porcentaje_bp <= 10000),
  vigente_desde date not null,
  unique (profesor_id, vigente_desde)
);
```

### pack

Catálogo de lo que se vende. La clase suelta es un pack con `cantidad_clases = 1`.

```sql
create table pack (
  id              bigint generated always as identity primary key,
  nombre          text not null,
  cantidad_clases int  not null check (cantidad_clases > 0),
  precio          bigint not null check (precio >= 0),
  activo          boolean not null default true
);
```

### pago

Una compra de un pack. `cantidad_clases` y `monto` se copian al momento de la compra. `vence_el` se calcula como la fecha de compra + 1 mes, y el admin lo puede extender (por ejemplo, por una lesión).

```sql
create table pago (
  id              bigint generated always as identity primary key,
  alumno_id       bigint not null references alumno (id),
  pack_id         bigint not null references pack (id),
  cantidad_clases int    not null check (cantidad_clases > 0),
  monto           bigint not null check (monto >= 0),
  medio           medio_pago not null,
  fecha           timestamptz not null default now(),
  vence_el        date not null,
  registrado_por  bigint not null references usuario (id),
  anulado_en      timestamptz,
  motivo_anulacion text
);

create index pago_alumno_idx on pago (alumno_id, vence_el);
```

### horario

Lo que se repite cada semana. `dia_semana` sigue ISO 8601: 1 = lunes, 7 = domingo. `profesor_id` es el titular. `vigente_desde` es el lunes de la primera semana en que se dicta: un horario nuevo no aparece en las semanas anteriores.

```sql
create table horario (
  id           bigint generated always as identity primary key,
  estilo       text not null,
  nivel        text,
  dia_semana   smallint not null check (dia_semana between 1 and 7),
  hora_inicio  time not null,
  hora_fin     time not null check (hora_fin > hora_inicio),
  profesor_id  bigint not null references profesor (id),
  activo       boolean not null default true,
  vigente_desde date   not null check (extract(isodow from vigente_desde) = 1)
);
```

### clase

La clase de un horario en una fecha concreta. Se crea por adelantado, desde la semana actual hasta la que contiene el último día del mes siguiente (ver *Clases por adelantado* en las reglas). Copia la hora, el estilo y el nivel de su horario: si el horario cambia, las semanas que ya pasaron siguen mostrando lo que pasó. `profesor_id` arranca con el titular y se cambia si hay una suplencia. `profesor_titular_id` es el titular del horario al generar la clase. Cuando el horario cambia de titular, pasa al nuevo en todas las clases desde el corte que todavía no empezaron, aunque tengan cambios propios. Una clase que ya se dio conserva al titular de ese día. Es nulo en una clase única. Una clase es una suplencia si `profesor_id` es distinto de `profesor_titular_id`. `semana` es el lunes de su semana: un horario tiene una sola clase por semana aunque se mueva de día. `horario_id` es nulo en una clase única, que no sale de ningún horario. Una clase única no tiene suplencia: si su profesor no viene, se cancela. Recepción no le cambia el profesor (403), y el admin lo corrige desde la grilla.

```sql
create table clase (
  id           bigint generated always as identity primary key,
  horario_id   bigint references horario (id),
  semana       date   not null check (extract(isodow from semana) = 1),
  fecha        date   not null check (fecha between semana and semana + 6),
  hora_inicio  time   not null,
  hora_fin     time   not null check (hora_fin > hora_inicio),
  estilo       text   not null,
  nivel        text,
  profesor_id  bigint not null references profesor (id),
  profesor_titular_id bigint references profesor (id),
  estado       estado_clase not null default 'programada',
  unique (horario_id, semana)
);

create index clase_profesor_fecha_idx on clase (profesor_id, fecha);
```

### asistencia

Un alumno que asistió a una clase y usó una de las clases de un pago. `valor_clase` se copia al registrar la asistencia y no cambia. `porcentaje_bp` es el que rige para el profesor de la clase en la fecha de la clase, y se recalcula en los casos de la decisión 3.

```sql
create table asistencia (
  id                  bigint generated always as identity primary key,
  clase_id            bigint not null references clase (id),
  alumno_id           bigint not null references alumno (id),
  pago_id             bigint not null references pago (id),
  valor_clase          bigint   not null check (valor_clase >= 0),
  porcentaje_bp        smallint not null check (porcentaje_bp > 0 and porcentaje_bp <= 10000),
  registrado_por      bigint not null references usuario (id),
  registrado_en       timestamptz not null default now(),
  unique (clase_id, alumno_id)
);

create index asistencia_pago_idx on asistencia (pago_id);
```

### liquidacion

Lo que se le pagó a cada profesor por mes. Una vez creada, el monto queda fijo aunque después se corrija una asistencia de ese mes. Sin esta tabla, el sueldo de un mes cerrado se podría recalcular distinto.

```sql
create table liquidacion (
  id           bigint generated always as identity primary key,
  profesor_id  bigint not null references profesor (id),
  periodo      date   not null check (extract(day from periodo) = 1),
  monto        bigint not null check (monto >= 0),
  pagado_en    timestamptz,
  registrado_por bigint not null references usuario (id),
  unique (profesor_id, periodo)
);
```

## Reglas de negocio

La base no puede validar todas las reglas con `check`. Estas quedan en el backend y se ejecutan dentro de una transacción.

**Registrar una asistencia**

1. El alumno elige un pago que cumpla todo esto:
   - `anulado_en is null`;
   - `vence_el >= clase.fecha`;
   - clases usadas < `cantidad_clases`.
2. Si tiene más de un pago válido, se usa el que vence primero.
3. Si no tiene ninguno, recepción cobra una clase suelta en el mismo paso: crea el pago y la asistencia en la misma transacción.
4. La clase no puede estar `cancelada`.
5. Se bloquea el pago con `select ... for update` antes de contar las asistencias. Así dos recepcionistas no pueden usar la última clase del pack al mismo tiempo.

**Anular un pago**

- No se puede anular un pago con asistencias. Primero hay que borrar o mover esas asistencias.

**Clases por adelantado**

1. Cada horario activo tiene su clase en cada semana del horizonte, desde su `vigente_desde`: de la semana actual a la que contiene el último día del mes siguiente. La API las crea al arrancar, cada hora y al crear o reactivar un horario. Nunca pisa una clase que ya existe ni crea una con fecha anterior a hoy: un horario de los martes creado el miércoles tiene su primera clase el martes siguiente, aunque `vigente_desde` sea el lunes de esta semana.
2. Una clase tiene cambios propios si su día, sus horas, su estilo, su nivel, su profesor o su estado difieren de su horario. Se calcula, no se guarda, y solo de la semana actual en adelante.
3. Cambiar un horario cambia sus clases que todavía son iguales a él, desde la primera que no empezó. Una clase empezó si su fecha es anterior a hoy, o si es hoy y su hora de inicio ya llegó en la zona del estudio. Una clase no pasa a un momento que ya pasó. Si un alumno anotado tiene un pack que vence antes de la fecha nueva, no cambia nada.
4. Dar de baja un horario borra sus clases desde la primera que no empezó. Si alguna de esas tiene un alumno anotado, no se puede.

**Cancelar una clase**

- Solo si no tiene asistencias. Si ya tenía, se borran primero y las clases vuelven al pack del alumno.

## Consultas principales

**Clases restantes de un pago**

```sql
select p.id,
       p.cantidad_clases - count(a.id) as restantes,
       p.vence_el
from pago p
left join asistencia a on a.pago_id = p.id
where p.alumno_id = $1
  and p.anulado_en is null
  and p.vence_el >= current_date
group by p.id
having p.cantidad_clases - count(a.id) > 0
order by p.vence_el;
```

**Sueldo de un profesor en un mes**

```sql
select c.profesor_id,
       count(a.id) as asistencias,
       sum(round(a.valor_clase * a.porcentaje_bp / 10000.0)) as sueldo
from asistencia a
join clase c on c.id = a.clase_id
where c.profesor_id = $1
  and c.fecha >= $2::date                        -- primer día del mes
  and c.fecha <  $2::date + interval '1 month'
group by c.profesor_id;
```

**Ingresos del mes**

```sql
select medio, sum(monto) as total
from pago
where anulado_en is null
  and fecha >= $1::date
  and fecha <  $1::date + interval '1 month'
group by medio;
```

## Cambios respecto de la app original

| Problema original | Solución |
|---|---|
| `clase` sin fecha: no hay suplencias ni cancelaciones | `horario` para lo que se repite y `clase` con `fecha` y `profesor_id` real |
| El sueldo usaba `pack.precio` actual | `pago.monto` y `asistencia.valor_clase` se fijan al momento |
| Sueldo = 100% de lo cobrado, con `switch` por id de pack | `porcentaje_profesor` con historial; `valor_clase = monto / cantidad_clases` |
| Montos con decimales (`numeric`) leídos como string | todo el dinero en pesos enteros con `bigint`; porcentajes en puntos básicos |
| `cantidad_restante` se desincronizaba | se calcula contando asistencias |
| Vencimiento de 30 días fijo en una query | `pago.vence_el`, editable |
| Cambiar de pack reiniciaba las clases usadas | el pago no se modifica; se anula y se crea otro |
| FK nullable, sin `check` | FK `not null`, `check` en montos, horarios y cantidades |
| `email` obligatorio para alumnos | opcional |
| `dia_semana` como texto ("Miercoles") | `smallint` 1 a 7 |
| Borrar un alumno con pagos fallaba por FK | borrado lógico con `activo` |
| Un solo login fijo `admin/1234` | tabla `usuario` con `rol` y contraseña hasheada |
| `clase_suelta` era el pack con id 1 fijo | es cualquier pack con `cantidad_clases = 1` |

## Preguntas abiertas

1. **Clases adeudadas.** ¿Un alumno puede tomar la clase y pagar después? Si es así, `asistencia.pago_id` pasa a ser nullable y hace falta una vista de deudas.
2. **Cambio de pack.** Si un alumno compró un x4, usó 1 clase y quiere pasar a un x8, ¿cómo se cobra? Propuesta: anular el x4, crear un pago x8 por la diferencia y mover la asistencia usada al pago nuevo.
3. **Clases por adelantado.** ¿Recepción abre la clase del día al tomar asistencia, o el sistema genera todas las clases del mes por adelantado? La segunda opción permite ver el calendario, pero hay que generar clases nuevas cuando se crea o cambia un horario. Se eligió la segunda en la feature [clases por adelantado](features/clases-por-adelantado.md) (25).
4. **Otros egresos.** ¿El sistema tiene que registrar alquiler, servicios u otros gastos para calcular la ganancia del mes? Si es así, se agrega una tabla `egreso`.
5. **Cupo.** ¿Alguna clase tiene cupo máximo? Si es así, se agrega `horario.cupo`.
6. **Porcentaje por clase.** ¿Un profesor cobra el mismo porcentaje en todas sus clases, o puede variar por horario? Si varía, el porcentaje pasa a `horario` o a una tabla profesor-horario.
