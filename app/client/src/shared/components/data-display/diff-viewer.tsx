// JQube — Professional IDE Diff Viewer Component (TSX)
// Inspired by JetBrains, Cursor, and GitHub review workspaces (User Reference Images 4 & 5).
// Features macOS window controls, side-by-side split, unified inline view, hunk counters, word highlighting, and copy controls.

import { memo, useState, useMemo } from 'react';
import ReactDiffViewer from 'react-diff-viewer-continued';
import { toast } from 'sonner';
import {
  Copy,
  Check,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  FileCode,
  ArrowRight,
  ExternalLink,
} from 'lucide-react';

interface DiffViewerProps {
  oldCode: string;
  newCode: string;
  splitView?: boolean;
  fileName?: string;
  commitSha?: string;
  differencesCount?: number;
}

/**
 * Heals partial snippets, unified diffs, or isolated version pins into the complete file content
 * to ensure ReactDiffViewer displays only the genuine modified lines against the full source file
 * without marking thousands of unmodified lines as removed.
 */
function resolveRemediatedFullContent(oldCode: string, newCode: string, fileName?: string): string {
  if (!oldCode || !newCode) return newCode || oldCode || '';
  if (oldCode === newCode) return newCode;

  const oldLines = oldCode.split('\n');
  const newLines = newCode.split('\n');

  const isDiffFormat =
    newCode.startsWith('---') ||
    newCode.startsWith('+++') ||
    newCode.startsWith('@@') ||
    newLines.some((l) => l.startsWith('@@ -'));

  // If newCode is already the full file (>70% of lines) and not a raw diff header, return as-is
  if (!isDiffFormat && (oldLines.length < 20 || newLines.length >= oldLines.length * 0.7)) {
    return newCode;
  }

  let healed = oldCode;

  // 1. Process unified diff hunks if present
  if (isDiffFormat) {
    try {
      const hunks = newCode.split(/(?=@@ -\d+)/g);
      for (const hunk of hunks) {
        if (!hunk.startsWith('@@')) continue;
        const lines = hunk.split('\n');
        for (const line of lines) {
          if (line.startsWith('+') && !line.startsWith('+++')) {
            const addedLine = line.substring(1).trim();
            const pkgMatch = addedLine.match(/"([^"]+)":\s*"([^"]+)"/);
            if (pkgMatch) {
              const [_, pkg, ver] = pkgMatch;
              const regex = new RegExp(`("${pkg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}":\\s*")[^"]+(")`, 'g');
              if (regex.test(healed)) {
                healed = healed.replace(regex, `$1${ver}$2`);
              }
            }
          }
        }
      }
      if (healed !== oldCode) return healed;
    } catch {
      // Fall through to snippet healing
    }
  }

  // 2. Clean snippet: remove unified diff prefixes if any
  const cleanSnippet = newCode.replace(/^[+-]\s*/gm, '').trim();

  // 2a. JSON dependency key-value pairs (e.g. "@radix-ui/react-tabs": "1.2.2")
  const pkgVerMatches = Array.from(cleanSnippet.matchAll(/"([^"]+)":\s*"([^"]+)"/g));
  if (pkgVerMatches.length > 0) {
    for (const match of pkgVerMatches) {
      const pkg = match[1];
      const ver = match[2];
      const pkgEscaped = pkg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      // Check for direct package key in dependencies or packages
      const directDepRegex = new RegExp(`("${pkgEscaped}":\\s*")[^"]+(")`, 'g');
      if (directDepRegex.test(healed)) {
        healed = healed.replace(directDepRegex, `$1${ver}$2`);
      }

      // Check package-lock.json node_modules or package block
      const targetSearch = `"${pkg}"`;
      let searchIdx = 0;
      while (searchIdx < healed.length) {
        const idx = healed.indexOf(targetSearch, searchIdx);
        if (idx === -1) break;
        const post = healed.substring(idx, Math.min(healed.length, idx + 400));
        const vMatch = post.match(/("version":\s*")[^"]+(")/);
        if (vMatch && vMatch.index !== undefined) {
          const start = idx + vMatch.index;
          const end = start + vMatch[0].length;
          healed = healed.substring(0, start) + `${vMatch[1]}${ver}${vMatch[2]}` + healed.substring(end);
          searchIdx = end + 10;
        } else {
          searchIdx = idx + targetSearch.length;
        }
      }
    }
    if (healed !== oldCode) return healed;
  }

  // 2b. YAML lockfile specifier / version bump (pnpm-lock.yaml / yarn.lock)
  const yamlPkgMatches = Array.from(
    cleanSnippet.matchAll(/([@a-zA-Z0-9_\-\/]+):\s*(?:specifier:[^\n]+\n\s*)?version:\s*([^\s\n"']+)/g)
  );
  if (yamlPkgMatches.length > 0) {
    for (const match of yamlPkgMatches) {
      const pkg = match[1];
      const ver = match[2];
      const idx = healed.indexOf(`${pkg}:`);
      if (idx !== -1) {
        const post = healed.substring(idx, idx + 300);
        const vMatch = post.match(/(version:\s*['"]?)[^'"\s\n]+(['"]?)/);
        if (vMatch) {
          healed = healed.substring(0, idx) + post.replace(vMatch[0], `${vMatch[1]}${ver}${vMatch[2]}`) + healed.substring(idx + 300);
        }
      }
    }
    if (healed !== oldCode) return healed;
  }

  // 2c. General version bump fallback if snippet contains a semver string
  const semverMatches = cleanSnippet.match(/\b\d+\.\d+\.\d+(?:-[a-zA-Z0-9.]+)?\b/g);
  if (semverMatches && semverMatches.length > 0) {
    const fixedVer = semverMatches[semverMatches.length - 1];
    const oldVer = semverMatches.length >= 2 ? semverMatches[0] : null;
    if (oldVer && healed.includes(oldVer)) {
      healed = healed.replace(new RegExp(oldVer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), fixedVer);
      return healed;
    }
  }

  return healed !== oldCode ? healed : newCode;
}

function DiffViewerComponent({
  oldCode,
  newCode,
  splitView = true,
  fileName,
  commitSha = 'HEAD',
  differencesCount = 3,
}: DiffViewerProps) {
  const [copied, setCopied] = useState(false);
  const [showDiff, setShowDiff] = useState(true);
  const [isSplit, setIsSplit] = useState(splitView);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [highlightWords, setHighlightWords] = useState(true);

  // Surgically heal snippets or diffs against the full original file
  const resolvedNewCode = useMemo(() => {
    return resolveRemediatedFullContent(oldCode, newCode, fileName);
  }, [oldCode, newCode, fileName]);

  const handleCopyFixed = async () => {
    await navigator.clipboard.writeText(resolvedNewCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const customStyles = {
    variables: {
      dark: {
        diffViewerBackground: '#070A10',
        diffViewerTitleBackground: '#0C1018',
        addedBackground: 'rgba(16, 185, 129, 0.12)',
        addedColor: '#34D399',
        removedBackground: 'rgba(239, 68, 68, 0.14)',
        removedColor: '#F87171',
        wordAddedBackground: 'rgba(16, 185, 129, 0.28)',
        wordRemovedBackground: 'rgba(239, 68, 68, 0.32)',
        addedGutterBackground: 'rgba(16, 185, 129, 0.08)',
        removedGutterBackground: 'rgba(239, 68, 68, 0.08)',
        gutterBackground: '#070A10',
        gutterBackgroundDark: '#070A10',
        highlightBackground: 'rgba(255, 59, 59, 0.06)',
        highlightGutterBackground: 'rgba(255, 59, 59, 0.1)',
        codeFoldBackground: '#121622',
        codeFoldGutterBackground: '#070A10',
        codeFoldContentColor: '#8B949E',
        emptyLineBackground: '#070A10',
      },
    },
    line: {
      padding: '3px 12px',
      fontSize: '12px',
      lineHeight: '1.6',
      fontFamily: '"JetBrains Mono", "Fira Code", monospace',
    },
    gutter: {
      padding: '3px 12px',
      fontSize: '11px',
      color: '#484F58',
      userSelect: 'none' as const,
      borderRight: '1px solid rgba(255, 255, 255, 0.08)',
    },
    contentText: {
      fontFamily: '"JetBrains Mono", "Fira Code", monospace',
      fontSize: '12px',
    },
    titleBlock: {
      background: '#0C1018',
      padding: '8px 16px',
      borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
      fontSize: '11px',
      fontWeight: 'bold',
      fontFamily: '"JetBrains Mono", monospace',
      color: '#8B949E',
    },
  };

  return (
    <div className="h-full bg-[#070A10] border border-white/15 rounded-xl overflow-hidden shadow-xl flex flex-col">
      {/* 1. IDE TOP TITLEBAR WITH RESPONSIVE CONTROLS */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-[#0C1018] border-b border-white/15 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* macOS window controls */}
          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <div className="w-2.5 h-2.5 rounded-full bg-[#FF5F56] border border-[#E0443E]" />
            <div className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E] border border-[#DEA123]" />
            <div className="w-2.5 h-2.5 rounded-full bg-[#27C93F] border border-[#1AAB29]" />
          </div>

          <span className="text-zinc-600 hidden sm:inline">|</span>

          {/* Commit & File Breadcrumb */}
          <div className="flex items-center gap-1.5 text-xs font-mono min-w-0 truncate">
            <span className="text-zinc-500 hidden md:inline">Commit:</span>
            <span className="text-emerald-400 font-bold shrink-0">{commitSha.substring(0, 7)}</span>
            {fileName && (
              <>
                <span className="text-zinc-600">/</span>
                <span className="text-zinc-200 font-semibold truncate max-w-[130px] sm:max-w-[200px] md:max-w-xs" title={fileName}>
                  {fileName}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Right Toolbar Controls (Matching User Reference Image 3) */}
        <div className="flex items-center flex-wrap gap-2 shrink-0">
          {/* Split / Inline Viewer Toggle */}
          <button
            onClick={() => setIsSplit(!isSplit)}
            className="px-3 py-1 text-xs font-mono text-zinc-200 hover:text-white bg-[#121622] hover:bg-[#181F2E] border border-white/20 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            title="Toggle Side-by-side or Unified diff view"
          >
            <span>{isSplit ? 'Side-by-side viewer' : 'Unified viewer'}</span>
            <ChevronDown className="w-3 h-3 text-zinc-400" />
          </button>

          {/* Whitespace Toggle */}
          <button
            onClick={() => setIgnoreWhitespace(!ignoreWhitespace)}
            className={`px-3 py-1 text-xs font-mono border rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${
              ignoreWhitespace
                ? 'bg-[#121622] text-zinc-300 border-white/20'
                : 'bg-[#121622] text-zinc-400 border-white/20 hover:text-zinc-200'
            }`}
            title={ignoreWhitespace ? 'Ignoring whitespace changes' : 'Do not ignore whitespace'}
          >
            <span>{ignoreWhitespace ? 'Ignore whitespace' : 'Do not ignore'}</span>
          </button>

          {/* Highlight words */}
          <button
            onClick={() => setHighlightWords(!highlightWords)}
            className={`px-3 py-1 text-xs font-mono border rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${
              highlightWords
                ? 'bg-emerald-950/40 text-emerald-400 border-emerald-500/50'
                : 'bg-[#121622] text-zinc-400 border-white/20 hover:text-zinc-200'
            }`}
            title="Toggle word-level difference highlighting"
          >
            <span>Highlight words</span>
          </button>

          {/* Copy Patched Code Button */}
          <button
            onClick={handleCopyFixed}
            className="px-3.5 py-1.5 bg-[#00A86B] hover:bg-[#00BF7A] text-white rounded-lg text-xs font-mono font-bold transition-all shadow-md shadow-[#00A86B]/25 flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            title="Copy remediated code to clipboard"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Patched Code</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2. SUB-TOOLBAR: DIFFERENCES COUNTER & HUNK NAVIGATION */}
      <div className="px-3 sm:px-4 py-1.5 bg-[#090D14] border-b border-white/15 flex items-center justify-between text-xs font-mono text-zinc-400 shrink-0">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <span className="text-zinc-300 font-bold truncate">
            Diff Preview
          </span>
          <span className="text-zinc-600">•</span>
          <span className="text-[11px] text-zinc-400">
            {differencesCount} differences
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-zinc-500 hidden sm:inline">Hunks:</span>
          <button
            onClick={() => {
              const el = document.querySelector('.diff-code-inserted, .diff-code-deleted');
              el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }}
            className="p-1 hover:text-white bg-zinc-800/60 rounded border border-white/10 transition-colors cursor-pointer"
            title="Previous difference"
          >
            <ChevronUp className="w-3 h-3" />
          </button>
          <button
            onClick={() => {
              const el = document.querySelector('.diff-code-inserted, .diff-code-deleted');
              el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }}
            className="p-1 hover:text-white bg-zinc-800/60 rounded border border-white/10 transition-colors cursor-pointer"
            title="Next difference"
          >
            <ChevronDown className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 3. DIFF CONTENT (SPLIT OR UNIFIED) */}
      {showDiff && (
        <div className="flex-1 min-h-0 overflow-auto scrollbar-none [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden bg-[#070A10]">
          <ReactDiffViewer
            oldValue={oldCode}
            newValue={resolvedNewCode}
            splitView={isSplit}
            useDarkTheme
            styles={customStyles}
            leftTitle="Original Source File"
            rightTitle="Remediated Code (R-Agent AI)"
            disableWordDiff={!highlightWords}
          />
        </div>
      )}
    </div>
  );
}

export default memo(DiffViewerComponent);
