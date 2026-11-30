import type { Metadata, Viewport } from "next";
// Self-hosted fonts (bundled with the app): no request to Google Fonts at
// build or run time, so builds work offline and nothing leaks to third parties.
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { DEFAULT_THEME, themeInitScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "LicenseTrack",
    template: "%s · LicenseTrack",
  },
  description:
    "Track NMDPRA Licence to Operate expiry dates and renewals for your filling-station clients.",
  // Private business tool: keep it out of search engines.
  robots: { index: false, follow: false },
};

// Colours the phone's address bar to match the page background.
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#07100b" },
    { media: "(prefers-color-scheme: light)", color: "#f4f8f5" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the inline script below sets data-theme (and
    // data-motion) before React loads, so those attributes can legitimately
    // differ from the server-rendered HTML.
    <html
      lang="en"
      data-theme={DEFAULT_THEME}
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
