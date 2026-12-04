// JQube — VS Code Syntax Highlighting & Language Mapper (TSX)

import React from 'react';
import { FaDocker, FaJava, FaPython } from 'react-icons/fa';
import { SiYaml } from 'react-icons/si';
import { FileCode, FileText, Terminal, Lock } from 'lucide-react';

export function getFileIcon(lang: string, name: string): React.ReactNode {
  const lower = name.toLowerCase();
  if (lower.includes('docker')) return <FaDocker className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
  if (lang === 'java' || lower.endsWith('.java')) return <FaJava className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
  if (lang === 'yaml' || lower.endsWith('.yml') || lower.endsWith('.yaml')) return <SiYaml className="w-3.5 h-3.5 text-orange-400 shrink-0" />;
  if (lang === 'python' || lower.endsWith('.py')) return <FaPython className="w-3.5 h-3.5 text-blue-400 shrink-0" />;
  if (lower.endsWith('.md')) return <FileText className="w-3.5 h-3.5 text-purple-400 shrink-0" />;
  if (lower.endsWith('.json')) return <FileCode className="w-3.5 h-3.5 text-amber-300 shrink-0" />;
  if (lower.endsWith('.xml')) return <FileCode className="w-3.5 h-3.5 text-orange-400 shrink-0" />;
  if (lower.endsWith('.sh')) return <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
  if (lower.startsWith('.env') || lower.includes('secret')) return <Lock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
  if (lower.endsWith('.jsx') || lower.endsWith('.tsx')) return <FileCode className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
  if (lower.endsWith('.js') || lower.endsWith('.ts')) return <FileCode className="w-3.5 h-3.5 text-yellow-400 shrink-0" />;
  if (lower.endsWith('.css') || lower.endsWith('.scss')) return <FileCode className="w-3.5 h-3.5 text-pink-400 shrink-0" />;
  if (lower.endsWith('.html')) return <FileCode className="w-3.5 h-3.5 text-orange-500 shrink-0" />;
  return <FileCode className="w-3.5 h-3.5 text-zinc-400 shrink-0" />;
}

export function getSevBadge(sev: string): string {
  switch ((sev || '').toUpperCase()) {
    case 'CRITICAL':
      return 'bg-[#220B0E] text-rose-300 border-rose-800/60';
    case 'HIGH':
      return 'bg-rose-950/40 text-rose-300 border-rose-800/50';
    case 'MEDIUM':
      return 'bg-amber-950/40 text-amber-300 border-amber-800/50';
    default:
      return 'bg-sky-950/40 text-sky-300 border-sky-800/50';
  }
}

export function renderVSCodeSyntaxLine(line: string, language: string): React.ReactNode {
  if (!line) return <span>&nbsp;</span>;

  const trimmed = line.trim();

  // Comments
  if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
    return <span className="text-zinc-500 italic font-mono">{line}</span>;
  }

  // JSON syntax
  if (language === 'json' || line.includes('":')) {
    const parts = line.split(/(".*?"|[:{}\[\],]|\b\d+\b)/g).filter(Boolean);
    return (
      <span className="font-mono">
        {parts.map((p, i) => {
          if (p.startsWith('"') && p.endsWith('"')) {
            const nextPart = parts[i + 1];
            const isKey = nextPart && nextPart.trim().startsWith(':');
            return (
              <span key={i} className={isKey ? 'text-sky-300 font-semibold' : 'text-emerald-300'}>
                {p}
              </span>
            );
          }
          if (p === ':' || p === '{' || p === '}' || p === '[' || p === ']' || p === ',') {
            return (
              <span key={i} className="text-zinc-500">
                {p}
              </span>
            );
          }
          if (/^\d+$/.test(p.trim())) {
            return (
              <span key={i} className="text-amber-300 font-mono">
                {p}
              </span>
            );
          }
          if (p.trim() === 'true' || p.trim() === 'false' || p.trim() === 'null') {
            return (
              <span key={i} className="text-purple-400 font-bold">
                {p}
              </span>
            );
          }
          return <span key={i} className="text-zinc-300">{p}</span>;
        })}
      </span>
    );
  }

  // Dockerfile
  if (language === 'dockerfile' || /^(FROM|WORKDIR|COPY|RUN|USER|EXPOSE|ENTRYPOINT|CMD|ENV|ARG)\b/i.test(trimmed)) {
    const parts = line.split(/\b(FROM|WORKDIR|COPY|RUN|USER|EXPOSE|ENTRYPOINT|CMD|ENV|ARG|AS)\b/i);
    return (
      <span className="font-mono">
        {parts.map((p, i) => {
          if (/^(FROM|WORKDIR|COPY|RUN|USER|EXPOSE|ENTRYPOINT|CMD|ENV|ARG|AS)$/i.test(p)) {
            return <span key={i} className="text-purple-400 font-bold">{p}</span>;
          }
          if (p.includes('"') || p.includes("'")) {
            return <span key={i} className="text-emerald-300">{p}</span>;
          }
          return <span key={i} className="text-zinc-300">{p}</span>;
        })}
      </span>
    );
  }

  // YAML
  if (language === 'yaml' || (trimmed.includes(':') && !trimmed.includes('{') && !trimmed.includes(';'))) {
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0 && !line.slice(0, colonIdx).includes('"')) {
      const key = line.slice(0, colonIdx);
      const val = line.slice(colonIdx + 1);
      return (
        <span className="font-mono">
          <span className="text-sky-300 font-semibold">{key}:</span>
          <span className="text-emerald-300">{val}</span>
        </span>
      );
    }
  }

  // JavaScript / JSX / TypeScript / Java
  const jsKeywords = [
    'import', 'export', 'default', 'from', 'const', 'let', 'var', 'function', 'return',
    'if', 'else', 'async', 'await', 'try', 'catch', 'class', 'new', 'require', 'throw',
    'package', 'public', 'private', 'protected', 'void', 'interface', 'type', 'switch', 'case', 'extends'
  ];
  const parts = line.split(/(".*?"|'.*?'|`.*?`|\b(?:import|export|default|from|const|let|var|function|return|if|else|async|await|try|catch|class|new|require|throw|package|public|private|protected|void|interface|type|switch|case|extends)\b|<\/?[\w\-]+|\b\d+\b)/g).filter(Boolean);

  return (
    <span className="font-mono">
      {parts.map((p, i) => {
        if (jsKeywords.includes(p)) {
          return <span key={i} className="text-purple-400 font-bold">{p}</span>;
        }
        if ((p.startsWith('"') && p.endsWith('"')) || (p.startsWith("'") && p.endsWith("'")) || (p.startsWith('`') && p.endsWith('`'))) {
          return <span key={i} className="text-emerald-300">{p}</span>;
        }
        if (p.startsWith('<') || p.startsWith('</')) {
          return <span key={i} className="text-sky-400 font-semibold">{p}</span>;
        }
        if (/^\d+$/.test(p.trim())) {
          return <span key={i} className="text-amber-300">{p}</span>;
        }
        if (p.startsWith('@')) {
          return <span key={i} className="text-amber-400 font-semibold">{p}</span>;
        }
        return <span key={i} className="text-zinc-200">{p}</span>;
      })}
    </span>
  );
}

export function detectCodeLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'yaml';
  if (lower.endsWith('.js') || lower.endsWith('.jsx')) return 'javascript';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('dockerfile') || lower.includes('dockerfile')) return 'dockerfile';
  if (lower.endsWith('.sh') || lower.endsWith('.bash')) return 'shell';
  return 'text';
}
