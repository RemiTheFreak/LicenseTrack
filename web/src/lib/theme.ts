/**
 * Light / dark theme handling.
 *
 * The chosen theme is stored in localStorage and applied as
 * <html data-theme="light|dark"> BEFORE the page paints, by the tiny inline
 * script below (rendered in layout.tsx). That is what prevents a flash of the
 * wrong theme on load. Dark is the default for first-time visitors.
 */
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "licensetrack-theme";
export const DEFAULT_THEME: Theme = "dark";

export function parseTheme(value: unknown): Theme {
  return value === "light" || value === "dark" ? value : DEFAULT_THEME;
}

/**
 * Runs in the <head>. Must be self-contained plain JavaScript (no imports),
 * must never throw (storage can be blocked in private mode), and also flags
 * that scripting works so entrance animations may hide elements safely.
 */
export const themeInitScript = `(function(){var d=document.documentElement,t="${DEFAULT_THEME}";try{var s=localStorage.getItem("${THEME_STORAGE_KEY}");if(s==="light"||s==="dark")t=s}catch(e){}d.setAttribute("data-theme",t);d.setAttribute("data-motion","ok")})();`;
