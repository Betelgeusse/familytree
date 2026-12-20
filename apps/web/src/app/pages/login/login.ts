import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService, type AuthProviders } from '../../core/auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.html',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly providers = signal<AuthProviders | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly returnTo = this.route.snapshot.queryParamMap.get('returnTo') ?? '/';
  protected devEmail = '';
  protected devName = '';

  constructor() {
    if (this.route.snapshot.queryParamMap.get('error')) {
      this.error.set('No pudimos completar el inicio de sesión. Inténtalo de nuevo.');
    }
    this.auth.providers().then(
      (p) => this.providers.set(p),
      () => this.error.set('No hay conexión con el servidor. Inténtalo en un momento.'),
    );
  }

  protected get googleUrl(): string {
    return this.auth.googleUrl(this.returnTo);
  }

  protected async devLogin(): Promise<void> {
    try {
      await this.auth.devLogin(this.devEmail, this.devName);
      await this.router.navigateByUrl(this.returnTo);
    } catch {
      this.error.set('Revisa el correo y el nombre.');
    }
  }
}
