import { Navigate, type RouteObject } from 'react-router';
import { ErrorDePantalla } from './components/ErrorDePantalla.tsx';
import { AgendaPage } from './features/agenda/AgendaPage.tsx';
import { ClasePage } from './features/agenda/ClasePage.tsx';
import { AlumnosPage } from './features/alumnos/AlumnosPage.tsx';
import { FichaAlumnoPage } from './features/alumnos/FichaAlumnoPage.tsx';
import { AsistentePage } from './features/asistente/AsistentePage.tsx';
import { LoginPage } from './features/auth/LoginPage.tsx';
import { RequiereSesion, SoloAdmin } from './features/auth/RequiereSesion.tsx';
import { GrillaPage } from './features/grilla/GrillaPage.tsx';
import { HorariosPage } from './features/horarios/HorariosPage.tsx';
import { FichaLiquidacionPage } from './features/liquidaciones/FichaLiquidacionPage.tsx';
import { LiquidacionesPage } from './features/liquidaciones/LiquidacionesPage.tsx';
import { PacksPage } from './features/packs/PacksPage.tsx';
import { FichaProfesorPage } from './features/profesores/FichaProfesorPage.tsx';
import { ProfesoresPage } from './features/profesores/ProfesoresPage.tsx';
import { UsuariosPage } from './features/usuarios/UsuariosPage.tsx';

export const rutas: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: <RequiereSesion />,
    children: [
      {
        errorElement: <ErrorDePantalla />,
        children: [
          { index: true, element: <Navigate to="/agenda" replace /> },
          { path: 'agenda', element: <AgendaPage /> },
          { path: 'clases/:id', element: <ClasePage /> },
          { path: 'alumnos', element: <AlumnosPage />, children: [{ path: ':id', element: <FichaAlumnoPage /> }] },
          { path: 'asistente', element: <AsistentePage /> },
          { path: 'grilla', element: <GrillaPage /> },
          {
            element: <SoloAdmin />,
            children: [
              { path: 'packs', element: <PacksPage /> },
              { path: 'profesores', element: <ProfesoresPage /> },
              { path: 'profesores/:id', element: <FichaProfesorPage /> },
              { path: 'horarios', element: <HorariosPage /> },
              { path: 'usuarios', element: <UsuariosPage /> },
              { path: 'liquidaciones', element: <LiquidacionesPage /> },
              { path: 'liquidaciones/:profesorId', element: <FichaLiquidacionPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];
