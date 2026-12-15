"use client";

/**
 * Stands in for the whole document when the root layout itself fails, so it carries
 * its own colours and plain English: nothing of the app can be relied on here.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#14202c", color: "#e6edf2", fontFamily: "system-ui, sans-serif" }}>
        <title>AIRPORT 24H</title>
        <main style={{ maxWidth: 360, padding: 24 }}>
          <h1 style={{ fontSize: 22, margin: "0 0 10px" }}>Lost contact</h1>
          <p style={{ margin: "0 0 18px", color: "#a9b8c4" }}>The page hit an error. Call again, or reload.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ padding: "10px 18px", border: 0, borderRadius: 4, background: "#f3c623", color: "#101214", font: "inherit", fontWeight: 700, cursor: "pointer" }}
          >
            Call again
          </button>
        </main>
      </body>
    </html>
  );
}
