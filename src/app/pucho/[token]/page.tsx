import type { Metadata } from "next";
import { PuchoRoute } from "@/components/PuchoRoute";
export const metadata: Metadata = {
  title: "Pucho Dadi",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export function generateStaticParams() {
  return [{ token: "view" }];
}
export default function Page() {
  return <PuchoRoute />;
}
