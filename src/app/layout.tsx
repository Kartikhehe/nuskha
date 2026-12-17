import type { Metadata } from "next";
import Link from "next/link";
import { Mark } from "@/components/Mark";
import "./globals.css";
export const metadata: Metadata = {
  title: {
    default: "Nuskha · The family recipe notebook",
    template: "%s · Nuskha",
  },
  description:
    "Keep the gestures, words and kitchen cues that make a family recipe yours.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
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
            <Link href="/how-it-works">How it works</Link>
            <Link className="shelf-link" href="/library">
              Rasoi shelf <span aria-hidden="true">↗</span>
            </Link>
          </nav>
        </header>
        <main id="content">{children}</main>
        <footer>
          <Link className="brand" href="/">
            <Mark size={24} />
            Nuskha
          </Link>
          <span>A family recipe notebook</span>
          <Link href="/privacy">Privacy</Link>
        </footer>
      </body>
    </html>
  );
}
