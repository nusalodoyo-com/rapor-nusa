export interface PrestasiEntry {
  jenis: string;
  keterangan: string;
}

export const JENIS_PRESTASI_OPTIONS = [
  "Akademik",
  "Non-Akademik",
  "Keagamaan / Tahfidz",
  "Olahraga",
  "Seni & Budaya",
  "Organisasi / Kepemimpinan",
] as const;

/**
 * Mengurai field `prestasi` (JSON array string atau teks baris-per-baris)
 * menjadi daftar PrestasiEntry yang bersih dan aman untuk tampilan maupun cetak rapor.
 */
export function parsePrestasiList(raw?: string | null): PrestasiEntry[] {
  if (!raw || typeof raw !== "string") return [];
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "-") return [];

  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => {
            if (!item || typeof item !== "object") return null;
            const jenis = typeof item.jenis === "string" ? item.jenis.trim() : "";
            const keterangan =
              typeof item.keterangan === "string" ? item.keterangan.trim() : "";
            if (!jenis && !keterangan) return null;
            return {
              jenis: jenis || "Akademik",
              keterangan: keterangan || "-",
            };
          })
          .filter((x): x is PrestasiEntry => x !== null);
      }
    } catch {
      // Lanjut ke fallback teks baris-per-baris bila JSON tidak valid
    }
  }

  return trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && line !== "-")
    .map((line) => {
      const sepMatch = line.match(/^([^:]{2,32}):\s*(.+)$/);
      if (sepMatch) {
        return {
          jenis: sepMatch[1].trim(),
          keterangan: sepMatch[2].trim(),
        };
      }
      return {
        jenis: "Prestasi",
        keterangan: line,
      };
    });
}

/**
 * Menyimpan daftar PrestasiEntry menjadi string JSON ringkas (atau "" bila kosong).
 */
export function serializePrestasiList(entries: PrestasiEntry[]): string {
  const cleaned = entries
    .map((e) => ({
      jenis: (e.jenis || "").trim(),
      keterangan: (e.keterangan || "").trim(),
    }))
    .filter((e) => e.keterangan.length > 0 || (e.jenis.length > 0 && e.jenis !== "Akademik"));

  if (cleaned.length === 0) return "";
  return JSON.stringify(
    cleaned.map((e) => ({
      jenis: e.jenis || "Akademik",
      keterangan: e.keterangan,
    }))
  );
}
