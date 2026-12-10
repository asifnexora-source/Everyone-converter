import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Info,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useWorkspaceMode } from '../context/WorkspaceModeContext';
import { apiFetch } from '../lib/apiClient';
import {
  base64ToUtf8,
  binaryBytesToText,
  cleanTextContent,
  computeTextStats,
  convertToUnicodeFormats,
  decodeUnicodeEscapes,
  generateFancyStyles,
  generateLoremIpsum,
  htmlToPlainText,
  plainTextToHtml,
  reverseGraphemes,
  romanToBanglaPhonetic,
  textToBinaryBytes,
  toCamelCase,
  toSentenceCase,
  toSnakeCase,
  toTitleCase,
  utf8ToBase64,
} from '../utils/textToolHelpers';

interface TextToolsWorkspaceProps {
  slug: string;
}

const BANGLA_KEY_GROUPS = [
  { label: 'স্বরবর্ণ', keys: ['অ', 'আ', 'ই', 'ঈ', 'উ', 'ঊ', 'ঋ', 'এ', 'ঐ', 'ও', 'ঔ'] },
  { label: 'কার চিহ্ন', keys: ['া', 'ি', 'ী', 'ু', 'ূ', 'ৃ', 'ে', 'ৈ', 'ো', 'ৌ', '্', 'ং', 'ঃ', 'ঁ', '।'] },
  {
    label: 'ব্যঞ্জনবর্ণ',
    keys: [
      'ক', 'খ', 'গ', 'ঘ', 'ঙ', 'চ', 'ছ', 'জ', 'ঝ', 'ঞ',
      'ট', 'ঠ', 'ড', 'ঢ', 'ণ', 'ত', 'থ', 'দ', 'ধ', 'ন',
      'প', 'ফ', 'ব', 'ভ', 'ম', 'য', 'র', 'ল', 'শ', 'ষ', 'স', 'হ', 'ড়', 'ঢ়', 'য়', 'ৎ',
    ],
  },
  { label: 'যুক্তাক্ষর', keys: ['ক্ষ', 'জ্ঞ', 'ত্র', 'শ্র', 'ক্ত', 'ন্ত', 'ন্দ', 'স্ট', 'ঙ্গ', 'ম্ব'] },
];

const COUNTER_SLUGS = new Set([
  'word-counter',
  'character-counter',
  'character-counter-no-spaces',
  'sentence-counter',
  'paragraph-counter',
  'line-counter',
]);

const DEFAULT_TRANSFORM_BY_SLUG: Record<string, string> = {
  'case-converter': 'upper',
  'uppercase-converter': 'upper',
  'lowercase-converter': 'lower',
  'title-case-converter': 'title',
  'sentence-case-converter': 'sentence',
  'text-reverser': 'rev-chars',
  'remove-extra-spaces': 'spaces',
  'text-cleaner': 'cleaner',
  'remove-duplicate-lines': 'dedupe',
  'sort-text-alphabetically': 'sort-asc',
  'text-formatter': 'trim-lines',
  'find-and-replace': 'find-replace',
  'lorem-ipsum-generator': 'lorem',
  'random-text-generator': 'random',
  'base64-text-converter': 'b64-encode',
  'binary-text-converter': 'bin-encode',
  'text-to-html': 'text-to-html',
  'html-to-text': 'html-to-text',
  'unicode-converter': 'unicode-decode',
};

export const TextToolsWorkspace: React.FC<TextToolsWorkspaceProps> = ({ slug }) => {
  const { recordToolUsage } = useApp();
  const { mode: workspaceMode } = useWorkspaceMode();
  const [input, setInput] = useState('');
  const [debouncedInput, setDebouncedInput] = useState('');
  const [compareRight, setCompareRight] = useState(
    'Everything Converter\nAll Your Digital Tools in One Place!\nFast, private browser processing.',
  );
  const [copied, setCopied] = useState(false);
  const [outputText, setOutputText] = useState('');
  const [activeTransform, setActiveTransform] = useState<string>(DEFAULT_TRANSFORM_BY_SLUG[slug] || '');
  const [error, setError] = useState<string | null>(null);

  // Find & Replace / Formatter options
  const [findStr, setFindStr] = useState('faster');
  const [replaceStr, setReplaceStr] = useState('effortless');
  const [useRegex, setUseRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [ignoreCaseDedupe, setIgnoreCaseDedupe] = useState(false);
  const [prefixStr, setPrefixStr] = useState('');
  const [suffixStr, setSuffixStr] = useState('');

  // Text Cleaner options
  const [stripHtml, setStripHtml] = useState(true);
  const [normalizeQuotes, setNormalizeQuotes] = useState(true);
  const [collapseSpaces, setCollapseSpaces] = useState(true);
  const [removeZeroWidth, setRemoveZeroWidth] = useState(true);

  // Generator options
  const [loremUnit, setLoremUnit] = useState<'paragraphs' | 'sentences' | 'words'>('paragraphs');
  const [loremCount, setLoremCount] = useState(3);
  const [randomKind, setRandomKind] = useState<'password' | 'alphanumeric' | 'uuid' | 'words'>('password');
  const [randomLen, setRandomLen] = useState(16);
  const [randomCount, setRandomCount] = useState(5);

  // Translation state
  const [translateConfigured, setTranslateConfigured] = useState<boolean | null>(null);
  const [translateDir, setTranslateDir] = useState<'en-to-bn' | 'bn-to-en'>('en-to-bn');
  const [translating, setTranslating] = useState(false);

  // Bangla phonetic state
  const [phoneticInput, setPhoneticInput] = useState('ami banglay gan gai.');

  // TTS state
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState('');
  const [ttsRate, setTtsRate] = useState(1);
  const [ttsPitch, setTtsPitch] = useState(1);
  const [ttsSpeaking, setTtsSpeaking] = useState(false);

  // STT state (strictly user-initiated)
  const [sttLang, setSttLang] = useState<'en-US' | 'bn-BD' | 'bn-IN'>('en-US');
  const [sttListening, setSttListening] = useState(false);
  const [sttInterim, setSttInterim] = useState('');
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    setOutputText('');
    setError(null);
    setActiveTransform(DEFAULT_TRANSFORM_BY_SLUG[slug] || '');
    if (slug === 'text-compare') {
      setInput('Everything Converter\nAll Your Digital Tools in One Place.\nFast browser processing.');
    } else if (slug === 'html-to-text') {
      setInput('<h1>Everything Converter</h1><p>Extract <strong>clean plain text</strong> safely without running scripts.</p>');
    } else if (slug === 'english-to-bangla-translation') {
      setInput('Welcome to Everything Converter. All your digital tools in one place.');
    } else if (slug === 'text-reverser') {
      setInput('Everything Converter · বাংলা');
    } else {
      setInput('Everything Converter makes everyday digital work faster and cleaner.\nPaste or type your text here to analyze or transform it.');
    }
  }, [slug]);

  // Debounce heavy text stats calculation for large inputs
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedInput(input), input.length > 15000 ? 150 : 0);
    return () => clearTimeout(timer);
  }, [input]);

  useEffect(() => {
    if (slug !== 'english-to-bangla-translation') return;
    void apiFetch<{ translateConfigured?: boolean }>('/api/health')
      .then((res) => setTranslateConfigured(Boolean(res.translateConfigured)))
      .catch(() => setTranslateConfigured(false));
  }, [slug]);

  useEffect(() => {
    if (slug !== 'text-to-speech' || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
      if (list.length > 0 && !selectedVoiceUri) {
        const pref = list.find((v) => v.lang.startsWith('en')) || list[0];
        setSelectedVoiceUri(pref.voiceURI);
      }
    };
    syncVoices();
    window.speechSynthesis.addEventListener('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', syncVoices);
      window.speechSynthesis.cancel();
    };
  }, [slug, selectedVoiceUri]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const stats = useMemo(() => computeTextStats(debouncedInput), [debouncedInput]);

  const diffRows = useMemo(() => {
    if (slug !== 'text-compare') return [];
    const leftLines = input.split(/\r?\n/);
    const rightLines = compareRight.split(/\r?\n/);
    const maxLen = Math.max(leftLines.length, rightLines.length);
    const rows: Array<{ line: number; left: string; right: string; status: 'same' | 'changed' | 'added' | 'removed' }> = [];
    for (let i = 0; i < maxLen; i++) {
      const l = leftLines[i];
      const r = rightLines[i];
      if (l === undefined) rows.push({ line: i + 1, left: '', right: r, status: 'added' });
      else if (r === undefined) rows.push({ line: i + 1, left: l, right: '', status: 'removed' });
      else if (l === r) rows.push({ line: i + 1, left: l, right: r, status: 'same' });
      else rows.push({ line: i + 1, left: l, right: r, status: 'changed' });
    }
    return rows;
  }, [slug, input, compareRight]);

  const fancyVariants = useMemo(() => {
    if (slug !== 'fancy-text-generator') return [];
    return generateFancyStyles(input || 'Everything Converter');
  }, [slug, input]);

  const unicodeInfo = useMemo(() => {
    if (slug !== 'unicode-converter') return null;
    return convertToUnicodeFormats(input);
  }, [slug, input]);

  const copyVal = (text: string) => {
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const downloadTxt = (text: string) => {
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const applyTransform = (mode: string, runOptions?: { silent?: boolean }) => {
    setError(null);
    setActiveTransform(mode);
    let result = input;
    try {
      if (mode === 'upper') result = input.toUpperCase();
      else if (mode === 'lower') result = input.toLowerCase();
      else if (mode === 'title') result = toTitleCase(input);
      else if (mode === 'sentence') result = toSentenceCase(input);
      else if (mode === 'camel') result = toCamelCase(input);
      else if (mode === 'snake') result = toSnakeCase(input);
      else if (mode === 'rev-chars') result = reverseGraphemes(input);
      else if (mode === 'rev-words') result = input.split(/\s+/).reverse().join(' ');
      else if (mode === 'rev-lines') result = input.split(/\r?\n/).reverse().join('\n');
      else if (mode === 'spaces') {
        result = cleanTextContent(input, { stripHtml: false, normalizeQuotes: false, collapseSpaces: true, removeZeroWidth: true });
      } else if (mode === 'cleaner') {
        result = cleanTextContent(input, { stripHtml, normalizeQuotes, collapseSpaces, removeZeroWidth });
      } else if (mode === 'dedupe') {
        const seen = new Set<string>();
        const out: string[] = [];
        for (const line of input.split(/\r?\n/)) {
          const key = ignoreCaseDedupe ? line.toLowerCase() : line;
          if (!seen.has(key)) {
            seen.add(key);
            out.push(line);
          }
        }
        result = out.join('\n');
      } else if (mode === 'sort-asc') {
        result = input.split(/\r?\n/).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).join('\n');
      } else if (mode === 'sort-desc') {
        result = input.split(/\r?\n/).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).join('\n');
      } else if (mode === 'sort-length') {
        result = input.split(/\r?\n/).sort((a, b) => a.length - b.length).join('\n');
      } else if (mode === 'trim-lines') {
        result = input.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join('\n');
      } else if (mode === 'wrap-lines') {
        result = input.split(/\r?\n/).map((l) => `${prefixStr}${l}${suffixStr}`).join('\n');
      } else if (mode === 'find-replace') {
        if (!findStr) return;
        const flags = caseSensitive ? 'g' : 'gi';
        const rx = useRegex
          ? new RegExp(findStr, flags)
          : new RegExp(findStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
        result = input.replace(rx, replaceStr);
      } else if (mode === 'b64-encode') {
        result = utf8ToBase64(input);
      } else if (mode === 'b64-decode') {
        result = base64ToUtf8(input.trim());
      } else if (mode === 'bin-encode') {
        result = textToBinaryBytes(input);
      } else if (mode === 'bin-decode') {
        result = binaryBytesToText(input);
      } else if (mode === 'text-to-html') {
        result = plainTextToHtml(input);
      } else if (mode === 'html-to-text') {
        result = htmlToPlainText(input);
      } else if (mode === 'unicode-decode') {
        result = decodeUnicodeEscapes(input);
      } else if (mode === 'lorem') {
        result = generateLoremIpsum(loremUnit, loremCount);
      } else if (mode === 'random') {
        const lines: string[] = [];
        const chars =
          randomKind === 'password'
            ? 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%&*'
            : 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        const words = ['horizon', 'atlas', 'crystal', 'beacon', 'matrix', 'summit', 'timber', 'stream', 'canvas', 'cipher'];
        for (let c = 0; c < Math.max(1, Math.min(30, randomCount)); c++) {
          if (randomKind === 'uuid') {
            lines.push(crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
              const r = (Math.random() * 16) | 0;
              return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
            }));
          } else if (randomKind === 'words') {
            const rnd = new Uint32Array(Math.max(3, Math.min(20, randomLen)));
            crypto.getRandomValues(rnd);
            lines.push(Array.from(rnd, (v) => words[v % words.length]).join(' '));
          } else {
            const rnd = new Uint32Array(Math.max(6, Math.min(64, randomLen)));
            crypto.getRandomValues(rnd);
            lines.push(Array.from(rnd, (v) => chars[v % chars.length]).join(''));
          }
        }
        result = lines.join('\n');
      }
      setOutputText(result);
      if (!runOptions?.silent) {
        void recordToolUsage(slug, `Processed text (${mode})`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process input.');
    }
  };

  // Real-time debounced Live Preview transform for local deterministic text tools
  useEffect(() => {
    if (workspaceMode !== 'live') return;
    if (!activeTransform) return;
    if (
      slug === 'english-to-bangla-translation' ||
      slug === 'speech-to-text' ||
      slug === 'text-to-speech' ||
      slug === 'text-compare' ||
      slug === 'bangla-typing-assistance' ||
      slug === 'fancy-text-generator' ||
      COUNTER_SLUGS.has(slug)
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      applyTransform(activeTransform, { silent: true });
    }, 100);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    workspaceMode,
    slug,
    activeTransform,
    input,
    findStr,
    replaceStr,
    useRegex,
    caseSensitive,
    ignoreCaseDedupe,
    prefixStr,
    suffixStr,
    stripHtml,
    normalizeQuotes,
    collapseSpaces,
    removeZeroWidth,
    loremUnit,
    loremCount,
    randomKind,
    randomLen,
    randomCount,
  ]);

  const handleTranslate = async () => {
    setError(null);
    setOutputText('');
    if (!input.trim()) {
      setError('Enter text to translate.');
      return;
    }
    setTranslating(true);
    try {
      const res = await apiFetch<{ translatedText: string }>('/api/tools/translate', {
        method: 'POST',
        body: JSON.stringify({ text: input, direction: translateDir }),
      });
      setOutputText(res.translatedText);
      void recordToolUsage(slug, 'Translated text');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation request failed.');
    } finally {
      setTranslating(false);
    }
  };

  const startTts = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setError('Speech synthesis is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(input);
    const v = voices.find((item) => item.voiceURI === selectedVoiceUri);
    if (v) utter.voice = v;
    utter.rate = ttsRate;
    utter.pitch = ttsPitch;
    utter.onstart = () => setTtsSpeaking(true);
    utter.onend = () => setTtsSpeaking(false);
    utter.onerror = () => setTtsSpeaking(false);
    window.speechSynthesis.speak(utter);
    void recordToolUsage(slug, 'Played Text-to-Speech');
  };

  const startStt = () => {
    setError(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => Record<string, unknown>;
      webkitSpeechRecognition?: new () => Record<string, unknown>;
    };
    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecCtor) {
      setError('Web Speech Recognition API is not supported in this browser. Try desktop Chrome or Edge.');
      return;
    }
    try {
      const rec = new RecCtor() as {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
        onerror: (ev: { error: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      rec.lang = sttLang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (ev) => {
        let interim = '';
        let finalChunk = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const t = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) finalChunk += `${t} `;
          else interim += t;
        }
        if (finalChunk) setOutputText((prev) => `${prev}${finalChunk}`);
        setSttInterim(interim);
      };
      rec.onerror = (ev) => {
        setError(`Speech recognition error: ${ev.error}`);
        setSttListening(false);
      };
      rec.onend = () => {
        setSttListening(false);
        setSttInterim('');
      };
      recognitionRef.current = rec;
      rec.start();
      setSttListening(true);
      void recordToolUsage(slug, `Started voice dictation (${sttLang})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start speech recognition.');
    }
  };

  // Dedicated Text Compare view
  if (slug === 'text-compare') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Original Text</label>
            <textarea
              rows={7}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Modified Text</label>
            <textarea
              rows={7}
              value={compareRight}
              onChange={(e) => setCompareRight(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm font-mono"
            />
          </div>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500">
              <tr>
                <th className="px-3 py-2 w-12">#</th>
                <th className="px-3 py-2">Original</th>
                <th className="px-3 py-2">Modified</th>
                <th className="px-3 py-2 w-24">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {diffRows.map((row) => (
                <tr
                  key={row.line}
                  className={
                    row.status === 'changed'
                      ? 'bg-amber-50/70 dark:bg-amber-950/30'
                      : row.status === 'added'
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                      : row.status === 'removed'
                      ? 'bg-red-50/70 dark:bg-red-950/30'
                      : ''
                  }
                >
                  <td className="px-3 py-2 tabular-nums text-slate-400">{row.line}</td>
                  <td className="px-3 py-2 whitespace-pre-wrap break-all">{row.left || '—'}</td>
                  <td className="px-3 py-2 whitespace-pre-wrap break-all">{row.right || '—'}</td>
                  <td className="px-3 py-2 capitalize">{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Dedicated Bangla Typing Assistance view
  if (slug === 'bangla-typing-assistance') {
    const banglaFromPhonetic = romanToBanglaPhonetic(phoneticInput);
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Phonetic Roman Input (e.g. ami bangla likhi.)</label>
            <textarea
              rows={5}
              value={phoneticInput}
              onChange={(e) => {
                setPhoneticInput(e.target.value);
                setOutputText(romanToBanglaPhonetic(e.target.value));
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm font-mono"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium">বাংলা Unicode Output</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => copyVal(outputText || banglaFromPhonetic)}
                  className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-xs"
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={() => downloadTxt(outputText || banglaFromPhonetic)}
                  className="inline-flex items-center gap-1 rounded bg-emerald-600 text-white px-2 py-0.5 text-xs"
                >
                  <Download className="w-3 h-3" /> TXT
                </button>
              </div>
            </div>
            <textarea
              rows={5}
              value={outputText || banglaFromPhonetic}
              onChange={(e) => setOutputText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-base leading-relaxed"
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="text-xs font-semibold">Interactive Bangla Unicode Keypad (Click to Insert)</div>
          {BANGLA_KEY_GROUPS.map((grp) => (
            <div key={grp.label} className="space-y-1.5">
              <div className="text-[11px] text-slate-500">{grp.label}</div>
              <div className="flex flex-wrap gap-1.5">
                {grp.keys.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      const base = outputText || banglaFromPhonetic;
                      setOutputText(base + k);
                    }}
                    className="min-w-[34px] h-9 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-sm font-medium"
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Dedicated Speech-to-Text view (strictly user-initiated)
  if (slug === 'speech-to-text') {
    return (
      <div className="space-y-5">
        <div className="flex items-start gap-2 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 px-4 py-3 text-xs text-blue-900 dark:text-blue-200">
          <Info className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            Microphone access is never activated automatically. Choose your language and click Start Dictation when ready. Browser support depends on Chrome/Edge SpeechRecognition availability.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={sttLang}
            onChange={(e) => setSttLang(e.target.value as 'en-US' | 'bn-BD' | 'bn-IN')}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="en-US">English (US)</option>
            <option value="bn-BD">বাংলা (Bangladesh)</option>
            <option value="bn-IN">বাংলা (India)</option>
          </select>

          {!sttListening ? (
            <button
              type="button"
              onClick={startStt}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Mic className="w-4 h-4" />
              Start Dictation
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                recognitionRef.current?.stop();
                setSttListening(false);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
            >
              <MicOff className="w-4 h-4" />
              Stop Listening
            </button>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-200">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-medium">Dictated Transcript {sttInterim && `(hearing: ${sttInterim})`}</label>
            <div className="flex gap-2">
              <button type="button" onClick={() => copyVal(outputText)} className="rounded border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs">
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button type="button" onClick={() => downloadTxt(outputText)} className="rounded bg-emerald-600 text-white px-2.5 py-1 text-xs">
                Save TXT
              </button>
            </div>
          </div>
          <textarea
            rows={8}
            value={outputText}
            onChange={(e) => setOutputText(e.target.value)}
            placeholder="Your dictated words will appear here..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
          />
        </div>
      </div>
    );
  }

  const isLiveSplit =
    workspaceMode === 'live' &&
    !COUNTER_SLUGS.has(slug) &&
    slug !== 'fancy-text-generator' &&
    slug !== 'text-to-speech';

  const leftInputAndControls = (
    <div className="space-y-5">
      {COUNTER_SLUGS.has(slug) && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {[
            ['Words', stats.words],
            ['Characters', stats.chars],
            ['No Spaces', stats.charsNoSpaces],
            ['Lines', stats.lines],
            ['Non-Empty', stats.nonEmptyLines],
            ['Sentences', stats.sentences],
            ['Paragraphs', stats.paragraphs],
            ['Bytes / Min', `${stats.bytes}B · ${stats.readMin}m`],
          ].map(([label, val]) => (
            <div
              key={String(label)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
              <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {val}
              </div>
            </div>
          ))}
        </div>
      )}

      {slug !== 'lorem-ipsum-generator' && slug !== 'random-text-generator' && (
        <div>
          <label className="block text-xs font-medium mb-1">Input Text</label>
          <textarea
            rows={isLiveSplit ? 9 : 6}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
          />
        </div>
      )}

      {/* Specialized Tool Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        {slug === 'case-converter' && (
          <>
            <button type="button" onClick={() => applyTransform('upper')} className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white">UPPERCASE</button>
            <button type="button" onClick={() => applyTransform('lower')} className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white">lowercase</button>
            <button type="button" onClick={() => applyTransform('title')} className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white">Title Case</button>
            <button type="button" onClick={() => applyTransform('sentence')} className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white">Sentence case</button>
            <button type="button" onClick={() => applyTransform('camel')} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium">camelCase</button>
            <button type="button" onClick={() => applyTransform('snake')} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium">snake_case</button>
          </>
        )}

        {slug === 'uppercase-converter' && (
          <button type="button" onClick={() => applyTransform('upper')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Convert to UPPERCASE</button>
        )}
        {slug === 'lowercase-converter' && (
          <button type="button" onClick={() => applyTransform('lower')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Convert to lowercase</button>
        )}
        {slug === 'title-case-converter' && (
          <button type="button" onClick={() => applyTransform('title')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Convert to Title Case</button>
        )}
        {slug === 'sentence-case-converter' && (
          <button type="button" onClick={() => applyTransform('sentence')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Convert to Sentence Case</button>
        )}

        {slug === 'text-reverser' && (
          <>
            <button type="button" onClick={() => applyTransform('rev-chars')} className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white">Reverse Characters (Grapheme-Safe)</button>
            <button type="button" onClick={() => applyTransform('rev-words')} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium">Reverse Word Order</button>
            <button type="button" onClick={() => applyTransform('rev-lines')} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium">Reverse Line Order</button>
          </>
        )}

        {slug === 'remove-extra-spaces' && (
          <button type="button" onClick={() => applyTransform('spaces')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Remove Extra Spaces</button>
        )}

        {slug === 'text-cleaner' && (
          <div className="w-full space-y-3">
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={stripHtml} onChange={(e) => setStripHtml(e.target.checked)} /> Strip HTML tags</label>
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={removeZeroWidth} onChange={(e) => setRemoveZeroWidth(e.target.checked)} /> Strip zero-width chars</label>
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={normalizeQuotes} onChange={(e) => setNormalizeQuotes(e.target.checked)} /> Straighten smart quotes</label>
              <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={collapseSpaces} onChange={(e) => setCollapseSpaces(e.target.checked)} /> Collapse extra spaces & blanks</label>
            </div>
            <button type="button" onClick={() => applyTransform('cleaner')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Clean Text</button>
          </div>
        )}

        {slug === 'remove-duplicate-lines' && (
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => applyTransform('dedupe')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Remove Duplicate Lines</button>
            <label className="inline-flex items-center gap-2 text-xs">
              <input type="checkbox" checked={ignoreCaseDedupe} onChange={(e) => setIgnoreCaseDedupe(e.target.checked)} /> Ignore letter case
            </label>
          </div>
        )}

        {slug === 'sort-text-alphabetically' && (
          <>
            <button type="button" onClick={() => applyTransform('sort-asc')} className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white">Sort A → Z</button>
            <button type="button" onClick={() => applyTransform('sort-desc')} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium">Sort Z → A</button>
            <button type="button" onClick={() => applyTransform('sort-length')} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium">Sort by Length</button>
          </>
        )}

        {slug === 'text-formatter' && (
          <div className="w-full space-y-3">
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => applyTransform('trim-lines')} className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white">Trim & Clean Blank Lines</button>
              <button type="button" onClick={() => applyTransform('sort-asc')} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium">Sort Lines A → Z</button>
              <button type="button" onClick={() => applyTransform('sort-desc')} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium">Sort Lines Z → A</button>
              <button type="button" onClick={() => applyTransform('wrap-lines')} className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium">Add Prefix / Suffix</button>
            </div>
            <div className="grid grid-cols-2 gap-3 max-w-md">
              <input type="text" placeholder="Line prefix" value={prefixStr} onChange={(e) => setPrefixStr(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs" />
              <input type="text" placeholder="Line suffix" value={suffixStr} onChange={(e) => setSuffixStr(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs" />
            </div>
          </div>
        )}

        {slug === 'find-and-replace' && (
          <div className="w-full space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Find</label>
                <input type="text" value={findStr} onChange={(e) => setFindStr(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Replace With</label>
                <input type="text" value={replaceStr} onChange={(e) => setReplaceStr(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => applyTransform('find-replace')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Replace All</button>
              <label className="inline-flex items-center gap-1.5 text-xs"><input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} /> Match case</label>
              <label className="inline-flex items-center gap-1.5 text-xs"><input type="checkbox" checked={useRegex} onChange={(e) => setUseRegex(e.target.checked)} /> Use RegExp</label>
            </div>
          </div>
        )}

        {slug === 'lorem-ipsum-generator' && (
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs mb-1">Unit</label>
              <select value={loremUnit} onChange={(e) => setLoremUnit(e.target.value as 'paragraphs' | 'sentences' | 'words')} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                <option value="paragraphs">Paragraphs</option>
                <option value="sentences">Sentences</option>
                <option value="words">Words</option>
              </select>
            </div>
            <div>
              <label className="block text-xs mb-1">Count</label>
              <input type="number" min={1} max={50} value={loremCount} onChange={(e) => setLoremCount(Number(e.target.value) || 1)} className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
            </div>
            <button type="button" onClick={() => applyTransform('lorem')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Generate Lorem Ipsum</button>
          </div>
        )}

        {slug === 'random-text-generator' && (
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs mb-1">Type</label>
              <select value={randomKind} onChange={(e) => setRandomKind(e.target.value as 'password' | 'alphanumeric' | 'uuid' | 'words')} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                <option value="password">Random Strong Strings</option>
                <option value="alphanumeric">Alphanumeric Tokens</option>
                <option value="uuid">UUID v4</option>
                <option value="words">Random Sample Words</option>
              </select>
            </div>
            {randomKind !== 'uuid' && (
              <div>
                <label className="block text-xs mb-1">Length</label>
                <input type="number" min={4} max={64} value={randomLen} onChange={(e) => setRandomLen(Number(e.target.value) || 12)} className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
              </div>
            )}
            <div>
              <label className="block text-xs mb-1">Lines</label>
              <input type="number" min={1} max={30} value={randomCount} onChange={(e) => setRandomCount(Number(e.target.value) || 1)} className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
            </div>
            <button type="button" onClick={() => applyTransform('random')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Generate</button>
          </div>
        )}

        {slug === 'base64-text-converter' && (
          <>
            <button type="button" onClick={() => applyTransform('b64-encode')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Encode UTF-8 to Base64</button>
            <button type="button" onClick={() => applyTransform('b64-decode')} className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium">Decode Base64 to Text</button>
          </>
        )}

        {slug === 'binary-text-converter' && (
          <>
            <button type="button" onClick={() => applyTransform('bin-encode')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Text → Binary (UTF-8)</button>
            <button type="button" onClick={() => applyTransform('bin-decode')} className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium">Binary → Text</button>
          </>
        )}

        {slug === 'text-to-html' && (
          <button type="button" onClick={() => applyTransform('text-to-html')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Convert to Escaped HTML</button>
        )}

        {slug === 'html-to-text' && (
          <button type="button" onClick={() => applyTransform('html-to-text')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Extract Plain Text</button>
        )}

        {slug === 'unicode-converter' && (
          <button type="button" onClick={() => applyTransform('unicode-decode')} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white">Decode \uXXXX / HTML Entities → Text</button>
        )}

        {slug === 'english-to-bangla-translation' && (
          <div className="w-full space-y-3">
            {translateConfigured === false && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
                <Info className="w-4 h-4 mt-0.5 shrink-0" />
                <span>
                  Server translation requires a configured <code>GEMINI_API_KEY</code> in the environment. Offline pseudo-translation is intentionally disabled so you never receive inaccurate word-for-word guesses.
                </span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <select value={translateDir} onChange={(e) => setTranslateDir(e.target.value as 'en-to-bn' | 'bn-to-en')} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
                <option value="en-to-bn">English → বাংলা (Bengali)</option>
                <option value="bn-to-en">বাংলা (Bengali) → English</option>
              </select>
              <button
                type="button"
                disabled={translating}
                onClick={() => void handleTranslate()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {translating && <Loader2 className="w-4 h-4 animate-spin" />}
                Translate via API
              </button>
            </div>
          </div>
        )}

        {slug === 'text-to-speech' && (
          <div className="w-full space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs mb-1">System Voice ({voices.length} available)</label>
                <select value={selectedVoiceUri} onChange={(e) => setSelectedVoiceUri(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs">
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs mb-1">Speed ({ttsRate.toFixed(1)}x)</label>
                <input type="range" min={0.5} max={2} step={0.1} value={ttsRate} onChange={(e) => setTtsRate(Number(e.target.value))} className="w-full mt-2" />
              </div>
              <div>
                <label className="block text-xs mb-1">Pitch ({ttsPitch.toFixed(1)})</label>
                <input type="range" min={0.5} max={2} step={0.1} value={ttsPitch} onChange={(e) => setTtsPitch(Number(e.target.value))} className="w-full mt-2" />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={startTts} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white">
                <Play className="w-3.5 h-3.5" /> Speak
              </button>
              <button type="button" disabled={!ttsSpeaking} onClick={() => window.speechSynthesis.pause()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs disabled:opacity-40">
                <Pause className="w-3.5 h-3.5" /> Pause
              </button>
              <button type="button" onClick={() => { window.speechSynthesis.cancel(); setTtsSpeaking(false); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs">
                <Square className="w-3.5 h-3.5" /> Stop
              </button>
            </div>
            <p className="text-[11px] text-slate-500">Uses your browser and OS speech voices. Bengali voice playback requires a Bengali (bn-BD / bn-IN) voice installed in your OS/browser.</p>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            setInput('');
            setOutputText('');
            setError(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Clear
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm text-red-800 dark:text-red-200">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );

  const outputSection = (
    <div className="space-y-4">
      {/* Live Unicode Breakdown */}
      {unicodeInfo && (
        <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs">
          <div>
            <div className="font-semibold mb-1">JavaScript / JSON Unicode Escapes</div>
            <div className="font-mono break-all bg-slate-50 dark:bg-slate-950 p-2.5 rounded border border-slate-200 dark:border-slate-800">{unicodeInfo.jsEscapes || '—'}</div>
          </div>
          <div>
            <div className="font-semibold mb-1">Unicode Code Points (U+XXXX)</div>
            <div className="font-mono break-all bg-slate-50 dark:bg-slate-950 p-2.5 rounded border border-slate-200 dark:border-slate-800">{unicodeInfo.codePoints || '—'}</div>
          </div>
          <div>
            <div className="font-semibold mb-1">HTML Numeric Entities</div>
            <div className="font-mono break-all bg-slate-50 dark:bg-slate-950 p-2.5 rounded border border-slate-200 dark:border-slate-800">{unicodeInfo.htmlEntities || '—'}</div>
          </div>
        </div>
      )}

      {/* Fancy Unicode Styles List */}
      {fancyVariants.length > 0 && (
        <div className="space-y-2.5">
          {fancyVariants.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">{item.label}</div>
                <div className="text-base truncate mt-0.5">{item.value}</div>
              </div>
              <button
                type="button"
                onClick={() => copyVal(item.value)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium shrink-0"
              >
                <Copy className="w-3.5 h-3.5" /> Copy
              </button>
            </div>
          ))}
        </div>
      )}

      {outputText !== '' ? (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {isLiveSplit ? 'Live Transformed Output' : 'Output Result'}
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => copyVal(outputText)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => downloadTxt(outputText)}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
              >
                <Download className="w-3.5 h-3.5" />
                Save TXT
              </button>
            </div>
          </div>
          <textarea
            rows={isLiveSplit ? 10 : 7}
            readOnly
            value={outputText}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-sm"
          />
        </div>
      ) : (
        isLiveSplit && !unicodeInfo && (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40 p-8 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Live Text Preview
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {slug === 'english-to-bangla-translation'
                ? 'Click Translate via API to view your translated result here.'
                : 'Type or adjust options on the left to preview the converted result immediately.'}
            </p>
          </div>
        )
      )}
    </div>
  );

  if (isLiveSplit) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6">{leftInputAndControls}</div>
        <div className="lg:col-span-6 lg:sticky lg:top-20 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${translating ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} />
              <span>{translating ? 'Translating...' : 'Live Output Preview'}</span>
            </span>
            {activeTransform && (
              <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                Mode: {activeTransform}
              </span>
            )}
          </div>
          {outputSection}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {leftInputAndControls}
      {outputSection}
    </div>
  );
};
