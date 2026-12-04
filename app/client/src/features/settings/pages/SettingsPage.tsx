// JQube — Settings Page (TSX)

import React from 'react';
import { useApp } from '@/hooks';
import CICDGenerator from '@/shared/components/data-display/cicd-generator';
import { Bell, Cpu, LogOut } from 'lucide-react';
import { notify } from '@/shared/utils/notifications';

export default function Settings() {
  const { settings, setSettings, logout } = useApp();

  const handleToggle = (key: keyof typeof settings, label: string) => {
    setSettings((prev) => {
      const nextVal = !prev[key];
      notify.success(`${label} ${nextVal ? 'enabled' : 'disabled'}`, {
        description: 'Your platform settings have been updated.',
      });
      return {
        ...prev,
        [key]: nextVal,
      };
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Title */}
      <div>
        <h2 className="text-base font-bold text-white tracking-wide">
          Platform Configurations
        </h2>
        <p className="text-xs text-[#A1A1AA] mt-0.5 leading-[1.7]">
          Control JQube vulnerability scanners, CI/CD integrations, webhook alerts, and session preferences.
        </p>
      </div>

      {/* CI/CD Generator Section */}
      <CICDGenerator />

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left config settings list */}
        <div className="lg:col-span-2 space-y-6">
          {/* Automated Remediation config */}
          <div className="bg-[#151922] border border-[#FF3B3B]/15 p-6 rounded-xl space-y-4 shadow-xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 border-b border-[#FF3B3B]/15 pb-3">
              <Cpu className="w-4.5 h-4.5 text-[#FF3B3B]" />
              <span>Remediation Engine Configurations</span>
            </h3>

            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-0.5">
                  <h4 className="text-xs font-semibold text-white">
                    Continuous Integration Scans
                  </h4>
                  <p className="text-[10px] text-[#A1A1AA] max-w-md leading-relaxed">
                    Runs scans automatically on GitHub webhooks (Push and Pull Requests).
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoRemediation}
                    onChange={() => handleToggle('autoRemediation', 'Continuous Integration scans')}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-[#0F1117] border border-[#FF3B3B]/15 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#71717A] after:border-[#71717A] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#FF3B3B] peer-checked:after:bg-white" />
                </label>
              </div>

              <div className="flex items-start justify-between gap-4">
                <div className="space-y-0.5">
                  <h4 className="text-xs font-semibold text-white">
                    Auto-Apply Secure PR Patches
                  </h4>
                  <p className="text-[10px] text-[#A1A1AA] max-w-md leading-relaxed">
                    Open secure pull requests immediately when AI determines confidence score &gt; 90%.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.emailNotifications}
                    onChange={() => handleToggle('emailNotifications', 'Auto-apply secure PR patches')}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-[#0F1117] border border-[#FF3B3B]/15 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#71717A] after:border-[#71717A] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#FF3B3B] peer-checked:after:bg-white" />
                </label>
              </div>
            </div>
          </div>

          {/* Webhook Alerts config */}
          <div className="bg-[#151922] border border-[#FF3B3B]/15 p-6 rounded-xl space-y-4 shadow-xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2 border-b border-[#FF3B3B]/15 pb-3">
              <Bell className="w-4.5 h-4.5 text-[#FF3B3B]" />
              <span>Channel Integration alerts</span>
            </h3>

            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-0.5">
                  <h4 className="text-xs font-semibold text-white">
                    Slack Webhook Alerts
                  </h4>
                  <p className="text-[10px] text-[#A1A1AA] max-w-md leading-relaxed">
                    Send warnings immediately to Slack channel upon critical severity findings.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.slackAlerts}
                    onChange={() => handleToggle('slackAlerts', 'Slack webhook alerts')}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-[#0F1117] border border-[#FF3B3B]/15 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#71717A] after:border-[#71717A] after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#FF3B3B] peer-checked:after:bg-white" />
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Right side Session Management */}
        <div className="space-y-6">
          <div className="bg-[#151922] border border-[#FF3B3B]/15 p-6 rounded-xl space-y-5 shadow-xl">
            <h3 className="text-xs font-bold text-white tracking-wide uppercase border-b border-[#FF3B3B]/15 pb-3">
              Session management
            </h3>

            <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
              Disconnect from verified GitHub credentials. This will lock workspace access until logging in again.
            </p>

            <button
              onClick={logout}
              className="w-full flex items-center justify-center gap-2 py-2 px-4 border border-[#FF3B3B]/30 hover:border-[#FF3B3B] bg-[#FF3B3B]/10 hover:bg-[#FF3B3B]/20 text-[#FF3B3B] rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Log out of session</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
