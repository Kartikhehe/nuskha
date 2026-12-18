import type { Metadata } from "next";
import { FamilyCookbook } from "@/components/Cookbook";
export const metadata: Metadata = { title: "Family cookbook" };
export function generateStaticParams() {
  return [{ id: "view" }];
}
export default function Page() {
  return <FamilyCookbook />;
}
