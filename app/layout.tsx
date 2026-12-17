import type { Metadata } from "next";
import { Geist, Roboto } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], weight: ["300", "400", "500"], variable: "--geist" });
const roboto = Roboto({ subsets: ["latin"], weight: "500", variable: "--roboto" });

export const metadata: Metadata = {
  title: { default: "Relit", template: "%s · Relit" },
  description: "Veja quem parou de ser atendido no WhatsApp da sua clínica.",
  robots: { index: false, follow: false },
};

export default function Raiz({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${geist.variable} ${roboto.variable}`}>
      <body>{children}</body>
    </html>
  );
}
