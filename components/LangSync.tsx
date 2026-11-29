"use client";

import { useEffect } from "react";
import type { SupportedLanguage } from "@/lib/validation";

interface LangSyncProps {
  language: SupportedLanguage;
}

/** Synchronizes the root document `lang` attribute with the active dashboard language. */
export default function LangSync({ language }: LangSyncProps) {
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return null;
}
