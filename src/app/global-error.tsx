"use client";

/** Lỗi ở tầng gốc (layout hỏng): thay cả <html>, nên không dùng được Tailwind / font của app. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, height: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, background: "#121212", color: "#fff", fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
        <h1 style={{ margin: 0, fontSize: 32 }}>Something went wrong</h1>
        <p style={{ margin: 0, color: "#b3b3b3" }}>Rhythm ran into a problem. Please try again.</p>
        <button onClick={reset} style={{ border: 0, borderRadius: 999, padding: "12px 32px", fontWeight: 700, cursor: "pointer" }}>Try again</button>
      </body>
    </html>
  );
}
