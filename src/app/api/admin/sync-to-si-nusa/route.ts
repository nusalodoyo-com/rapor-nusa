import { NextRequest, NextResponse } from "next/server";
import {
  MadrasahId,
  SiNusaStudentPayload,
  SyncLogItem,
  SyncBatchResult,
} from "@/types";
import { DEFAULT_SINUSA_CONFIG } from "@/lib/storage";
import { supabase, isSupabaseConfigured } from "@/lib/supabase/client";

export const dynamic = "force-dynamic";

const MAX_CONCURRENCY = 5;
const REQUEST_TIMEOUT_MS = 10000;
const TEST_TIMEOUT_MS = 8000;

/**
 * Validasi URL endpoint outbound untuk mencegah celah SSRF:
 * - Wajib protokol HTTPS
 * - Tolak localhost, loopback, link-local / cloud metadata, dan IP privat RFC 1918
 */
function validateSyncEndpointUrl(urlStr: string): { valid: boolean; reason?: string } {
  if (!urlStr || typeof urlStr !== "string") {
    return { valid: false, reason: "URL endpoint target SI-NUSA belum dikonfigurasi!" };
  }

  let parsed: URL;
  try {
    parsed = new URL(urlStr.trim());
  } catch {
    return { valid: false, reason: "Format URL endpoint tidak valid!" };
  }

  if (parsed.protocol !== "https:") {
    return { valid: false, reason: "URL endpoint SI-NUSA wajib menggunakan protokol HTTPS yang aman!" };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return { valid: false, reason: "Host lokal/internal tidak diizinkan untuk sinkronisasi outbound!" };
  }

  // Tolak alamat IPv4 privat / loopback / link-local (127.x, 10.x, 192.168.x, 169.254.x, 172.16-31.x)
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    const isPrivate =
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168);
    if (isPrivate) {
      return { valid: false, reason: "Alamat IP privat/metadata tidak diizinkan untuk sinkronisasi outbound!" };
    }
  }

  // Tolak IPv6 link-local / unique local (fe80::, fc00::, fd00::)
  if (host.includes(":") && /^(fe80|fc|fd)/i.test(host)) {
    return { valid: false, reason: "Alamat IPv6 privat/lokal tidak diizinkan!" };
  }

  return { valid: true };
}

function isValidStudentPayload(item: unknown): item is SiNusaStudentPayload {
  if (!item || typeof item !== "object") return false;
  const p = item as Partial<SiNusaStudentPayload>;
  return Boolean(
    typeof p.academic_year === "string" &&
      typeof p.semester === "string" &&
      p.student &&
      typeof p.student.nis === "string" &&
      typeof p.student.name === "string" &&
      typeof p.student.class_name === "string" &&
      Array.isArray(p.grades) &&
      p.grades.length > 0
  );
}

async function fetchServerIntegrationConfig(madrasahId: MadrasahId) {
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase
      .from("api_integrations")
      .select("id, madrasah_id, target_name, endpoint_url, secret_token, is_active, auto_sync_on_send, updated_at")
      .in("madrasah_id", [madrasahId, "all"])
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data) {
      return data;
    }
  }

  return {
    ...DEFAULT_SINUSA_CONFIG,
    id: `sinusa-portal-${madrasahId}`,
    madrasah_id: madrasahId,
  };
}

async function processWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  async function runWorker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => runWorker());
  await Promise.all(workers);
  return results;
}

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const madrasahId: MadrasahId = searchParams.get("madrasah_id") === "ma" ? "ma" : "mts";
    const config = await fetchServerIntegrationConfig(madrasahId);

    const token = typeof config.secret_token === "string" ? config.secret_token : "";

    // Jangan pernah mengembalikan full secret_token pada response GET
    return NextResponse.json(
      {
        success: true,
        config: {
          id: config.id,
          madrasah_id: config.madrasah_id,
          target_name: config.target_name,
          endpoint_url: config.endpoint_url,
          is_active: config.is_active,
          auto_sync_on_send: config.auto_sync_on_send,
          has_secret_token: Boolean(token),
          secret_token_preview: token ? `${token.slice(0, 4)}••••••••` : "",
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: "Gagal memuat status integrasi: " + (err?.message || "Unknown error") },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const madrasahId: MadrasahId = body.madrasah_id === "ma" ? "ma" : "mts";
    const isTestConnection: boolean = Boolean(body.is_test);

    const serverConfig = await fetchServerIntegrationConfig(madrasahId);
    const endpointUrl: string = (body.endpoint_url || serverConfig.endpoint_url || "").trim();
    const secretToken: string = (body.secret_token || serverConfig.secret_token || "").trim();

    const urlCheck = validateSyncEndpointUrl(endpointUrl);
    if (!urlCheck.valid) {
      return NextResponse.json(
        { success: false, message: urlCheck.reason },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    // 1. TES KONEKSI KE SI-NUSA.COM
    if (isTestConnection) {
      try {
        const pingPayload = {
          ping: true,
          source: "rapor-nusa",
          madrasah_id: madrasahId,
          timestamp: new Date().toISOString(),
        };

        const res = await fetch(endpointUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(secretToken ? { Authorization: `Bearer ${secretToken}` } : {}),
            "User-Agent": "RaporNusa-SyncBot/1.0",
          },
          body: JSON.stringify(pingPayload),
          signal: AbortSignal.timeout(TEST_TIMEOUT_MS),
        });

        const statusText = res.ok ? "Koneksi Berhasil!" : `HTTP ${res.status}: ${res.statusText}`;
        return NextResponse.json(
          {
            success: res.ok,
            message: res.ok
              ? `Koneksi ke endpoint ${endpointUrl} BERHASIL terhubung!`
              : `Endpoint merespon dengan status ${statusText}.`,
            status_code: res.status,
          },
          { headers: { "Cache-Control": "no-store" } }
        );
      } catch (err: any) {
        const isNetworkErr = err?.name === "TimeoutError" || err?.message?.includes("fetch failed");
        return NextResponse.json(
          {
            success: false,
            message: `Gagal menjangkau endpoint SI-NUSA: ${err?.message || "Network error"}`,
            is_network_error: isNetworkErr,
          },
          { headers: { "Cache-Control": "no-store" } }
        );
      }
    }

    // 2. VALIDASI PAYLOADS DARI KLIEN (TIDAK PERNAH MEMANGGIL localStorage DI SERVER ATAU MEMALSUKAN NILAI)
    const rawPayloads: unknown[] = Array.isArray(body.payloads) ? body.payloads : [];
    const payloads: SiNusaStudentPayload[] = rawPayloads.filter(isValidStudentPayload);

    if (payloads.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Tidak ada data nilai nyata untuk disinkronkan. Pastikan nilai siswa telah diinput dan dikirim dari aplikasi klien.",
          total_processed: 0,
          synced_count: 0,
          failed_count: 0,
          logs: [],
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    // 3. PROSES PENGIRIMAN DENGAN KONKURENSI TERBATAS & TIMEOUT AMAN
    const logs = await processWithConcurrency<SiNusaStudentPayload, SyncLogItem>(
      payloads,
      MAX_CONCURRENCY,
      async (item) => {
        const nowStr = new Date().toLocaleString("id-ID", {
          dateStyle: "medium",
          timeStyle: "short",
        });
        const logId = `sync_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

        try {
          const res = await fetch(endpointUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(secretToken ? { Authorization: `Bearer ${secretToken}` } : {}),
              "User-Agent": "RaporNusa-SyncBot/1.0",
            },
            body: JSON.stringify(item),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          });

          const resJson = await res.json().catch(() => null);
          const isSuccess = res.ok || res.status === 200 || res.status === 201;

          const responseMsg = isSuccess
            ? resJson?.message || "Data rapor siswa berhasil diterima dan diproses oleh SI-NUSA."
            : `Gagal: HTTP ${res.status} ${res.statusText} - ${resJson?.message || "Unknown error"}`;

          return {
            id: logId,
            integration_id: serverConfig.id,
            madrasah_id: madrasahId,
            student_nisn: item.student.nisn || item.student.nis,
            student_nis: item.student.nis,
            student_name: item.student.name,
            class_name: item.student.class_name,
            academic_year: item.academic_year,
            semester: item.semester,
            total_grades: item.grades.length,
            status: isSuccess ? "SUCCESS" : "FAILED",
            http_status: res.status,
            response_message: responseMsg,
            payload_snapshot: item,
            created_at: nowStr,
          };
        } catch (err: any) {
          const errorMsg =
            err?.name === "TimeoutError"
              ? "Koneksi timeout setelah 10 detik."
              : `Gagal mengirim payload: ${err?.message || "Network error"}`;

          return {
            id: logId,
            integration_id: serverConfig.id,
            madrasah_id: madrasahId,
            student_nisn: item.student.nisn || item.student.nis,
            student_nis: item.student.nis,
            student_name: item.student.name,
            class_name: item.student.class_name,
            academic_year: item.academic_year,
            semester: item.semester,
            total_grades: item.grades.length,
            status: "FAILED",
            http_status: 504,
            response_message: errorMsg,
            payload_snapshot: item,
            created_at: nowStr,
          };
        }
      }
    );

    const syncedCount = logs.filter((l) => l.status === "SUCCESS").length;
    const failedCount = logs.length - syncedCount;

    // 4. SIMPAN LOG KE SUPABASE SECARA AWAITED JIKA TERKONFIGURASI
    if (isSupabaseConfigured && supabase && logs.length > 0) {
      try {
        const dbRows = logs.map((l) => ({
          madrasah_id: l.madrasah_id,
          student_nisn: l.student_nisn,
          student_nis: l.student_nis,
          student_name: l.student_name,
          class_name: l.class_name,
          academic_year: l.academic_year,
          semester: l.semester,
          total_grades: l.total_grades,
          status: l.status,
          http_status: l.http_status,
          response_message: l.response_message,
          payload_snapshot: l.payload_snapshot,
        }));
        const { error } = await supabase.from("sync_logs").insert(dbRows);
        if (error) {
          console.warn("Supabase sync_logs batch insert note:", error.message);
        }
      } catch (dbErr) {
        console.warn("Supabase sync_logs batch insert exception:", dbErr);
      }
    }

    const result: SyncBatchResult = {
      success: syncedCount > 0,
      message: `Proses sinkronisasi selesai: ${syncedCount} siswa berhasil disinkronkan, ${failedCount} gagal.`,
      total_processed: payloads.length,
      synced_count: syncedCount,
      failed_count: failedCount,
      logs,
    };

    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        message: "Internal Server Error saat memproses sinkronisasi: " + (err?.message || "Unknown error"),
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
