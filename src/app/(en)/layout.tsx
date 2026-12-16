import { Document } from "../site";

export { viewport } from "../site";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Document lang="en">{children}</Document>;
}
