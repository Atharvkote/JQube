import React from 'react';
import { motion } from 'framer-motion';
import { Terminal, ShieldCheck } from 'lucide-react';
import { FaGithub } from 'react-icons/fa';

export function AuthVisualHero() {
  return (
    <div className="w-full lg:w-[40%] space-y-6 text-center lg:text-left shrink-0">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="space-y-4"
      >
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#FF3B3B]/20 to-red-900/10 border border-[#FF3B3B]/30 text-[#FF3B3B] text-xs font-semibold backdrop-blur-md shadow-[0_0_15px_rgba(255,59,59,0.15)]">
          <Terminal className="text-[#FF3B3B] w-4 h-4" />
          <span className="text-white">Version v1.0.0</span>
        </div>

        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white leading-[1.15]">
          Less "Oops", more <br />
          <span className="bg-gradient-to-r from-[#FF3B3B] via-[#FF6666] to-orange-400 bg-clip-text text-transparent drop-shadow-sm">
            "Fixed &amp; Merged".
          </span>
        </h1>

        <p className="text-xs sm:text-sm text-[#9095A1] max-w-md mx-auto lg:mx-0 leading-relaxed font-normal">
          Seamlessly authenticate to scan repositories, trigger real-time AI vulnerability remediation, and dispatch automated GitHub pull requests.
        </p>
      </motion.div>

      {/* Feature Highlights Stack */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-3 max-w-md mx-auto lg:mx-0">
        <div className="flex items-start gap-3 p-3.5 bg-[#121620]/60 border border-[#FF3B3B]/15 rounded-xl text-left backdrop-blur-md transition-all hover:border-[#FF3B3B]/30">
          <div className="p-2 bg-[#FF3B3B]/10 rounded-lg text-[#FF3B3B] border border-[#FF3B3B]/20 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white">6-Digit Email OTP</h4>
            <p className="text-[11px] text-[#8E939E] mt-0.5 leading-snug">
              Automated verification code dispatch for verified user identity.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 p-3.5 bg-[#121620]/60 border border-[#FF3B3B]/15 rounded-xl text-left backdrop-blur-md transition-all hover:border-[#FF3B3B]/30">
          <div className="p-2 bg-[#FF3B3B]/10 rounded-lg text-[#FF3B3B] border border-[#FF3B3B]/20 shrink-0">
            <FaGithub className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white">Connected with GitHub</h4>
            <p className="text-[11px] text-[#8E939E] mt-0.5 leading-snug">
              Connected your GitHub Account and you ready to go!!
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
