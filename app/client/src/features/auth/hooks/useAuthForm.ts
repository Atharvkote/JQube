import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '@/shared/hooks/useApp';
import { toast } from '@/shared/components/ui/sonner';
import type { LoginDTO, RegisterDTO } from '@/types';

export function useAuthForm() {
  const navigate = useNavigate();
  const { login, register, isAuthenticated, isGithubConnected } = useApp();
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
  const [activeTab, setActiveTab] = useState<'login' | 'register'>(initialMode);

  useEffect(() => {
    if (isAuthenticated) {
      if (isGithubConnected) {
        navigate('/dashboard');
      } else {
        navigate('/connect-github');
      }
    }
  }, [isAuthenticated, isGithubConnected, navigate]);

  // Form states
  const [loginForm, setLoginForm] = useState<LoginDTO>({ email: '', password: '' });
  const [registerForm, setRegisterForm] = useState<RegisterDTO>({
    email: '',
    username: '',
    password: '',
  });

  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Real-time password criteria calculations
  const regPassword = registerForm.password;
  const isMinLen = regPassword.length >= 8 && regPassword.length <= 20;
  const hasNumber = /\d/.test(regPassword);
  const hasSpecial = /[@$!%*?&^#()_+\-={}\[\]:;"'<>,./\\|`~]/.test(regPassword);
  const isPasswordValid = isMinLen && hasNumber && hasSpecial;
  const passwordStrengthScore = [isMinLen, hasNumber, hasSpecial].filter(Boolean).length;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!loginForm.email || !loginForm.password) {
      setErrorMessage('Please enter your email and password.');
      return;
    }

    setLoading(true);
    try {
      await login(loginForm);
    } catch (err: unknown) {
      const msg =
        (err as any)?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Login failed. Please try again.');
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!registerForm.email || !registerForm.username || !registerForm.password) {
      setErrorMessage('Please fill in all required fields.');
      return;
    }

    if (!isPasswordValid) {
      setErrorMessage('Password does not satisfy all required security criteria.');
      return;
    }

    if (!acceptedTerms) {
      setErrorMessage('You must accept the Terms of Service & Privacy Policy to register.');
      return;
    }

    setLoading(true);
    try {
      await register(registerForm);
      setTimeout(() => {
        navigate(`/verify-email?email=${encodeURIComponent(registerForm.email)}`);
      }, 1500);
    } catch (err: unknown) {
      const msg =
        (err as any)?.response?.data?.message ||
        (err instanceof Error ? err.message : 'Registration failed.');
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  return {
    activeTab,
    setActiveTab,
    loginForm,
    setLoginForm,
    registerForm,
    setRegisterForm,
    acceptedTerms,
    setAcceptedTerms,
    showLoginPassword,
    setShowLoginPassword,
    showRegisterPassword,
    setShowRegisterPassword,
    loading,
    errorMessage,
    setErrorMessage,
    isMinLen,
    hasNumber,
    hasSpecial,
    isPasswordValid,
    passwordStrengthScore,
    handleLoginSubmit,
    handleRegisterSubmit,
  };
}
