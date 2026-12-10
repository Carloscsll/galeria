export type PickState = "" | "in" | "out";

export type Gallery = {
  id: string;
  token: string;
  title: string;
  client: string;
  date: string; // AAAA-MM-DD
  limit: number; // fotos incluidas en el paquete (0 = sin límite)
  createdAt: number;
  sent: { at: number; n: number; msg: string } | null;
};

export type Photo = {
  id: string;
  name: string; // nombre de archivo sin extensión
  full: string; // URL versión grande
  th: string; // URL miniatura
  w: number;
  h: number;
  n: number; // orden
  at: number;
};

export type Pick = { s: PickState; note: string; at: number };

export type GalleryPayload = {
  gallery: Gallery;
  photos: Photo[];
  picks: Record<string, Pick>;
};
