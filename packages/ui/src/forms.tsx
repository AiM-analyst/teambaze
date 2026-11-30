"use client";

import * as React from "react";

export interface FieldProps {
  label: string;
  id: string;
  error?: string;
  hint?: string;
  required?: boolean;
}

function FieldShell({
  label,
  id,
  error,
  hint,
  required,
  children,
}: FieldProps & { children: React.ReactNode }) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="tb-field">
      <label className="tb-field__label" htmlFor={id}>
        {label}
        {required && (
          <span className="tb-field__required" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      {React.isValidElement(children)
        ? React.cloneElement(children as React.ReactElement<{ "aria-describedby"?: string }>, {
            ...(describedBy ? { "aria-describedby": describedBy } : {}),
          })
        : children}
      {hint && !error && (
        <p className="tb-field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="tb-field__error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export interface TextInputProps
  extends FieldProps,
    Omit<React.InputHTMLAttributes<HTMLInputElement>, "id"> {}

export const TextInput = React.forwardRef<HTMLInputElement, TextInputProps>(
  ({ label, id, error, hint, required, className, ...rest }, ref) => (
    <FieldShell label={label} id={id} error={error} hint={hint} required={required}>
      <input
        ref={ref}
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        className={["tb-input", error ? "tb-input--error" : "", className ?? ""]
          .filter(Boolean)
          .join(" ")}
        {...rest}
      />
    </FieldShell>
  ),
);
TextInput.displayName = "TextInput";

export interface TextareaProps
  extends FieldProps,
    Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, id, error, hint, required, className, ...rest }, ref) => (
    <FieldShell label={label} id={id} error={error} hint={hint} required={required}>
      <textarea
        ref={ref}
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        className={["tb-input", "tb-textarea", error ? "tb-input--error" : "", className ?? ""]
          .filter(Boolean)
          .join(" ")}
        {...rest}
      />
    </FieldShell>
  ),
);
Textarea.displayName = "Textarea";

export interface SelectProps
  extends FieldProps,
    Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "id"> {
  options: Array<{ value: string; label: string }>;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, id, error, hint, required, options, className, ...rest }, ref) => (
    <FieldShell label={label} id={id} error={error} hint={hint} required={required}>
      <select
        ref={ref}
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        className={["tb-input", "tb-select", error ? "tb-input--error" : "", className ?? ""]
          .filter(Boolean)
          .join(" ")}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  ),
);
Select.displayName = "Select";
