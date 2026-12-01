
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, vi } from 'vitest';

import { Login } from './login';
import { AuthService } from '../../../core/services/auth.service';

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let authService: {
    login: ReturnType<typeof vi.fn>;
    navigateByRole: ReturnType<typeof vi.fn>;
    isAdmin: ReturnType<typeof vi.fn>;
  };
  let router: {
    navigateByUrl: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    authService = {
      login: vi.fn().mockReturnValue(of({})),
      navigateByRole: vi.fn(),
      isAdmin: vi.fn().mockReturnValue(false),
    };

    router = {
      navigateByUrl: vi.fn().mockResolvedValue(true),
    };

    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: Router, useValue: router },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: () => null,
              },
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
  });

  it('should create the login component', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should display the login form', () => {
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('Sign in to RetailHub');
    expect(element.querySelector('#login-email')).toBeTruthy();
    expect(element.querySelector('#login-password')).toBeTruthy();
  });

  it('should show validation errors when fields are empty', () => {
    const form = fixture.nativeElement.querySelector('form');

    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Email is required.'
    );
    expect(fixture.nativeElement.textContent).toContain(
      'Password is required.'
    );

    expect(authService.login).not.toHaveBeenCalled();
  });

  it('should login successfully with valid credentials', () => {
    const element = fixture.nativeElement as HTMLElement;

    const email = element.querySelector(
      '#login-email'
    ) as HTMLInputElement;

    const password = element.querySelector(
      '#login-password'
    ) as HTMLInputElement;

    email.value = 'customer@example.com';
    email.dispatchEvent(new Event('input'));

    password.value = 'Password123!';
    password.dispatchEvent(new Event('input'));

    fixture.detectChanges();

    const form = element.querySelector('form')!;
    form.dispatchEvent(new Event('submit'));

    fixture.detectChanges();

    expect(authService.login).toHaveBeenCalledWith({
      email: 'customer@example.com',
      password: 'Password123!',
    });

    expect(authService.navigateByRole).toHaveBeenCalled();
  });

  it('should display an error when login fails', () => {
    authService.login.mockReturnValue(
      throwError(() => new Error('Invalid credentials'))
    );

    const element = fixture.nativeElement as HTMLElement;

    const email = element.querySelector(
      '#login-email'
    ) as HTMLInputElement;

    const password = element.querySelector(
      '#login-password'
    ) as HTMLInputElement;

    email.value = 'customer@example.com';
    email.dispatchEvent(new Event('input'));

    password.value = 'wrongpassword';
    password.dispatchEvent(new Event('input'));

    fixture.detectChanges();

    element.querySelector('form')!.dispatchEvent(
      new Event('submit')
    );

    fixture.detectChanges();

    expect(element.querySelector('[role="alert"]')).toBeTruthy();
  });
});
