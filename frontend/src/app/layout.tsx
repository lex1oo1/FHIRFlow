import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "RehaBridge — Multi-Tenant Clinical Protocol Parser & FHIR Hub",
  description: "Enterprise rehabilitation protocol parser, DSGVO PII sanitization, and HL7 FHIR Hub powered by Google Gemini 2.5 Flash and Next.js.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 font-sans antialiased text-slate-900">
        <Navbar />
        <main className="min-h-[calc(100vh-4rem)]">{children}</main>
        <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
          <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
            <div>RehaBridge &copy; {new Date().getFullYear()} — Clinical Protocol Parser & FHIR Hub</div>
            <div className="flex items-center gap-4 text-slate-400">
              <span>DSGVO PII-Redacted Pipeline</span>
              <span>•</span>
              <span>Gemini 2.5 Flash</span>
              <span>•</span>
              <span>HL7 FHIR R4</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
