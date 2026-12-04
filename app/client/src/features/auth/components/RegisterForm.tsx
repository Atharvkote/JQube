import React from 'react';
import { motion } from 'framer-motion';
import { Mail, User as UserIcon, Lock, Shield, Eye, EyeOff, ChevronRight } from 'lucide-react';
import type { RegisterDTO } from '@/types';

interface RegisterFormProps {
  registerForm: RegisterDTO;
  setRegisterForm: React.Dispatch<React.SetStateAction<RegisterDTO>>;
  showRegisterPassword: boolean;
  setShowRegisterPassword: (show: boolean) => void;
  acceptedTerms: boolean;
  setAcceptedTerms: (accepted: boolean) => void;
  isMinLen: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  isPasswordValid: boolean;
  passwordStrengthScore: number;
  loading: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function RegisterForm({
  registerForm,
  setRegisterForm,
  showRegisterPassword,
  setShowRegisterPassword,
  acceptedTerms,
  setAcceptedTerms,
  isMinLen,
  hasNumber,
  hasSpecial,
  isPasswordValid,
  passwordStrengthScore,
  loading,
  onSubmit,
}: RegisterFormProps) {
  return (
    <motion.form
      key="register-form"
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -12 }}
      transition={{ duration: 0.22 }}
      onSubmit={onSubmit}
      className="space-y-3.5"
    >
      {/* Email Address & Username Side by Side */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label className="block text-[11px] uppercase tracking-wider font-bold text-[#A1A1AA] mb-1.5">
            Email Address
          </label>
          <div className="relative">
            <Mail className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              required
              value={registerForm.email}
              onChange={(e) => setRegisterForm({ ...registerForm, email: e.target.value })}
              placeholder="user@example.com"
              className="w-full pl-9 pr-3 py-2.5 bg-[#090C12] border border-[#FF3B3B]/25 rounded-xl text-xs text-white placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] transition-all"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] uppercase tracking-wider font-bold text-[#A1A1AA] mb-1.5">
            Username
          </label>
          <div className="relative">
            <UserIcon className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              value={registerForm.username}
              onChange={(e) => setRegisterForm({ ...registerForm, username: e.target.value })}
              placeholder="jqube_dev"
              className="w-full pl-9 pr-3 py-2.5 bg-[#090C12] border border-[#FF3B3B]/25 rounded-xl text-xs text-white placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] transition-all"
            />
          </div>
        </div>
      </div>

      {/* Password Field & Cyber-Shield Tech-Pill Requirements */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label className="block text-[11px] uppercase tracking-wider font-bold text-[#A1A1AA]">
            Password
          </label>
          <div className="flex items-center gap-1.5 font-mono text-[10px]">
            <Shield
              className={`w-3 h-3 transition-colors ${
                passwordStrengthScore === 3 ? 'text-[#FF3B3B] animate-pulse' : 'text-[#71717A]'
              }`}
            />
            <span
              className={
                passwordStrengthScore === 3
                  ? 'text-[#FF3B3B] font-extrabold tracking-wider'
                  : 'text-[#71717A]'
              }
            >
              {passwordStrengthScore === 3 ? 'SECURE' : passwordStrengthScore === 2 ? 'MEDIUM' : 'WEAK'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 my-2">
          <div
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-mono font-semibold transition-all duration-300 select-none ${
              isMinLen
                ? 'bg-[#FF3B3B]/10 border-[#FF3B3B] text-white shadow-[0_0_12px_rgba(255,59,59,0.25)]'
                : 'bg-[#090C12] border-[#FF3B3B]/15 text-[#52525B]'
            }`}
          >
            <Lock className="w-3 h-3" />
            <span className="font-mono uppercase tracking-widest">8–20 Character</span>
          </div>

          <div
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-mono font-semibold transition-all duration-300 select-none ${
              hasNumber
                ? 'bg-[#FF3B3B]/10 border-[#FF3B3B] text-white shadow-[0_0_12px_rgba(255,59,59,0.25)]'
                : 'bg-[#090C12] border-[#FF3B3B]/15 text-[#52525B]'
            }`}
          >
            <Lock className="w-3 h-3" />
            <span className="font-mono uppercase tracking-widest">1 digit</span>
          </div>

          <div
            className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-mono font-semibold transition-all duration-300 select-none ${
              hasSpecial
                ? 'bg-[#FF3B3B]/10 border-[#FF3B3B] text-white shadow-[0_0_12px_rgba(255,59,59,0.25)]'
                : 'bg-[#090C12] border-[#FF3B3B]/15 text-[#52525B]'
            }`}
          >
            <Lock className="w-3 h-3" />
            <span className="font-mono uppercase tracking-widest">1 Symbol</span>
          </div>
        </div>

        <div className="relative">
          <Lock className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type={showRegisterPassword ? 'text' : 'password'}
            required
            value={registerForm.password}
            onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })}
            placeholder="••••••••"
            className="w-full pl-10 pr-10 py-2.5 bg-[#090C12] border border-[#FF3B3B]/25 rounded-xl text-xs text-white placeholder-[#52525B] focus:outline-none focus:border-[#FF3B3B] focus:ring-1 focus:ring-[#FF3B3B] transition-all"
          />
          <button
            type="button"
            onClick={() => setShowRegisterPassword(!showRegisterPassword)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-white transition-colors"
          >
            {showRegisterPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Terms & Conditions Checkbox */}
      <div className="pt-0.5">
        <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#8E939E] hover:text-white transition-colors">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-[#FF3B3B]/40 bg-[#090C12] text-[#FF3B3B] focus:ring-[#FF3B3B] accent-[#FF3B3B]"
          />
          <span>
            I agree to the{' '}
            <strong className="text-white font-semibold underline underline-offset-2 hover:text-[#FF3B3B] transition-colors">
              Terms of Service
            </strong>{' '}
            &amp;{' '}
            <strong className="text-white font-semibold underline underline-offset-2 hover:text-[#FF3B3B] transition-colors">
              Privacy Policy
            </strong>
          </span>
        </label>
      </div>

      <button
        type="submit"
        disabled={loading || !isPasswordValid || !acceptedTerms}
        className="w-full cursor-pointer flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#FF3B3B] via-[#E60000] to-[#C40000] hover:brightness-110 text-white font-black text-xs uppercase tracking-wider transition-all duration-200 shadow-lg shadow-[#FF3B3B]/25 disabled:opacity-40 disabled:cursor-not-allowed mt-3"
      >
        {loading ? (
          <div className="w-4 h-4 border-2 border-t-white border-r-transparent rounded-full animate-spin" />
        ) : (
          <>
            <span>Register Account</span>
            <ChevronRight className="w-4 h-4" />
          </>
        )}
      </button>
    </motion.form>
  );
}
