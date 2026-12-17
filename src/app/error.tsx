"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <section className="page">
      <h1>Something went wrong.</h1>
      <p>The notebook couldn’t open this page.</p>
      <button className="btn" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
