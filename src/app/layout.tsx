import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Mark } from "@/components/Mark";
import { Preferences } from "@/components/Preferences";
import { OfflineSupport } from "@/components/OfflineSupport";
import { features } from "@/config/features";
import { T } from "@/lib/i18n";
import "@fontsource/mukta/400.css";
import "@fontsource/mukta/600.css";
import "./globals.css";
export const metadata: Metadata = {
  title: {
    default: "Nuskha · The family recipe notebook",
    template: "%s · Nuskha",
  },
  description:
    "Keep the gestures, words and kitchen cues that make a family recipe yours.",
  icons: { apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf6ee" },
    { media: "(prefers-color-scheme: dark)", color: "#17110d" },
  ],
};
// Applies saved language, theme and Dadi mode before first paint. The build
// moves this into a same-origin file so the script policy needs no inline code.
const restore =
  "try{var p=JSON.parse(localStorage.getItem('nuskha-prefs')||'{}'),h=document.documentElement;" +
  "if(p.lang==='hi')h.lang='hi';if(p.theme==='dhoop'||p.theme==='angithi')h.dataset.theme=p.theme;" +
  "h.dataset.dadi=p.dadi===true?'on':'off'}catch(e){}";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: restore }} />
      </head>
      <body>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <header className="mast">
          <Link className="brand" href="/">
            <Mark />
            Nuskha<span lang="hi">नुस्खा</span>
          </Link>
          <nav aria-label="Main navigation">
            <Link href="/how-it-works">
              <T k="nav.how" />
            </Link>
            <Link href="/about" className="nav-about">
              <T k="nav.about" />
            </Link>
            <Link className="shelf-link" href="/library">
              <T k="nav.shelf" /> <span aria-hidden="true">↗</span>
            </Link>
            {features.preferences && <Preferences />}
          </nav>
        </header>
        <main id="content">{children}</main>
        <OfflineSupport />
        <footer>
          <Link className="brand" href="/">
            <Mark size={24} />
            Nuskha
          </Link>
          <span>
            <T k="footer.tag" />
          </span>
          <Link href="/about">
            <T k="nav.about" />
          </Link>
          <Link href="/how-it-works">
            <T k="nav.how" />
          </Link>
          <Link href="/privacy">
            <T k="nav.privacy" />
          </Link>
        </footer>
      </body>
    </html>
  );
}
