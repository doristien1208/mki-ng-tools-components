import { Routes } from '@angular/router';

import { COMPONENT_REGISTRY } from './registry/components.registry';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./pages/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'docs/installation',
    loadComponent: () =>
      import('./pages/installation-doc.component').then((m) => m.InstallationDocComponent),
  },
  {
    path: 'docs/styling',
    loadComponent: () => import('./pages/styling-doc.component').then((m) => m.StylingDocComponent),
  },
  ...COMPONENT_REGISTRY.map((entry) => ({
    path: `components/${entry.id}`,
    loadComponent: entry.loadComponent,
  })),
  { path: 'docs', redirectTo: 'docs/installation', pathMatch: 'full' },
  { path: 'components', redirectTo: `components/${COMPONENT_REGISTRY[0].id}`, pathMatch: 'full' },
  { path: '**', redirectTo: '' },
];
