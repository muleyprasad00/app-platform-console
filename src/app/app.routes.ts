import { Routes } from '@angular/router';

import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/admin.guard';
import { applicationGuard } from './core/guards/application.guard';
import { AdminLayout } from './layout/admin-layout/admin-layout';
import { ApplicationLayout } from './layout/application-layout/application-layout';
import { DynamicPageRenderer } from './features/page-rendering/dynamic-page-renderer/dynamic-page-renderer';
import { ApplicationLanding } from './pages/home/application-landing';
import { Login } from './pages/login/login';

export const routes: Routes = [
  {
    path: 'login',
    component: Login,
  },
  {
    path: 'apps/:appId',
    component: ApplicationLayout,
    canActivate: [authGuard, applicationGuard],
    children: [{ path: '**', component: DynamicPageRenderer }],
  },
  {
    path: 'home',
    component: AdminLayout,
    canActivate: [authGuard],
    children: [{ path: '', component: ApplicationLanding }],
  },
  {
    path: '',
    component: AdminLayout,
    canActivate: [authGuard, adminGuard],
    children: [{ path: '**', component: DynamicPageRenderer }],
  },
];
