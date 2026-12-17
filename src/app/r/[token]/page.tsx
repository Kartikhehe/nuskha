import { RouteReader } from "@/components/RouteReader";
export function generateStaticParams() {
  return [{ token: "view" }];
}
export default function Page() {
  return <RouteReader shared={true} />;
}
