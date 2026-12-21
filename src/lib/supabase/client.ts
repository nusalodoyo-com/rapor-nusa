/**
 * Client HTTP Ringan untuk Cloudflare Pages Functions + Cloudflare D1 (/api/*)
 * ---------------------------------------------------------------------------
 * Menggantikan @supabase/supabase-js sepenuhnya dengan fetch JSON ke endpoint REST D1.
 */

export interface D1ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  status?: number;
}

function getApiBaseUrl(): string {
  if (typeof process !== "undefined" && process.env) {
    const envBase =
      process.env.NEXT_PUBLIC_D1_API_BASE ||
      process.env.D1_API_BASE ||
      "";
    if (envBase && envBase.startsWith("http")) {
      return envBase.replace(/\/+$/, "");
    }
  }
  if (
    typeof window !== "undefined" &&
    typeof window.location !== "undefined" &&
    typeof window.location.origin === "string" &&
    window.location.origin.startsWith("http")
  ) {
    return window.location.origin.replace(/\/+$/, "");
  }
  return "";
}

export const isD1Configured: boolean =
  typeof window !== "undefined" &&
  typeof window.location !== "undefined" &&
  typeof window.location.origin === "string" &&
  window.location.origin.startsWith("http");

function canFetchD1(): boolean {
  if (typeof fetch !== "function") return false;
  return Boolean(getApiBaseUrl());
}

function buildUrl(
  path: string,
  params?: Record<string, string | number | boolean | undefined | null>
): string {
  const base = getApiBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = base ? `${base}${normalizedPath}` : normalizedPath;

  if (!params) return url;

  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== "") {
      qs.set(key, String(val));
    }
  }
  const queryStr = qs.toString();
  if (!queryStr) return url;
  return `${url}${url.includes("?") ? "&" : "?"}${queryStr}`;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit & {
    params?: Record<string, string | number | boolean | undefined | null>;
  } = {}
): Promise<D1ApiResponse<T>> {
  if (!canFetchD1()) {
    return {
      success: false,
      message: "D1 API runtime tidak tersedia (offline / non-HTTP).",
      status: 0,
    };
  }

  const { params, headers, ...fetchInit } = options;
  const targetUrl = buildUrl(path, params);

  try {
    const mergedHeaders = new Headers(headers || {});
    if (fetchInit.body && !mergedHeaders.has("Content-Type")) {
      mergedHeaders.set("Content-Type", "application/json");
    }

    const res = await fetch(targetUrl, {
      ...fetchInit,
      headers: mergedHeaders,
      credentials: "include",
      cache: "no-store",
    });

    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return {
        success: false,
        data: (json && typeof json === "object" && "data" in json ? json.data : undefined) as T | undefined,
        message:
          (json && typeof json === "object" && "message" in json && typeof json.message === "string"
            ? json.message
            : `HTTP ${res.status} ${res.statusText}`),
        status: res.status,
      };
    }

    if (json && typeof json === "object" && "success" in json) {
      return {
        success: Boolean((json as { success?: unknown }).success),
        data: ("data" in json ? (json as { data?: T }).data : (json as T)),
        message:
          "message" in json && typeof (json as { message?: unknown }).message === "string"
            ? (json as { message?: string }).message
            : undefined,
        status: res.status,
      };
    }

    return {
      success: true,
      data: json as T,
      status: res.status,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err || "Network error");
    return {
      success: false,
      message: msg,
      status: 0,
    };
  }
}

export const d1Client = {
  get<T = unknown>(
    path: string,
    params?: Record<string, string | number | boolean | undefined | null>
  ): Promise<D1ApiResponse<T>> {
    return apiFetch<T>(path, { method: "GET", params });
  },

  post<T = unknown>(path: string, body?: unknown): Promise<D1ApiResponse<T>> {
    return apiFetch<T>(path, {
      method: "POST",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  },

  put<T = unknown>(path: string, body?: unknown): Promise<D1ApiResponse<T>> {
    return apiFetch<T>(path, {
      method: "PUT",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  },

  patch<T = unknown>(path: string, body?: unknown): Promise<D1ApiResponse<T>> {
    return apiFetch<T>(path, {
      method: "PATCH",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  },

  del<T = unknown>(
    path: string,
    bodyOrParams?: unknown
  ): Promise<D1ApiResponse<T>> {
    if (
      bodyOrParams &&
      typeof bodyOrParams === "object" &&
      !Array.isArray(bodyOrParams) &&
      !("_useBody" in (bodyOrParams as Record<string, unknown>))
    ) {
      const rec = bodyOrParams as Record<string, unknown>;
      const queryParams: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries(rec)) {
        if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
          queryParams[k] = v;
        }
      }
      return apiFetch<T>(path, {
        method: "DELETE",
        params: queryParams,
        body: JSON.stringify(bodyOrParams),
      });
    }
    return apiFetch<T>(path, { method: "DELETE" });
  },
};
