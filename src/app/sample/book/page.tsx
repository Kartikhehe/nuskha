import type { Metadata } from "next";
import { SampleCookbook } from "@/components/Cookbook";
export const metadata: Metadata = { title: "Sample cookbook" };
export default function Page() {
  return <SampleCookbook />;
}
