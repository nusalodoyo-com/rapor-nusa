// =====================================================================
// CLOUDFLARE PAGES MIDDLEWARE — BLOKIR AKSES DOMAIN LAMA pages.dev
// Seluruh operasional Rapor Nusa telah dipindahkan ke server lokal
// melalui Cloudflare Tunnel di: https://nusabelajar.web.id/rapor
// =====================================================================

interface PagesMiddlewareContext {
  request: Request;
  next: () => Promise<Response>;
}

const ACTIVE_APP_URL = "https://nusabelajar.web.id/rapor";
const BLOCKED_BASE_DOMAIN = "rapor-madrasah.pages.dev";

function isBlockedPagesHost(request: Request): boolean {
  try {
    const urlHost = new URL(request.url).hostname.toLowerCase();
    if (urlHost === BLOCKED_BASE_DOMAIN || urlHost.endsWith(`.${BLOCKED_BASE_DOMAIN}`)) {
      return true;
    }
  } catch {
    // Abaikan error parse URL
  }
  const hostHeader = (request.headers.get("host") || "").split(":")[0].trim().toLowerCase();
  return hostHeader === BLOCKED_BASE_DOMAIN || hostHeader.endsWith(`.${BLOCKED_BASE_DOMAIN}`);
}

const BLOCKED_HTML = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Alamat Lama Dinonaktifkan — Rapor Nusa</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f4f7f5;
      color: #0f172a;
    }
    .card {
      width: 100%;
      max-width: 480px;
      background: #ffffff;
      border: 1px solid #d5dfda;
      border-radius: 16px;
      padding: 32px 28px;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
      text-align: center;
    }
    .badge {
      display: inline-block;
      padding: 6px 12px;
      border-radius: 999px;
      background: #fef2f2;
      color: #991b1b;
      border: 1px solid #fecaca;
      font-size: 12px;
      font-weight: 700;
      margin-bottom: 16px;
    }
    h1 {
      margin: 0 0 12px;
      font-size: 22px;
      line-height: 1.3;
      color: #0f5132;
    }
    p {
      margin: 0 0 20px;
      font-size: 14px;
      line-height: 1.6;
      color: #475569;
    }
    .url-box {
      padding: 12px 14px;
      border-radius: 10px;
      background: #e6f2ec;
      border: 1px solid #b6c4be;
      font-size: 14px;
      font-weight: 700;
      color: #0f5132;
      margin-bottom: 20px;
      word-break: break-all;
    }
    .btn {
      display: inline-block;
      width: 100%;
      padding: 12px 18px;
      border-radius: 10px;
      background: #0f5132;
      color: #ffffff;
      text-decoration: none;
      font-size: 14px;
      font-weight: 700;
      transition: background 0.15s ease;
    }
    .btn:hover { background: #0c3f27; }
    .note {
      margin: 18px 0 0;
      font-size: 12px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <main class="card">
    <div class="badge">Akses Diblokir • Link Lama</div>
    <h1>Alamat Ini Sudah Dinonaktifkan</h1>
    <p>
      Tautan <strong>rapor-madrasah.pages.dev</strong> sudah ditutup karena server Rapor Nusa telah dipindahkan ke server lokal sekolah.
      Agar data nilai tetap satu pintu dan tidak tercecer, silakan gunakan alamat resmi terbaru berikut:
    </p>
    <div class="url-box">nusabelajar.web.id/rapor</div>
    <a class="btn" href="${ACTIVE_APP_URL}">Buka Rapor Nusa Sekarang &rarr;</a>
    <p class="note">Harap perbarui bookmark di browser maupun grup WhatsApp guru &amp; wali kelas.</p>
  </main>
</body>
</html>`;

export async function onRequest(context: PagesMiddlewareContext): Promise<Response> {
  if (!isBlockedPagesHost(context.request)) {
    return context.next();
  }

  let pathname = "/";
  try {
    pathname = new URL(context.request.url).pathname;
  } catch {
    pathname = "/";
  }

  if (pathname.startsWith("/api/")) {
    return new Response(
      JSON.stringify({
        success: false,
        message: `Server lama ${BLOCKED_BASE_DOMAIN} telah dinonaktifkan. Silakan gunakan ${ACTIVE_APP_URL}`,
      }),
      {
        status: 410,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      }
    );
  }

  return new Response(BLOCKED_HTML, {
    status: 410,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
