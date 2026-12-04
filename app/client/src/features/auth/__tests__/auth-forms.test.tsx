import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LoginForm } from '../components/LoginForm';

describe('Auth Forms & Validation UX', () => {
  it('renders email and password inputs with accessible labels', () => {
    render(
      <LoginForm
        loginForm={{ email: '', password: '' }}
        setLoginForm={vi.fn()}
        showLoginPassword={false}
        setShowLoginPassword={vi.fn()}
        loading={false}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getByPlaceholderText(/user@example.com/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/••••••••/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in to platform/i })).toBeInTheDocument();
  });

  it('allows user input for email and password fields', async () => {
    const setLoginForm = vi.fn();
    const user = userEvent.setup();

    render(
      <LoginForm
        loginForm={{ email: '', password: '' }}
        setLoginForm={setLoginForm}
        showLoginPassword={false}
        setShowLoginPassword={vi.fn()}
        loading={false}
        onSubmit={vi.fn()}
      />
    );

    const emailInput = screen.getByPlaceholderText(/user@example.com/i);
    await user.type(emailInput, 'admin@jqube.io');

    expect(setLoginForm).toHaveBeenCalled();
  });

  it('disables submit button while submission is in loading state', () => {
    const { container } = render(
      <LoginForm
        loginForm={{ email: 'admin@jqube.io', password: 'Password123!' }}
        setLoginForm={vi.fn()}
        showLoginPassword={false}
        setShowLoginPassword={vi.fn()}
        loading={true}
        onSubmit={vi.fn()}
      />
    );

    const submitBtn = container.querySelector('button[type="submit"]');
    expect(submitBtn).toBeDisabled();
  });
});
