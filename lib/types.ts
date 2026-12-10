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
  notes: string; // notas privadas del fotógrafo (nunca se envían al cliente)
  message: string; // mensaje visible para el cliente
  activityAt: number; // última elección, comentario o envío del cliente
  seenAt: number; // última vez que el fotógrafo abrió la galería
};

/** Lo que ve el cliente: sin notas privadas ni marcas internas. */
export type PublicGallery = {
  id: string;
  title: string;
  client: string;
  date: string;
  limit: number;
  message: string;
  sent: Gallery["sent"];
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

export type GalleryPayload<G = Gallery> = {
  gallery: G;
  photos: Photo[];
  picks: Record<string, Pick>;
};
