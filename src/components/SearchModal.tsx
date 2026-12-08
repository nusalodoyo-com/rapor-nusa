"use client";

import React, { useState, useMemo, useEffect } from "react";
import { MadrasahId, User, Siswa, HomeroomAssignment, TeacherAssignment } from "@/types";
import {
  getAllSiswa,
  getTeachers,
  getHomeroomAssignments,
  getTeacherAssignments,
} from "@/lib/storage";
import { normalizeKelasKey } from "@/lib/grading";
import {
  Search,
  X,
  User as UserIcon,
  GraduationCap,
  UserCheck,
  Printer,
  BarChart3,
} from "lucide-react";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  madrasahId: MadrasahId;
  schoolName: string;
  onOpenRapor?: (kelas: string, nis?: string) => void;
  onOpenLegger?: (kelas: string) => void;
}

const DEFAULT_PREVIEW_LIMIT = 15;
const SEARCH_DISPLAY_LIMIT = 40;

export default function SearchModal({
  isOpen,
  onClose,
  madrasahId,
  schoolName,
  onOpenRapor,
  onOpenLegger,
}: Props) {
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"all" | "siswa" | "guru">("all");

  const [allSiswa, setAllSiswa] = useState<Siswa[]>([]);
  const [allTeachers, setAllTeachers] = useState<User[]>([]);
  const [homerooms, setHomerooms] = useState<HomeroomAssignment[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);

  // Reset query & muat data terbaru setiap modal dibuka atau ganti madrasah
  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setActiveTab("all");
      setAllSiswa(getAllSiswa(madrasahId));
      setAllTeachers(getTeachers(madrasahId));
      setHomerooms(getHomeroomAssignments(madrasahId));
      setAssignments(getTeacherAssignments(madrasahId));
    }
  }, [isOpen, madrasahId]);

  // Shortcut ESC to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Wali kelas map by normalized kelas key -> nama wali
  const waliByKelasMap = useMemo(() => {
    const map = new Map<string, string>();
    homerooms.forEach((h) => {
      map.set(normalizeKelasKey(h.kelas), h.wali_guru_nama);
    });
    return map;
  }, [homerooms]);

  // Wali kelas map by wali_guru_id -> daftar kelas (mendukung multi-kelas & perubahan nama)
  const kelasByGuruIdMap = useMemo(() => {
    const map = new Map<string, string[]>();
    homerooms.forEach((h) => {
      if (!h.wali_guru_id) return;
      const list = map.get(h.wali_guru_id) || [];
      list.push(h.kelas);
      map.set(h.wali_guru_id, list);
    });
    return map;
  }, [homerooms]);

  // Guru teaching map by guru_id
  const teachingMap = useMemo(() => {
    const map = new Map<string, { mapel: string; kelas: string }[]>();
    assignments.forEach((a) => {
      const list = map.get(a.guru_id) || [];
      list.push({ mapel: a.nama_mapel, kelas: a.kelas });
      map.set(a.guru_id, list);
    });
    return map;
  }, [assignments]);

  // Filtered Siswa (full match count + capped render list)
  const matchedSiswa = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allSiswa;
    return allSiswa.filter(
      (s) =>
        s.nama_siswa.toLowerCase().includes(q) ||
        s.nis.toLowerCase().includes(q) ||
        (s.nisn && s.nisn.toLowerCase().includes(q)) ||
        s.kelas.toLowerCase().includes(q) ||
        (s.nama_ortu && s.nama_ortu.toLowerCase().includes(q))
    );
  }, [allSiswa, query]);

  const displayedSiswa = useMemo(() => {
    const limit = query.trim() ? SEARCH_DISPLAY_LIMIT : DEFAULT_PREVIEW_LIMIT;
    return matchedSiswa.slice(0, limit);
  }, [matchedSiswa, query]);

  // Filtered Guru (full match count + capped render list)
  const matchedGuru = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allTeachers;
    return allTeachers.filter(
      (t) =>
        t.nama_user.toLowerCase().includes(q) ||
        (t.nip && t.nip.toLowerCase().includes(q)) ||
        t.username.toLowerCase().includes(q) ||
        (t.email && t.email.toLowerCase().includes(q)) ||
        (t.no_wa && t.no_wa.toLowerCase().includes(q))
    );
  }, [allTeachers, query]);

  const displayedGuru = useMemo(() => {
    const limit = query.trim() ? SEARCH_DISPLAY_LIMIT : DEFAULT_PREVIEW_LIMIT;
    return matchedGuru.slice(0, limit);
  }, [matchedGuru, query]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in no-print">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-in zoom-in-95">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-800 shadow-xs">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-slate-900 uppercase tracking-tight">
                Pencarian Cepat Siswa &amp; Guru
              </h3>
              <p className="text-xs font-medium text-slate-500">
                {schoolName} &bull; Database Terintegrasi
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-slate-800 transition"
            title="Tutup (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Input Bar */}
        <div className="p-4 bg-white border-b border-slate-200 space-y-3">
          <div className="relative">
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik nama siswa, NIS/NISN, kelas, orang tua, atau nama/NIP/username guru..."
              className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 bg-slate-50 font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 focus:bg-white shadow-xs transition"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3.5 top-3 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className={`px-3 py-1 rounded-lg border font-semibold text-xs transition ${
                  activeTab === "all"
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("siswa")}
                className={`px-3 py-1 rounded-lg border font-semibold text-xs transition flex items-center gap-1 ${
                  activeTab === "siswa"
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Siswa ({matchedSiswa.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("guru")}
                className={`px-3 py-1 rounded-lg border font-semibold text-xs transition flex items-center gap-1 ${
                  activeTab === "guru"
                    ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <UserIcon className="w-3.5 h-3.5" />
                Guru ({matchedGuru.length})
              </button>
            </div>

            <span className="text-[10px] text-slate-500 font-bold hidden sm:inline">
              Tekan{" "}
              <kbd className="px-1.5 py-0.5 bg-slate-100 border border-slate-300 rounded text-[9px]">
                ESC
              </kbd>{" "}
              untuk keluar
            </span>
          </div>
        </div>

        {/* Search Results Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 max-h-[60vh] bg-slate-50/50">
          {/* SEKSI SISWA */}
          {(activeTab === "all" || activeTab === "siswa") && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800 uppercase tracking-wider pb-1.5 border-b border-slate-200">
                <span className="flex items-center gap-1.5 text-emerald-800">
                  <GraduationCap className="w-4 h-4" />
                  Peserta Didik / Siswa
                </span>
                <span className="text-[11px] text-slate-500 normal-case font-medium">
                  Menampilkan <strong>{displayedSiswa.length}</strong> dari{" "}
                  <strong>{matchedSiswa.length}</strong> siswa
                  {query.trim() ? ` cocok` : ` terdaftar`}
                </span>
              </div>

              {displayedSiswa.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-2">
                  Tidak ada data siswa yang cocok dengan &quot;{query}&quot;
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {displayedSiswa.map((siswa) => {
                    const wali = waliByKelasMap.get(normalizeKelasKey(siswa.kelas));

                    return (
                      <div
                        key={siswa.id || siswa.nis}
                        className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs hover:border-emerald-300 hover:shadow-sm transition flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h5 className="font-bold text-xs text-slate-900 uppercase truncate">
                                {siswa.nama_siswa}
                              </h5>
                              <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono mt-0.5">
                                <span>NIS: {siswa.nis}</span>
                                {siswa.nisn && <span>• NISN: {siswa.nisn}</span>}
                              </div>
                            </div>
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex-shrink-0">
                              {siswa.kelas}
                            </span>
                          </div>

                          <div className="mt-2 pt-2 border-t border-dashed border-slate-200 flex items-center justify-between text-[10px] gap-2">
                            <span className="text-slate-600 font-semibold">
                              JK: {siswa.jenis_kelamin === "P" ? "Perempuan" : "Laki-laki"}
                            </span>
                            {wali && (
                              <span className="text-slate-600 truncate max-w-[180px]">
                                Wali: <strong className="text-slate-900">{wali}</strong>
                              </span>
                            )}
                          </div>
                        </div>

                        {(onOpenRapor || onOpenLegger) && (
                          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center gap-1.5">
                            {onOpenRapor && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenRapor(siswa.kelas, siswa.nis);
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold transition"
                              >
                                <Printer className="w-3 h-3" />
                                <span>Pratinjau Rapor</span>
                              </button>
                            )}
                            {onOpenLegger && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenLegger(siswa.kelas);
                                }}
                                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold transition"
                              >
                                <BarChart3 className="w-3 h-3 text-emerald-600" />
                                <span>Buka Legger</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SEKSI GURU */}
          {(activeTab === "all" || activeTab === "guru") && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-800 uppercase tracking-wider pb-1.5 border-b border-slate-200">
                <span className="flex items-center gap-1.5 text-emerald-800">
                  <UserIcon className="w-4 h-4" />
                  Tenaga Pendidik / Guru
                </span>
                <span className="text-[11px] text-slate-500 normal-case font-medium">
                  Menampilkan <strong>{displayedGuru.length}</strong> dari{" "}
                  <strong>{matchedGuru.length}</strong> guru
                  {query.trim() ? ` cocok` : ` terdaftar`}
                </span>
              </div>

              {displayedGuru.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-2">
                  Tidak ada data guru yang cocok dengan &quot;{query}&quot;
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {displayedGuru.map((guru) => {
                    const tList = teachingMap.get(guru.id) || [];
                    const waliClasses = kelasByGuruIdMap.get(guru.id) || [];
                    const isWali = waliClasses.length > 0;

                    return (
                      <div
                        key={guru.id}
                        className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs hover:border-emerald-300 hover:shadow-sm transition"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h5 className="font-bold text-xs text-slate-900 uppercase truncate">
                              {guru.nama_user}
                            </h5>
                            <p className="text-[10px] text-slate-500 font-mono">
                              NIP/NIK: {guru.nip || "-"}
                            </p>
                          </div>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[9px] font-bold flex-shrink-0">
                            {guru.jenis_kelamin === "P" ? "Ibu Guru" : "Bapak Guru"}
                          </span>
                        </div>

                        <div className="mt-2 pt-2 border-t border-dashed border-slate-200 flex flex-wrap items-center gap-1 text-[10px]">
                          <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 rounded px-1.5 py-0.5 font-bold font-mono">
                            @{guru.username}
                          </span>
                          {isWali && (
                            <span className="bg-amber-100 text-amber-900 border border-amber-300 rounded px-1.5 py-0.5 font-bold flex items-center gap-0.5">
                              <UserCheck className="w-2.5 h-2.5" />
                              Wali: {waliClasses.join(", ")}
                            </span>
                          )}
                          {tList.length > 0 ? (
                            <span
                              className="text-slate-600 font-semibold truncate max-w-[200px]"
                              title={tList.map((t) => `${t.mapel} (${t.kelas})`).join(", ")}
                            >
                              • {tList.length} Mapel diampu
                            </span>
                          ) : (
                            <span className="text-slate-400 italic">Belum ada plotting mapel</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-600">
          <span>
            Total Terdaftar: <strong>{allSiswa.length} Siswa</strong> •{" "}
            <strong>{allTeachers.length} Guru</strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary px-4 py-1.5 text-xs"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
