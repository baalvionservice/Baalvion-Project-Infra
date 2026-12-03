// Said plainly on every page while parts of the product are not connected. Set at build time with
// NEXT_PUBLIC_LAUNCH_NOTICE and removed by building without it.
export function LaunchNotice() {
  const text = process.env.NEXT_PUBLIC_LAUNCH_NOTICE;
  if (!text) return null;
  return <p role="note" className="border-b border-line bg-foreground px-4 py-2 text-center text-sm text-ground">{text}</p>;
}
