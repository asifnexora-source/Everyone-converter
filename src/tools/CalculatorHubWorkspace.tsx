import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useWorkspaceMode } from '../context/WorkspaceModeContext';

interface CalculatorHubWorkspaceProps {
  slug: string;
}

// Safe recursive-descent math expression evaluator (no eval / new Function)
function evaluateMathExpression(expr: string, angleUnit: 'DEG' | 'RAD'): number {
  const clean = expr.replace(/\s+/g, '');
  let pos = 0;

  const peek = () => clean[pos];
  const consume = () => clean[pos++];

  function parseExpression(): number {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') val *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero');
        val /= right;
      } else val %= right;
    }
    return val;
  }

  function parsePower(): number {
    let val = parseUnary();
    if (peek() === '^') {
      consume();
      val = Math.pow(val, parsePower());
    }
    return val;
  }

  function parseUnary(): number {
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek() === '!') {
      consume();
      if (val < 0 || !Number.isInteger(val) || val > 170) throw new Error('Invalid factorial');
      let f = 1;
      for (let i = 2; i <= val; i++) f *= i;
      val = f;
    }
    return val;
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (consume() !== ')') throw new Error('Mismatched parenthesis');
      return val;
    }

    // Identifier (function or constant)
    if (/[a-zA-Z]/.test(peek() || '')) {
      let name = '';
      while (/[a-zA-Z0-9]/.test(peek() || '')) name += consume();
      const lower = name.toLowerCase();
      if (lower === 'pi') return Math.PI;
      if (lower === 'e') return Math.E;

      if (consume() !== '(') throw new Error(`Expected '(' after ${name}`);
      const arg = parseExpression();
      if (consume() !== ')') throw new Error('Missing closing parenthesis');
      const toRad = (v: number) => (angleUnit === 'DEG' ? (v * Math.PI) / 180 : v);
      const fromRad = (v: number) => (angleUnit === 'DEG' ? (v * 180) / Math.PI : v);

      switch (lower) {
        case 'sin':
          return Math.sin(toRad(arg));
        case 'cos':
          return Math.cos(toRad(arg));
        case 'tan':
          return Math.tan(toRad(arg));
        case 'asin':
          return fromRad(Math.asin(arg));
        case 'acos':
          return fromRad(Math.acos(arg));
        case 'atan':
          return fromRad(Math.atan(arg));
        case 'sqrt':
          if (arg < 0) throw new Error('Negative square root');
          return Math.sqrt(arg);
        case 'abs':
          return Math.abs(arg);
        case 'ln':
          return Math.log(arg);
        case 'log':
          return Math.log10(arg);
        default:
          throw new Error(`Unknown function: ${name}`);
      }
    }

    let numStr = '';
    while (/[0-9.]/.test(peek() || '')) numStr += consume();
    if (!numStr) throw new Error('Invalid syntax');
    const parsed = Number(numStr);
    if (Number.isNaN(parsed)) throw new Error('Invalid number');
    return parsed;
  }

  const out = parseExpression();
  if (pos < clean.length) throw new Error('Unexpected character');
  return out;
}

const UNIT_GROUPS: Record<string, { label: string; units: Record<string, { name: string; toBase: number }> }> = {
  length: {
    label: 'Length',
    units: {
      mm: { name: 'Millimeter (mm)', toBase: 0.001 },
      cm: { name: 'Centimeter (cm)', toBase: 0.01 },
      m: { name: 'Meter (m)', toBase: 1 },
      km: { name: 'Kilometer (km)', toBase: 1000 },
      in: { name: 'Inch (in)', toBase: 0.0254 },
      ft: { name: 'Foot (ft)', toBase: 0.3048 },
      yd: { name: 'Yard (yd)', toBase: 0.9144 },
      mi: { name: 'Mile (mi)', toBase: 1609.344 },
    },
  },
  weight: {
    label: 'Weight / Mass',
    units: {
      mg: { name: 'Milligram (mg)', toBase: 0.000001 },
      g: { name: 'Gram (g)', toBase: 0.001 },
      kg: { name: 'Kilogram (kg)', toBase: 1 },
      t: { name: 'Metric Ton (t)', toBase: 1000 },
      oz: { name: 'Ounce (oz)', toBase: 0.028349523125 },
      lb: { name: 'Pound (lb)', toBase: 0.45359237 },
    },
  },
  area: {
    label: 'Area',
    units: {
      sqm: { name: 'Square Meter (m²)', toBase: 1 },
      sqkm: { name: 'Square Kilometer (km²)', toBase: 1_000_000 },
      sqft: { name: 'Square Foot (ft²)', toBase: 0.09290304 },
      acre: { name: 'Acre', toBase: 4046.8564224 },
      ha: { name: 'Hectare', toBase: 10_000 },
    },
  },
  volume: {
    label: 'Volume',
    units: {
      ml: { name: 'Milliliter (mL)', toBase: 0.001 },
      l: { name: 'Liter (L)', toBase: 1 },
      gal: { name: 'US Gallon', toBase: 3.785411784 },
      cup: { name: 'US Cup', toBase: 0.2365882365 },
    },
  },
  data: {
    label: 'Digital Storage',
    units: {
      B: { name: 'Byte (B)', toBase: 1 },
      KB: { name: 'Kilobyte (KB)', toBase: 1024 },
      MB: { name: 'Megabyte (MB)', toBase: 1024 ** 2 },
      GB: { name: 'Gigabyte (GB)', toBase: 1024 ** 3 },
      TB: { name: 'Terabyte (TB)', toBase: 1024 ** 4 },
    },
  },
};

export const CalculatorHubWorkspace: React.FC<CalculatorHubWorkspaceProps> = ({ slug }) => {
  const { recordToolUsage } = useApp();
  const { mode: workspaceMode } = useWorkspaceMode();
  const isLive = workspaceMode === 'live';

  // Basic & Scientific Calculator
  const [expr, setExpr] = useState('');
  const [calcResult, setCalcResult] = useState('0');
  const [calcError, setCalcError] = useState('');
  const [angleUnit, setAngleUnit] = useState<'DEG' | 'RAD'>('DEG');
  const [tape, setTape] = useState<string[]>([]);

  // Percentage
  const [pctA, setPctA] = useState(15);
  const [pctB, setPctB] = useState(250);

  // Age & Date diff
  const [birthDate, setBirthDate] = useState('1998-05-15');
  const [startDate, setStartDate] = useState('2026-01-01');
  const [endDate, setEndDate] = useState('2026-12-31');

  // Discount & GST
  const [origPrice, setOrigPrice] = useState(1200);
  const [discountPct, setDiscountPct] = useState(20);
  const [extraTaxPct, setExtraTaxPct] = useState(0);
  const [gstAmount, setGstAmount] = useState(1000);
  const [gstRate, setGstRate] = useState(18);
  const [gstMode, setGstMode] = useState<'exclusive' | 'inclusive'>('exclusive');

  // Unit converters
  const defaultGroup =
    slug === 'weight-converter' ? 'weight' : slug === 'length-converter' ? 'length' : 'length';
  const [unitGroup, setUnitGroup] = useState<string>(defaultGroup);
  const [unitVal, setUnitVal] = useState<number>(1);
  const [fromUnit, setFromUnit] = useState<string>(slug === 'weight-converter' ? 'kg' : 'm');
  const [toUnit, setToUnit] = useState<string>(slug === 'weight-converter' ? 'lb' : 'ft');

  // Temperature
  const [tempVal, setTempVal] = useState<number>(25);
  const [tempFrom, setTempFrom] = useState<'C' | 'F' | 'K'>('C');

  const runCalc = () => {
    setCalcError('');
    if (!expr.trim()) return;
    try {
      const val = evaluateMathExpression(expr, angleUnit);
      const formatted = Number.isInteger(val) ? String(val) : Number(val.toPrecision(10)).toString();
      setCalcResult(formatted);
      setTape((prev) => [`${expr} = ${formatted}`, ...prev].slice(0, 12));
      void recordToolUsage(slug, `${expr} = ${formatted}`);
    } catch (err) {
      setCalcError(err instanceof Error ? err.message : 'Invalid expression');
    }
  };

  if (slug === 'basic-calculator' || slug === 'scientific-calculator') {
    const isSci = slug === 'scientific-calculator';
    const buttons = isSci
      ? ['sin(', 'cos(', 'tan(', 'sqrt(', 'ln(', 'log(', 'pi', 'e', '(', ')', '^', '!', '7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', '.', '%', '+']
      : ['(', ')', '%', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', '0', '.', 'C', '='];

    return (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {isSci && (
            <div className="flex items-center gap-2">
              {(['DEG', 'RAD'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAngleUnit(mode)}
                  className={`rounded-md px-3 py-1 text-xs font-medium ${
                    angleUnit === mode
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
            <input
              type="text"
              value={expr}
              onChange={(e) => {
                const nextExpr = e.target.value;
                setExpr(nextExpr);
                if (isLive && nextExpr.trim()) {
                  try {
                    const liveVal = evaluateMathExpression(nextExpr, angleUnit);
                    setCalcResult(Number.isInteger(liveVal) ? String(liveVal) : Number(liveVal.toPrecision(10)).toString());
                    setCalcError('');
                  } catch {
                    // Wait until expression is complete
                  }
                } else if (!nextExpr.trim()) {
                  setCalcResult('0');
                  setCalcError('');
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') runCalc();
              }}
              placeholder="Type expression e.g. (120 * 1.15) + 45"
              className="w-full bg-transparent text-right font-mono text-base text-slate-600 dark:text-slate-300 focus:outline-none"
            />
            <div className="text-right font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {calcResult}
            </div>
            {calcError && <div className="text-right text-xs text-red-600">{calcError}</div>}
          </div>

          <div className="grid grid-cols-4 gap-2">
            {buttons.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => {
                  if (b === 'C') {
                    setExpr('');
                    setCalcResult('0');
                    setCalcError('');
                  } else if (b === '=') {
                    runCalc();
                  } else {
                    setExpr((prev) => prev + b);
                  }
                }}
                className={`rounded-lg py-3 text-sm font-mono font-medium transition-colors ${
                  b === '='
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : b === 'C'
                    ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900'
                    : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {b}
              </button>
            ))}
            {isSci && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setExpr('');
                    setCalcResult('0');
                  }}
                  className="col-span-2 rounded-lg bg-red-50 dark:bg-red-950/50 py-3 text-sm font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={runCalc}
                  className="col-span-2 rounded-lg bg-blue-600 py-3 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Evaluate (=)
                </button>
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Calculation Tape</h3>
            {tape.length > 0 && (
              <button type="button" onClick={() => setTape([])} className="text-xs text-slate-500 hover:underline">
                Clear
              </button>
            )}
          </div>
          {tape.length === 0 ? (
            <p className="text-xs text-slate-500">Evaluated expressions appear here.</p>
          ) : (
            <ul className="space-y-1.5 text-xs font-mono tabular-nums">
              {tape.map((item, i) => (
                <li key={i} className="rounded bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5">
                  {item}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  if (slug === 'percentage-calculator') {
    const xPctOfY = (pctA / 100) * pctB;
    const xIsWhatPct = pctB !== 0 ? (pctA / pctB) * 100 : 0;
    const pctChange = pctA !== 0 ? ((pctB - pctA) / pctA) * 100 : 0;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-xl">
          <div>
            <label className="block text-xs font-medium mb-1">Value A (X)</label>
            <input type="number" value={pctA} onChange={(e) => setPctA(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Value B (Y)</label>
            <input type="number" value={pctB} onChange={(e) => setPctB(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">What is {pctA}% of {pctB}?</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{xPctOfY.toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">{pctA} is what % of {pctB}?</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{xIsWhatPct.toFixed(2)}%</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">% Change ({pctA} → {pctB})</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">
              {pctChange >= 0 ? '+' : ''}
              {pctChange.toFixed(2)}%
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (slug === 'age-calculator') {
    const age = useMemo(() => {
      const dob = new Date(birthDate);
      const now = new Date();
      if (Number.isNaN(dob.getTime()) || dob > now) return null;
      let years = now.getFullYear() - dob.getFullYear();
      let months = now.getMonth() - dob.getMonth();
      let days = now.getDate() - dob.getDate();
      if (days < 0) {
        months -= 1;
        const prevMonthDays = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
        days += prevMonthDays;
      }
      if (months < 0) {
        years -= 1;
        months += 12;
      }
      const totalDays = Math.floor((now.getTime() - dob.getTime()) / (1000 * 60 * 60 * 24));
      const nextBday = new Date(now.getFullYear(), dob.getMonth(), dob.getDate());
      if (nextBday < now) nextBday.setFullYear(now.getFullYear() + 1);
      const daysUntilBday = Math.ceil((nextBday.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      return { years, months, days, totalDays, daysUntilBday };
    }, [birthDate]);

    return (
      <div className="space-y-6">
        <div className="max-w-xs">
          <label className="block text-xs font-medium mb-1">Date of Birth</label>
          <input type="date" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
        </div>
        {age ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500">Exact Age</div>
              <div className="mt-1 text-xl font-bold tabular-nums">{age.years}y {age.months}m {age.days}d</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500">Total Days Lived</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums">{age.totalDays.toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500">Total Weeks</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums">{Math.floor(age.totalDays / 7).toLocaleString()}</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500">Next Birthday</div>
              <div className="mt-1 text-xl font-bold font-mono tabular-nums">{age.daysUntilBday} days</div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-red-600">Select a valid birth date in the past.</p>
        )}
      </div>
    );
  }

  if (slug === 'date-diff-calculator') {
    const d1 = new Date(startDate);
    const d2 = new Date(endDate);
    const diffMs = Math.abs(d2.getTime() - d1.getTime());
    const days = Number.isNaN(diffMs) ? 0 : Math.round(diffMs / (1000 * 60 * 60 * 24));
    let weekdays = 0;
    if (!Number.isNaN(diffMs) && days <= 10000) {
      const minD = d1 < d2 ? new Date(d1) : new Date(d2);
      const maxD = d1 < d2 ? d2 : d1;
      for (const cur = new Date(minD); cur <= maxD; cur.setDate(cur.getDate() + 1)) {
        const day = cur.getDay();
        if (day !== 0 && day !== 6) weekdays++;
      }
    }
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg">
          <div>
            <label className="block text-xs font-medium mb-1">Start Date</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">End Date</label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm" />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Calendar Days</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{days}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Weeks</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{(days / 7).toFixed(1)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Weekdays (Mon–Fri)</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{weekdays}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Approx. Months</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{(days / 30.4375).toFixed(1)}</div>
          </div>
        </div>
      </div>
    );
  }

  if (slug === 'discount-calculator') {
    const saved = (origPrice * discountPct) / 100;
    const afterDisc = origPrice - saved;
    const tax = (afterDisc * extraTaxPct) / 100;
    const finalTotal = afterDisc + tax;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl">
          <div>
            <label className="block text-xs font-medium mb-1">Original Price</label>
            <input type="number" min={0} value={origPrice} onChange={(e) => setOrigPrice(Math.max(0, Number(e.target.value)))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Discount (%)</label>
            <input type="number" min={0} max={100} value={discountPct} onChange={(e) => setDiscountPct(Math.max(0, Math.min(100, Number(e.target.value))))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Additional Tax (%)</label>
            <input type="number" min={0} max={100} value={extraTaxPct} onChange={(e) => setExtraTaxPct(Math.max(0, Number(e.target.value)))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">You Save</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">{saved.toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Tax Amount</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{tax.toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Final Payable Price</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{finalTotal.toFixed(2)}</div>
          </div>
        </div>
      </div>
    );
  }

  if (slug === 'gst-calculator') {
    const net = gstMode === 'exclusive' ? gstAmount : gstAmount / (1 + gstRate / 100);
    const gstVal = gstMode === 'exclusive' ? (gstAmount * gstRate) / 100 : gstAmount - net;
    const total = net + gstVal;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl">
          <div>
            <label className="block text-xs font-medium mb-1">Amount</label>
            <input type="number" min={0} value={gstAmount} onChange={(e) => setGstAmount(Math.max(0, Number(e.target.value)))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">GST / VAT Rate (%)</label>
            <input type="number" min={0} max={100} step={0.5} value={gstRate} onChange={(e) => setGstRate(Math.max(0, Number(e.target.value)))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Calculation Mode</label>
            <select value={gstMode} onChange={(e) => setGstMode(e.target.value as 'exclusive' | 'inclusive')} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
              <option value="exclusive">GST Exclusive (Add GST)</option>
              <option value="inclusive">GST Inclusive (Extract GST)</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {[5, 12, 15, 18, 28].map((r) => (
            <button key={r} type="button" onClick={() => setGstRate(r)} className={`rounded-md px-3 py-1 text-xs font-mono ${gstRate === r ? 'bg-blue-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}>
              {r}%
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Net Amount</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums">{net.toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Total GST ({gstRate}%)</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums">{gstVal.toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">CGST / SGST (Each)</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums">{(gstVal / 2).toFixed(2)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Gross Total</div>
            <div className="mt-1 text-xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">{total.toFixed(2)}</div>
          </div>
        </div>
      </div>
    );
  }

  if (slug === 'temperature-converter') {
    const celsius =
      tempFrom === 'C' ? tempVal : tempFrom === 'F' ? ((tempVal - 32) * 5) / 9 : tempVal - 273.15;
    const fahrenheit = (celsius * 9) / 5 + 32;
    const kelvin = celsius + 273.15;
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-md">
          <div>
            <label className="block text-xs font-medium mb-1">Value</label>
            <input type="number" value={tempVal} onChange={(e) => setTempVal(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">From Scale</label>
            <select value={tempFrom} onChange={(e) => setTempFrom(e.target.value as 'C' | 'F' | 'K')} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
              <option value="C">Celsius (°C)</option>
              <option value="F">Fahrenheit (°F)</option>
              <option value="K">Kelvin (K)</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Celsius</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{celsius.toFixed(2)} °C</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Fahrenheit</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{fahrenheit.toFixed(2)} °F</div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="text-xs text-slate-500">Kelvin</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums">{kelvin.toFixed(2)} K</div>
          </div>
        </div>
      </div>
    );
  }

  // Unit, Weight, Length Converters
  const activeGroupKey =
    slug === 'weight-converter' ? 'weight' : slug === 'length-converter' ? 'length' : unitGroup;
  const group = UNIT_GROUPS[activeGroupKey] || UNIT_GROUPS.length;
  const keys = Object.keys(group.units);
  const safeFrom = group.units[fromUnit] ? fromUnit : keys[0];
  const safeTo = group.units[toUnit] ? toUnit : keys[Math.min(1, keys.length - 1)];
  const converted = (unitVal * group.units[safeFrom].toBase) / group.units[safeTo].toBase;

  return (
    <div className={isLive ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : 'space-y-6'}>
      <div className={isLive ? 'lg:col-span-7 space-y-5' : 'space-y-6'}>
        {slug === 'unit-converter' && (
          <div className="flex flex-wrap gap-2">
            {Object.entries(UNIT_GROUPS).map(([key, g]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setUnitGroup(key);
                  const k = Object.keys(g.units);
                  setFromUnit(k[0]);
                  setToUnit(k[Math.min(1, k.length - 1)]);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  activeGroupKey === key
                    ? 'bg-blue-600 text-white'
                    : 'border border-slate-300 dark:border-slate-700'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium mb-1">Value</label>
            <input type="number" value={unitVal} onChange={(e) => setUnitVal(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">From</label>
            <select value={safeFrom} onChange={(e) => setFromUnit(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
              {keys.map((k) => (
                <option key={k} value={k}>
                  {group.units[k].name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">To</label>
            <select value={safeTo} onChange={(e) => setToUnit(e.target.value)} className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
              {keys.map((k) => (
                <option key={k} value={k}>
                  {group.units[k].name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className={isLive ? 'lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5 space-y-2' : 'rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5'}>
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{isLive ? 'Live Converted Value' : 'Converted Value'}</span>
          {isLive && <span className="font-mono">{unitVal} {safeFrom}</span>}
        </div>
        <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
          {Number.isInteger(converted) ? converted : Number(converted.toPrecision(8))} {safeTo}
        </div>
      </div>
    </div>
  );
};
