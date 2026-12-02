import React, { useRef } from 'react';
import { cn } from '../../utilities/format.ts';

interface SixDigitCodeInputProps {
  value: string;
  onChange: (next: string) => void;
  error?: string;
  disabled?: boolean;
}

export function SixDigitCodeInput({
  value,
  onChange,
  error,
  disabled = false,
}: SixDigitCodeInputProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const focusIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(5, idx));
    inputsRef.current[clamped]?.focus();
    inputsRef.current[clamped]?.select();
  };

  const handleChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const nextArr = [...digits];
      nextArr[idx] = '';
      onChange(nextArr.join(''));
      return;
    }

    if (cleaned.length > 1) {
      // Handle autofill or multi-character paste into a single box
      const merged = (value.slice(0, idx) + cleaned).slice(0, 6);
      onChange(merged);
      focusIndex(Math.min(5, idx + cleaned.length));
      return;
    }

    const nextArr = [...digits];
    nextArr[idx] = cleaned;
    onChange(nextArr.join(''));
    if (idx < 5) {
      focusIndex(idx + 1);
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!digits[idx] && idx > 0) {
        e.preventDefault();
        const nextArr = [...digits];
        nextArr[idx - 1] = '';
        onChange(nextArr.join(''));
        focusIndex(idx - 1);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusIndex(idx - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusIndex(idx + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted) {
      onChange(pasted);
      focusIndex(Math.min(5, pasted.length));
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label
          htmlFor="session-digit-0"
          className="block text-sm font-medium text-slate-800"
        >
          6-Digit Session Code
        </label>
        <span className="font-mono text-xs text-slate-500 tabular-nums">
          {value.length}/6 digits
        </span>
      </div>

      <div className="grid grid-cols-6 gap-2 sm:gap-2.5" role="group" aria-label="6-digit session code">
        {digits.map((digit, idx) => (
          <input
            key={idx}
            id={`session-digit-${idx}`}
            ref={(el) => {
              inputsRef.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            maxLength={6}
            value={digit}
            disabled={disabled}
            aria-label={`Session code digit ${idx + 1}`}
            aria-invalid={Boolean(error)}
            onChange={(e) => handleChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={handlePaste}
            className={cn(
              'h-12 sm:h-14 w-full rounded-xl border bg-white text-center font-mono text-xl sm:text-2xl font-semibold text-slate-900 tabular-nums transition-all focus:outline-none focus:ring-2',
              error
                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                : digit
                  ? 'border-indigo-400 bg-indigo-50/20 focus:border-indigo-600 focus:ring-indigo-600/20'
                  : 'border-slate-200 hover:border-slate-300 focus:border-indigo-600 focus:ring-indigo-600/20'
            )}
          />
        ))}
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : (
        <p className="text-xs text-slate-500">
          Enter the 6-digit code shared by your support engineer. You can also paste the full code.
        </p>
      )}
    </div>
  );
}
