// The shop index and category pages are gated individually (they list the whole catalogue). Store
// pages and single-listing pages are public: anyone can look, buying still needs an account and pass.
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
