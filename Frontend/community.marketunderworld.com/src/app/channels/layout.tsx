import { WithNavbar } from "@/components/layout/with-navbar";

// The pages already leave room for the fixed menu.
export default function Layout({ children }: { children: React.ReactNode }) {
  return <WithNavbar pad={false}>{children}</WithNavbar>;
}
