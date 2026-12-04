import React from 'react';
import { motion } from 'framer-motion';
import { Mail, Lock, Eye, EyeOff, ChevronRight } from 'lucide-react';
import type { LoginDTO } from '@/types';

interface LoginFormProps {
  loginForm: LoginDTO;
  setLoginForm: React.Dispatch<React.SetStateAction<LoginDTO>>;
  showLoginPassword: boolean;
  setShowLoginPassword: (show: boolean) => void;
  loading: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function LoginForm({
  loginForm,
  setLoginForm,
  showLoginPassword,
  setShowLoginPassword,
  loading,
  onSubmit,
}: LoginFormProps) {
  return (
    <motion.form
      key="login-form"
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 12 }}
      transition={{ duration: 0.22 }}
      onSubmit={onSubmit}
      className="space-y-4 max-w-md mx-auto"
    >
      <div>
        <label className="block text-[11px] uppercase tracking-wider font-bold text-[#A1A1AA] mb-1.5">
          Email Address
        </label>
        <div className="relative">
          <Mail className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="email"
            required
            value={loginForm.email}
            onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
            placeholder="user@example.com"
            className="w-full pl-10 pr-4 py-3 bg-[#090C12] border border-[#FF3B3B]/25 rounded-xl text-xs text-white placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] transition-all"
          />
        </div>
      </div>

      <div>
        <label className="block text-[11px] uppercase tracking-wider font-bold text-[#A1A1AA] mb-1.5">
          Password
        </label>
        <div className="relative">
          <Lock className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type={showLoginPassword ? 'text' : 'password'}
            required
            value={loginForm.password}
            onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
            placeholder="••••••••"
            className="w-full pl-10 pr-10 py-3 bg-[#090C12] border border-[#FF3B3B]/25 rounded-xl text-xs text-white placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] transition-all"
          />
          <button
            type="button"
            onClick={() => setShowLoginPassword(!showLoginPassword)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-white transition-colors"
          >
            {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full cursor-pointer flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white font-black text-xs uppercase tracking-wider transition-all duration-200 shadow-lg shadow-[#FF3B3B]/25 disabled:opacity-50 mt-4"
      >
        {loading ? (
          <div className="w-4 h-4 border-2 border-t-white border-r-transparent rounded-full animate-spin" />
        ) : (
          <>
            <span>Sign In to Platform</span>
            <ChevronRight className="w-4 h-4" />
          </>
        )}
      </button>
    </motion.form>
  );
}
