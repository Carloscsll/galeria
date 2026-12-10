import type { Metadata } from "next";
import AdminGallery from "@/components/AdminGallery";

export const metadata: Metadata = { title: "Galería · Carlos Casillas Fotografía", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminGallery id={id} />;
}
