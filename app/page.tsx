import Link from "next/link";

export default function Home() {
  return (
    <main className="hero">
      <div>
        <h1 className="brand">Carlos Casillas</h1>
        <p className="brandSub">Fotografía</p>
        <p className="lead">Galerías privadas para elegir tus fotos. Si eres cliente, abre el enlace personal que te envié.</p>
      </div>
      <footer>
        <span>© {new Date().getFullYear()} Carlos Casillas Fotografía</span>
        <Link href="/admin">Acceso</Link>
      </footer>
    </main>
  );
}
