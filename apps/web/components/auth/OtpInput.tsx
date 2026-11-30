"use client";

import * as React from "react";

/* Six-box OTP entry: auto-advance, paste-a-code, backspace nav,
 * numeric keyboard, labelled for screen readers. */
export function OtpInput({
  value,
  onChange,
  disabled,
  error,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  error?: boolean;
}) {
  const refs = React.useRef<Array<HTMLInputElement | null>>([]);

  const setDigit = (i: number, ch: string) => {
    const next = [...value];
    next[i] = ch;
    onChange(next);
  };

  return (
    <div className="tb-otp" role="group" aria-label="Enter 6-digit security code">
      {value.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className={["tb-input", error ? "tb-input--error" : ""].join(" ")}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : undefined}
          maxLength={1}
          value={digit}
          disabled={disabled}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={error || undefined}
          onChange={(e) => {
            const ch = e.target.value.replace(/\D/g, "").slice(-1);
            setDigit(i, ch);
            if (ch && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digit && i > 0) {
              e.preventDefault();
              setDigit(i - 1, "");
              refs.current[i - 1]?.focus();
            }
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (text.length < 2) return;
            e.preventDefault();
            const next = ["", "", "", "", "", ""];
            for (let k = 0; k < 6; k++) next[k] = text[k] ?? "";
            onChange(next);
            refs.current[Math.min(text.length, 5)]?.focus();
          }}
        />
      ))}
    </div>
  );
}
