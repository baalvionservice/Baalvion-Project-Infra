"use client";
import { useEffect, useState } from "react";
// Hides itself while the quote form is on screen so it never covers the fields.
export default function StickyCta() {
  const [hide, setHide] = useState(false);
  useEffect(() => {
    const el = document.getElementById("book"); if (!el) return;
    const io = new IntersectionObserver(([e]) => setHide(e.isIntersecting), { threshold: 0.05 });
    io.observe(el); return () => io.disconnect();
  }, []);
  return <a href="#book" className="sticky-cta" style={hide ? { display: "none" } : undefined} aria-hidden={hide}>Request a flight →</a>;
}
