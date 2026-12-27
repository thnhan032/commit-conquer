import i18n from "i18next";
import en from "./locales/en.json";
import vi from "./locales/vi.json";

export const LOCALES = ["vi", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "vi";
/** Each language in its own words, so it can be found by someone who reads only that one. */
export const LOCALE_NAMES: Record<Locale, string> = { vi: "Tiếng Việt", en: "English" };
export const isLocale = (value: unknown): value is Locale => LOCALES.includes(value as Locale);

export const resources = { vi: { translation: vi }, en: { translation: en } };

void i18n.init({
  resources,
  lng: DEFAULT_LOCALE,
  fallbackLng: DEFAULT_LOCALE,
  // React escapes what it renders.
  interpolation: { escapeValue: false },
  // The translations are bundled, so `t` works as soon as this module is imported.
  initAsync: false,
});

/**
 * For code outside React: the engine and the store. It follows the current language.
 * Components use `useTranslation()`, which also re-renders them when it changes.
 */
export const t = i18n.getFixedT(null, "translation");

export default i18n;
