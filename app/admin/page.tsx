import type { Metadata } from "next";
import AdminHome from "@/components/AdminHome";

export const metadata: Metadata = { title: "Galerías · Carlos Casillas Fotografía", robots: { index: false, follow: false } };

export default function Page() {
  return <AdminHome />;
}
