import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Button } from "@/components/ui/button";

export function NotYetListed({ title, message }: { title: string; message: string }) {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="container mx-auto flex-1 px-4 py-24 text-center space-y-6">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="text-muted-foreground max-w-xl mx-auto">{message}</p>
        <Button asChild>
          <Link href="/contact">Contact us</Link>
        </Button>
      </main>
      <Footer />
    </div>
  );
}
