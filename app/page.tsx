import Link from "next/link";

export default function Home() {
  return (
    <main className="hero">
      <div>
        <h1 className="brand">Carlos Casillas</h1>
        <p className="brandSub">Fotografía</p>
        <p className="sub">Galerías privadas de selección. Si eres cliente, abre el enlace personal que te enviamos para elegir tus fotos.</p>
      </div>
      <Link className="lnk" href="/admin">Acceso fotógrafo</Link>
    </main>
  );
}
