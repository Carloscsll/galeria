import type { Metadata } from "next";
import ClientGallery from "@/components/ClientGallery";

export const metadata: Metadata = {
  title: "Tu galería · Carlos Casillas Fotografía",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ClientGallery token={token} />;
}
