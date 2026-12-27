import type vi from "./locales/vi.json";

/** Checks every `t("...")` key against the Vietnamese file. */
declare module "i18next" {
  interface CustomTypeOptions {
    resources: { translation: typeof vi };
  }
}
