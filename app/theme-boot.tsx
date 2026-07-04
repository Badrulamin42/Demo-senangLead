export const themeBootScript = `
(() => {
  try {
    const readCookie = (name) => document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]+)"))?.[1];
    const cookieTheme = readCookie("nexus-theme");
    const cookieFontStyle = readCookie("nexus-font-style");
    const cookieDensity = readCookie("nexus-density");
    const storedTheme = window.localStorage.getItem("nexus-theme");
    const storedFontStyle = window.localStorage.getItem("nexus-font-style");
    const storedDensity = window.localStorage.getItem("nexus-density");
    const theme = cookieTheme ? decodeURIComponent(cookieTheme) : storedTheme || "nexus";
    const fontStyle = cookieFontStyle ? decodeURIComponent(cookieFontStyle) : storedFontStyle || "system";
    const density = cookieDensity ? decodeURIComponent(cookieDensity) : storedDensity || "comfortable";

    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-font-style", fontStyle);
    document.documentElement.setAttribute("data-density", density);
    document.documentElement.setAttribute("data-changed", "true");
    document.cookie = "nexus-theme=" + encodeURIComponent(theme) + "; path=/; max-age=31536000; SameSite=Lax";
    document.cookie = "nexus-font-style=" + encodeURIComponent(fontStyle) + "; path=/; max-age=31536000; SameSite=Lax";
    document.cookie = "nexus-density=" + encodeURIComponent(density) + "; path=/; max-age=31536000; SameSite=Lax";
  } catch {
    document.documentElement.setAttribute("data-theme", "nexus");
  }
})();
`;
