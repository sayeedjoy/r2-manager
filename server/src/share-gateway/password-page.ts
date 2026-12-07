function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function layout(bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Shared file</title>
<style>
  /* beUI tokens (frontend/src/index.css), as plain CSS: this page ships no bundle and no font files. */
  :root { color-scheme: light; --bg: oklch(99% 0 0); --fg: oklch(15% 0 0); --muted: oklch(50% 0 0); --border: oklch(15% 0 0 / .06); --border-strong: oklch(15% 0 0 / .12); --primary: #171717; --on-primary: #fafafa; --danger-text: oklch(51.4% 0.222 16.935); }
  body { font-family: "Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif; font-size: 14px; line-height: 20px; color: var(--fg); background: var(--bg); display: flex; min-height: 100vh; align-items: center; justify-content: center; margin: 0; padding: 1rem; box-sizing: border-box; -webkit-font-smoothing: antialiased; }
  .card { background: var(--bg); border: 1px solid var(--border); border-radius: 16px; padding: 24px; width: 100%; max-width: 360px; box-sizing: border-box; }
  h1 { font-family: "Plus Jakarta Sans Variable", "Plus Jakarta Sans", "Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif; font-size: 16px; line-height: 24px; font-weight: 500; letter-spacing: -0.01em; margin: 0 0 16px; }
  p { color: var(--muted); margin: 0; }
  input { width: 100%; height: 40px; padding: 0 16px; font: inherit; color: var(--fg); background: var(--bg); border: 1px solid var(--border-strong); border-radius: 9999px; margin-bottom: 12px; box-sizing: border-box; outline: none; transition: border-color 200ms cubic-bezier(.16,1,.3,1), box-shadow 200ms cubic-bezier(.16,1,.3,1); }
  input::placeholder { color: var(--muted); }
  input:focus-visible { border-color: oklch(15% 0 0 / .4); box-shadow: 0 0 0 2px oklch(15% 0 0 / .15); }
  button { width: 100%; height: 40px; padding: 0 20px; font: inherit; font-weight: 500; border: none; border-radius: 9999px; background: var(--primary); color: var(--on-primary); cursor: pointer; transition: background-color 150ms cubic-bezier(.16,1,.3,1), transform 120ms cubic-bezier(.16,1,.3,1); }
  button:hover { background: color-mix(in oklab, var(--primary) 90%, transparent); }
  button:active { transform: scale(.97); }
  button:focus-visible { outline: 2px solid var(--fg); outline-offset: 2px; }
  .error { color: var(--danger-text); font-size: 12px; line-height: 16px; margin: 0 0 12px; }
  @media (prefers-reduced-motion: reduce) { * { transition-duration: .01ms !important; } }
</style>
</head>
<body>
<div class="card">${bodyHtml}</div>
</body>
</html>`;
}

/** SHARE-02: small server-rendered password prompt. No management auth, no client bundle. */
export function renderPasswordPage(token: string, invalid: boolean): string {
  const errorHtml = invalid ? `<p class="error">Incorrect password. Please try again.</p>` : "";
  return layout(`
    <h1>This file is password protected</h1>
    ${errorHtml}
    <form method="post" action="/s/${escapeHtml(token)}">
      <input type="password" name="password" placeholder="Password" autofocus required />
      <button type="submit">View file</button>
    </form>
  `);
}

export function renderErrorPage(message: string): string {
  return layout(`<h1>Unavailable</h1><p>${escapeHtml(message)}</p>`);
}
