"use client";

import * as React from "react";

export interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "role"> {
  label: string;
}

/** Global omni-search style input (Figma: "Search fixtures, athletes..."). */
export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  ({ label, className, ...rest }, ref) => (
    <div className={["tb-search", className ?? ""].filter(Boolean).join(" ")}>
      <label className="tb-sr-only" htmlFor={rest.id ?? "tb-global-search"}>
        {label}
      </label>
      <span className="tb-search__icon" aria-hidden="true">
        ⌕
      </span>
      <input
        ref={ref}
        id={rest.id ?? "tb-global-search"}
        type="search"
        role="searchbox"
        className="tb-search__input"
        {...rest}
      />
    </div>
  ),
);
SearchInput.displayName = "SearchInput";
