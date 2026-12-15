"use client";

import { useEffect } from "react";

export function LegacyPageLinks({ links }: { links: Array<{ slug: string; href: string }> }) {
  useEffect(() => {
    function followPageHash() {
      const target = links.find((link) => link.slug === window.location.hash.slice(1));
      if (target) window.location.replace(target.href);
    }

    followPageHash();
    window.addEventListener("hashchange", followPageHash);
    return () => window.removeEventListener("hashchange", followPageHash);
  }, [links]);
  return null;
}
