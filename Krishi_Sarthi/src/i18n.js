import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./locales/en.json";
import hi from "./locales/hi.json";
import mr from "./locales/mr.json";

// Read persisted language preference or default to English
const savedLanguage = typeof window !== "undefined" ? localStorage.getItem("kiran_language") : null;
const initialLanguage = savedLanguage && ["en", "hi", "mr"].includes(savedLanguage) ? savedLanguage : "en";

i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        translation: en,
      },
      hi: {
        translation: hi,
      },
      mr: {
        translation: mr,
      },
    },

    lng: initialLanguage,
    fallbackLng: "en",

    interpolation: {
      escapeValue: false,
    },
  });

// Persist language change globally to localStorage
if (typeof window !== "undefined") {
  i18n.on("languageChanged", (lng) => {
    try {
      localStorage.setItem("kiran_language", lng);
      document.documentElement.lang = lng;
    } catch {
      // localStorage may fail in restricted/private browsing modes
    }
  });
  // Ensure document lang attribute is set initially
  document.documentElement.lang = initialLanguage;
}

export default i18n;