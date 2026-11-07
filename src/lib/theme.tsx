import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

type Ctx = { dark: boolean; toggle: () => void };
const ThemeCtx = createContext<Ctx>({ dark: false, toggle: () => {} });

function applyThemeChrome(isDark: boolean) {
  // Read the unanimated root surface, not body's in-flight transition.
  // Canvas converts CSS theme tokens to an sRGB hex color for mobile browsers.
  const surface = getComputedStyle(document.documentElement).backgroundColor;
  const context = document.createElement("canvas").getContext("2d");
  let color = surface;
  if (context) {
    context.fillStyle = surface;
    context.fillRect(0, 0, 1, 1);
    const pixel = context.getImageData(0, 0, 1, 1).data;
    color = `#${Array.from(pixel.slice(0, 3), (channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  }
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";

  let themeColor = document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!themeColor) {
    themeColor = document.createElement("meta");
    themeColor.name = "theme-color";
    document.head.appendChild(themeColor);
  }
  document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.content = color;
  });
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem("stm.theme"); } catch {}
    const isDark = saved === "dark" || (!saved && document.documentElement.classList.contains("dark"));
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
    applyThemeChrome(isDark);
    const observer = new MutationObserver(() => {
      applyThemeChrome(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-role"] });
    const onPageShow = () => applyThemeChrome(document.documentElement.classList.contains("dark"));
    window.addEventListener("pageshow", onPageShow);
    return () => {
      observer.disconnect();
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  const toggle = useCallback(() => {
    const next = !document.documentElement.classList.contains("dark");
    try { localStorage.setItem("stm.theme", next ? "dark" : "light"); } catch {}
    document.documentElement.classList.toggle("dark", next);
    applyThemeChrome(next);
    setDark(next);
  }, []);

  return <ThemeCtx.Provider value={{ dark, toggle }}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
