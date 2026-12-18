import type { Metadata } from "next";
import { Dictionary } from "@/components/Dictionary";
export const metadata: Metadata = { title: "Measuring dictionary" };
export function generateStaticParams() {
  return [{ id: "view" }];
}
export default function Page() {
  return <Dictionary />;
}
