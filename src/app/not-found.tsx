import Link from "next/link";
export default function Missing() {
  return (
    <section className="page narrow">
      <p className="eyebrow">404</p>
      <h1>Page missing.</h1>
      <p>This page may have moved or its share link may have been revoked.</p>
      <Link className="btn" href="/">
        Back to the notebook
      </Link>
    </section>
  );
}
