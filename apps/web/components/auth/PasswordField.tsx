"use client";

import * as React from "react";
import { TextInput, type TextInputProps } from "@teambaze/ui";

/* Password input with show/hide toggle. Client component — pages stay
 * Server Components and render this as a child. */
export function PasswordField(props: Omit<TextInputProps, "type">) {
  const [show, setShow] = React.useState(false);
  return (
    <div className="tb-passwrap">
      <TextInput
        {...props}
        type={show ? "text" : "password"}
        className={["tb-input--with-toggle", props.className ?? ""]
          .filter(Boolean)
          .join(" ")}
      />
      <button
        type="button"
        className="tb-passtoggle"
        onClick={() => setShow((s) => !s)}
        aria-pressed={show}
        aria-label={show ? "Hide password" : "Show password"}
      >
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}
