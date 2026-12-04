// JQube — Authentication Command Center (TSX)
// Composition page: Login & Registration vault with glowing red styling and email OTP routing.

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, Terminal, LogIn, UserPlus } from 'lucide-react';
import logo from '@/assets/logo.png';
import { useAuthForm } from '../hooks/useAuthForm';
import { AuthVisualHero } from '../components/AuthVisualHero';
import { LoginForm } from '../components/LoginForm';
import { RegisterForm } from '../components/RegisterForm';

export default function AuthPage() {
  const navigate = useNavigate();
  const {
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
    setErrorMessage,
    isMinLen,
    hasNumber,
    hasSpecial,
    isPasswordValid,
    passwordStrengthScore,
    handleLoginSubmit,
    handleRegisterSubmit,
  } = useAuthForm();

  return (
    <div className="min-h-screen bg-[#07080B] text-white flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-hidden selection:bg-[#FF3B3B] selection:text-white">
      {/* Background Animated Gradient Mesh Glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[600px] h-[600px] bg-[#FF3B3B]/10 rounded-full blur-[140px] pointer-events-none animate-pulse -z-10" />
      <div
        className="absolute bottom-[-10%] right-[-10%] w-[600px] h-[600px] bg-red-600/10 rounded-full blur-[140px] pointer-events-none animate-pulse -z-10"
        style={{ animationDelay: '3s' }}
      />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-[#FF3B3B]/5 rounded-full blur-[180px] pointer-events-none -z-10" />

      {/* Futuristic Cyber Grid Pattern */}
      <div className="absolute inset-0 bg-[radial-gradient(#FF3B3B_1px,transparent_1px)] [background-size:32px_32px] opacity-[0.03] pointer-events-none -z-10" />

      {/* Top Header */}
      <header className="flex items-center justify-between max-w-7xl mx-auto w-full z-20">
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate('/auth')}>
          <img
            src={logo}
            loading="lazy"
            alt="JQube Logo"
            className="h-10 md:h-20 w-auto object-contain transition-transform hover:scale-105"
          />
        </div>
      </header>

      {/* Main Container — Left Hero (40%) + Right Vault Card (60%) */}
      <main className="flex-1 flex flex-col lg:flex-row items-center justify-between gap-10 lg:gap-12 max-w-7xl mx-auto w-full py-2 lg:py-4 z-10">
        <AuthVisualHero />

        {/* Right Side: Ultra-Modern Expanded Red Vault Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15, duration: 0.5 }}
          className="w-full lg:w-[60%] max-w-xl relative"
        >
          {/* Decorative Offset Red Glow Box behind card */}
          <div className="absolute -top-3 -right-3 bottom-3 left-3 border border-[#FF3B3B]/35 bg-transparent rounded-3xl pointer-events-none -z-10 shadow-[0_0_35px_rgba(255,59,59,0.15)]" />

          {/* Main Form Card */}
          <div className="bg-[#121620]/95 border border-[#FF3B3B]/25 p-6 sm:p-8 rounded-3xl shadow-[0_0_50px_-10px_rgba(0,0,0,0.85)] backdrop-blur-2xl relative overflow-hidden flex flex-col justify-between min-h-[500px]">
            <div className="absolute top-0 right-0 w-40 h-40 bg-[#FF3B3B]/10 rounded-full blur-3xl pointer-events-none -z-10" />

            <div>
              {/* Segmented Glowing Red Pill Switch */}
              <div className="relative flex bg-[#0A0D13] p-1.5 rounded-2xl border border-[#FF3B3B]/25 mb-6 shadow-inner">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('login');
                    setErrorMessage(null);
                  }}
                  className={`relative flex-1 py-3 px-4 flex items-center justify-center gap-2 text-xs font-black tracking-wide rounded-xl transition-colors z-10 ${
                    activeTab === 'login' ? 'text-white' : 'text-[#8E939E] hover:text-white'
                  }`}
                >
                  {activeTab === 'login' && (
                    <motion.div
                      layoutId="redAuthPill"
                      className="absolute inset-0 bg-gradient-to-r from-[#FF3B3B] to-[#D32F2F] rounded-xl shadow-[0_0_16px_rgba(255,59,59,0.5)] -z-10"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    />
                  )}
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('register');
                    setErrorMessage(null);
                  }}
                  className={`relative flex-1 py-3 px-4 flex items-center justify-center gap-2 text-xs font-black tracking-wide rounded-xl transition-colors z-10 ${
                    activeTab === 'register' ? 'text-white' : 'text-[#8E939E] hover:text-white'
                  }`}
                >
                  {activeTab === 'register' && (
                    <motion.div
                      layoutId="redAuthPill"
                      className="absolute inset-0 bg-gradient-to-r from-[#FF3B3B] to-[#D32F2F] rounded-xl shadow-[0_0_16px_rgba(255,59,59,0.5)] -z-10"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    />
                  )}
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Register</span>
                </button>
              </div>

              {/* Form Header */}
              <div className="text-center mb-5">
                <h2 className="text-2xl font-black text-white tracking-tight">
                  {activeTab === 'login' ? 'Welcome Back' : 'Create an Account'}
                </h2>
                <p className="text-xs text-[#8E939E] mt-1 font-medium">
                  {activeTab === 'login'
                    ? 'Enter your credentials to access the DevSecOps workspace'
                    : 'Sign up to receive a 6-digit email OTP verification code'}
                </p>
              </div>

              {/* Animated Form Switch */}
              <AnimatePresence mode="wait">
                {activeTab === 'login' ? (
                  <LoginForm
                    loginForm={loginForm}
                    setLoginForm={setLoginForm}
                    showLoginPassword={showLoginPassword}
                    setShowLoginPassword={setShowLoginPassword}
                    loading={loading}
                    onSubmit={handleLoginSubmit}
                  />
                ) : (
                  <RegisterForm
                    registerForm={registerForm}
                    setRegisterForm={setRegisterForm}
                    showRegisterPassword={showRegisterPassword}
                    setShowRegisterPassword={setShowRegisterPassword}
                    acceptedTerms={acceptedTerms}
                    setAcceptedTerms={setAcceptedTerms}
                    isMinLen={isMinLen}
                    hasNumber={hasNumber}
                    hasSpecial={hasSpecial}
                    isPasswordValid={isPasswordValid}
                    passwordStrengthScore={passwordStrengthScore}
                    loading={loading}
                    onSubmit={handleRegisterSubmit}
                  />
                )}
              </AnimatePresence>
            </div>

            {/* Card Footer Info */}
            <div className="flex flex-col items-center justify-between text-[11px] text-[#71717A] px-1 pt-4 border-t border-[#FF3B3B]/15 mt-5 font-medium">
              <span className="flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-[#FF3B3B]" /> 256-Bit Encrypted Communication
              </span>
              <span className="flex items-center gap-2 mt-1">
                <Terminal className="w-3.5 h-3.5 text-[#FF3B3B]" /> Automated 6-Digit Email OTP Included
              </span>
            </div>
          </div>
        </motion.div>
      </main>

      {/* Modern Footer */}
      <footer className="text-center py-4 border-t border-[#FF3B3B]/15 text-[#71717A] text-xs max-w-7xl mx-auto w-full flex flex-col sm:flex-row justify-between items-center gap-2 font-mono">
        <p>© 2026 JQube DevSecOps Platform. All Rights Reserved.</p>
      </footer>
    </div>
  );
}
