import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";
import "./globals.css";

const serif = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500"], variable: "--serif" });
const sans = Inter({ subsets: ["latin"], variable: "--sans" });

export const metadata: Metadata = {
  title: "Carlos Casillas Fotografía",
  description: "Galerías privadas para que los clientes de Carlos Casillas Fotografía elijan sus fotos.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${serif.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
