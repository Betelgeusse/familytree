import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { AuthService } from './auth.service';

/** Exige sesión; si no hay, manda a /login recordando a dónde quería ir. */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (await auth.load()) return true;
  return router.createUrlTree(['/login'], { queryParams: { returnTo: state.url } });
};
