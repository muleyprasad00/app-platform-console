import { Routes } from '@angular/router';

import { adminGuard } from './core/guards/admin.guard';
import { authGuard } from './core/guards/auth.guard';
import { screenGuard } from './core/guards/screen.guard';
import { AdminLayout } from './layout/admin-layout/admin-layout';
import { Applications } from './pages/applications/applications';
import { Configuration } from './pages/configuration/configuration';
import { Dashboard } from './pages/dashboard/dashboard';
import { GitHub } from './pages/github/github';
import { Login } from './pages/login/login';
import { Users } from './pages/users/users';

export const routes: Routes = [
  {
    path: 'login',
    component: Login,
  },
  {
    path: '',
    component: AdminLayout,
    canActivate: [authGuard],
    children: [
      {
        path: 'dashboard',
        component: Dashboard,
        canActivate: [screenGuard('dashboard')],
      },
      {
        path: 'users',
        component: Users,
        canActivate: [screenGuard('users'), adminGuard],
      },
      {
        path: 'applications',
        component: Applications,
        canActivate: [screenGuard('applications')],
      },
      {
        path: 'configuration',
        component: Configuration,
        canActivate: [screenGuard('appConfiguration')],
      },
      {
        path: 'github',
        component: GitHub,
      },
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: '**',
    redirectTo: '',
  },
];
