import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Card, CardContent } from "@/components/ui/card";
import { 
  Search, 
  HelpCircle, 
  ShieldCheck, 
  Truck, 
  MessageSquare,
  ChevronRight
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: 'Help Center Support',
  description: 'Find answers to frequently asked questions about mineral trading, compliance and global logistics on Baalvion Mining',
};

export default function HelpCenter() {

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar />
      
      <div className="bg-primary py-16 text-primary-foreground">
        <div className="container px-4 md:px-8 max-w-4xl mx-auto text-center space-y-6">
          <h1 className="text-4xl md:text-5xl font-headline font-bold">How can we help?</h1>
          <div className="relative max-w-xl mx-auto">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
            <Input 
              placeholder="Search for articles, guides, or troubleshooting..." 
              className="pl-12 h-14 bg-white text-slate-900 border-none rounded-xl text-lg shadow-xl"
            />
          </div>
        </div>
      </div>

      <main className="container px-4 md:px-8 max-w-7xl mx-auto py-16 flex-1">
        <div className="grid md:grid-cols-3 gap-8">
          {[
            { icon: ShieldCheck, title: "Getting Started", desc: "Setting up your account and KYC verification." },
            { icon: Truck, title: "Logistics Hub", desc: "Tracking shipments and managing freight bids." },
            { icon: HelpCircle, title: "RFQ & Tenders", desc: "How to participate in competitive bidding." },
            { icon: MessageSquare, title: "Messaging", desc: "Safe communication with trade partners." },
            { icon: ShieldCheck, title: "Compliance", desc: "Document standards and regional trade laws." },
          ].map((cat, i) => (
            <Card key={i} className="border-none shadow-sm hover:shadow-md transition-shadow group cursor-pointer">
              <CardContent className="p-8 flex flex-col items-center text-center space-y-4">
                <div className="p-4 bg-primary/5 rounded-2xl text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                  <cat.icon className="h-8 w-8" />
                </div>
                <h3 className="text-xl font-bold text-slate-900">{cat.title}</h3>
                <p className="text-sm text-slate-500 leading-relaxed">{cat.desc}</p>
                <div className="pt-2 text-primary font-bold text-xs uppercase tracking-widest flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  Browse Guide <ChevronRight className="h-3 w-3" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
