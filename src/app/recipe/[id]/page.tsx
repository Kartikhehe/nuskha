import { RouteReader } from "@/components/RouteReader";
export function generateStaticParams() {
  return [{ id: "view" }];
}
export default function Page() {
  return <RouteReader shared={false} />;
}
