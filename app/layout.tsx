import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import Script from "next/script";
import { ShellProvider } from "./components/app-shell";
import { PwaManager } from "./components/pwa-manager";
import { ToastProvider } from "./lib/toast";
import { themeBootScript } from "./theme-boot";
import "./globals.css";

export const metadata: Metadata = {
  title: "SenangLead",
  description: "SenangLead CRM workspace for lead routing, agents, and teams.",
  applicationName: "SenangLead",
  appleWebApp: {
    capable: true,
    title: "SenangLead",
    statusBarStyle: "default"
  },
  manifest: "/images/favicon/site.webmanifest",
  icons: {
    icon: [
      { url: "/images/favicon/favicon.ico" },
      { url: "/images/favicon/favicon.svg", type: "image/svg+xml" },
      { url: "/images/favicon/favicon-96x96.png", sizes: "96x96", type: "image/png" }
    ],
    apple: [{ url: "/images/favicon/apple-touch-icon.png", sizes: "180x180", type: "image/png" }]
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff"
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const theme = cookieStore.get("nexus-theme")?.value || "nexus";
  const fontStyle = cookieStore.get("nexus-font-style")?.value || "system";
  const density = cookieStore.get("nexus-density")?.value || "comfortable";

  return (
    <html
      lang="en"
      className="group/html"
      data-theme={theme}
      data-font-style={fontStyle}
      data-density={density}
      data-sidebar-theme="light"
      data-changed="true"
      dir="ltr"
      suppressHydrationWarning
    >
      <body>
        <Script id="theme-boot" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <ToastProvider>
          <ShellProvider>{children}</ShellProvider>
          <PwaManager />
        </ToastProvider>
      </body>
    </html>
  );
}
