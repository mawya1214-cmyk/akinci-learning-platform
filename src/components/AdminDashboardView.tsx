import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, orderBy, query, Timestamp } from 'firebase/firestore';
import {
  Award,
  BarChart3,
  Download,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { ADMIN_EMAIL, SUDAN_STATES } from '../config/admin';
import { useFirebase } from '../contexts/FirebaseContext';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { UserProfileRecord } from '../types/curriculum';

function formatCreatedAt(val: unknown): string {
  if (!val) return '—';
  if (val instanceof Timestamp) {
    return val.toDate().toLocaleDateString('ar-SD', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const secs = (val as { seconds: number }).seconds;
    return new Date(secs * 1000).toLocaleDateString('ar-SD', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  return '—';
}

function escapeCsvCell(value: string | number | boolean): string {
  const s = String(value ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export const AdminDashboardView: React.FC = () => {
  const { user, isAdminUser, openAuthModal } = useFirebase();

  const [records, setRecords] = useState<UserProfileRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PASSED' | 'TRAINING'>('ALL');

  const fetchAdminUsers = useCallback(async () => {
    if (!isAdminUser) return;
    setLoading(true);
    const path = 'users';
    try {
      const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(500));
      const snap = await getDocs(q);
      const list: UserProfileRecord[] = [];
      snap.forEach((d) => {
        list.push(d.data() as UserProfileRecord);
      });
      setRecords(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    } finally {
      setLoading(false);
    }
  }, [isAdminUser]);

  useEffect(() => {
    if (isAdminUser) {
      void fetchAdminUsers();
    }
  }, [isAdminUser, fetchAdminUsers]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return records.filter((r) => {
      if (stateFilter !== 'ALL' && r.state !== stateFilter) return false;
      if (statusFilter === 'PASSED' && !r.passedCertificate) return false;
      if (statusFilter === 'TRAINING' && r.passedCertificate) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.organization.toLowerCase().includes(q) ||
        r.contact.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (r.certificateId || '').toLowerCase().includes(q)
      );
    });
  }, [records, searchTerm, stateFilter, statusFilter]);

  const kpis = useMemo(() => {
    const total = records.length;
    const passed = records.filter((r) => r.passedCertificate).length;
    const avgScore =
      total > 0
        ? Math.round(records.reduce((acc, r) => acc + (r.overallScore ?? 0), 0) / total)
        : 0;
    const passRate = total > 0 ? Math.round((passed / total) * 100) : 0;

    // Group by Sudanese state for bar chart
    const stateMap = new Map<string, { total: number; passed: number }>();
    records.forEach((r) => {
      const st = r.state || 'غير محدد';
      const cur = stateMap.get(st) ?? { total: 0, passed: 0 };
      cur.total += 1;
      if (r.passedCertificate) cur.passed += 1;
      stateMap.set(st, cur);
    });
    const byState = Array.from(stateMap.entries())
      .map(([state, counts]) => ({ state, ...counts }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);

    const maxStateTotal = Math.max(1, ...byState.map((s) => s.total));

    return { total, passed, avgScore, passRate, byState, maxStateTotal };
  }, [records]);

  const handleExportCsv = () => {
    const headers = [
      'الاسم الكامل',
      'الولاية',
      'الجهة / المهنة',
      'التواصل',
      'البريد الإلكتروني',
      'النسبة الكلية %',
      'الحالة',
      'رقم الشهادة',
      'تاريخ التسجيل',
    ];
    const rows = filtered.map((r) => [
      escapeCsvCell(r.fullName),
      escapeCsvCell(r.state),
      escapeCsvCell(r.organization),
      escapeCsvCell(r.contact),
      escapeCsvCell(r.email),
      escapeCsvCell(r.overallScore ?? 0),
      escapeCsvCell(r.passedCertificate ? 'مجتاز بشهادة' : 'قيد التدريب'),
      escapeCsvCell(r.certificateId || '—'),
      escapeCsvCell(formatCreatedAt(r.createdAt)),
    ]);

    const csvContent =
      '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `تقرير-المسجلين-SYEA-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  if (!isAdminUser) {
    return (
      <section className="mx-auto max-w-[640px] px-4 py-12">
        <div className="rounded-2xl border border-red-800/60 bg-[#131C29] p-6 sm:p-8 text-center space-y-4">
          <Lock className="mx-auto h-10 w-10 text-red-400" />
          <h1 className="font-display text-xl font-extrabold text-white">
            لوحة إدارة الهيئة — دخول مقيّد للمشرف فقط
          </h1>
          <p className="text-xs leading-relaxed text-slate-300">
            هذه اللوحة مخصصة لقراءة بيانات المسجلين والشهادات عبر حساب المشرف المعتمد فقط (
            <span className="font-mono-tech text-slate-200">{ADMIN_EMAIL}</span>) مع توثيق البريد
            الإلكتروني.
          </p>
          {!user ? (
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="rounded-xl bg-[#007229] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#008b3d] cursor-pointer"
            >
              تسجيل الدخول بحساب المشرف
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-lg border border-amber-700/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>الحساب الحالي ({user.email}) لا يملك صلاحية المشرف.</span>
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="text-xs font-bold text-amber-300">
            لوحة المتابعة والإحصاء (قراءة فقط) — الهيئة السودانية لتمكين الشباب
          </div>
          <h1 className="mt-1 font-display text-2xl font-extrabold text-white">
            إدارة المتدربين والشهادات الصادرة
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void fetchAdminUsers()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث البيانات</span>
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#007229] px-4 py-2 text-xs font-bold text-white hover:bg-[#008b3d] disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>تصدير CSV ({filtered.length})</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>إجمالي المسجلين</span>
            <Users className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-white tabular-nums">
            {kpis.total}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>المجتازون بشهادة</span>
            <Award className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-emerald-400 tabular-nums">
            {kpis.passed}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
          <div className="text-xs text-slate-400">نسبة الاجتياز</div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-amber-300 tabular-nums">
            {kpis.passRate}%
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4">
          <div className="text-xs text-slate-400">متوسط النسبة الكلية</div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-sky-300 tabular-nums">
            {kpis.avgScore}%
          </div>
        </div>
      </div>

      {/* Simple Bar Chart: Registrations & Pass Counts by State */}
      <div className="rounded-xl border border-slate-800 bg-[#131C29] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="inline-flex items-center gap-2 font-display text-sm font-bold text-white">
            <BarChart3 className="h-4 w-4 text-emerald-400" />
            <span>توزيع التسجيلات والشهادات حسب الولاية</span>
          </h2>
          <div className="flex items-center gap-4 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
              <span>مسجلون</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              <span>مجتازون بشهادة</span>
            </span>
          </div>
        </div>

        {kpis.byState.length === 0 ? (
          <p className="text-xs text-slate-400">لا توجد تسجيلات مسجلة بعد.</p>
        ) : (
          <div className="space-y-2.5">
            {kpis.byState.map((row) => {
              const totalW = Math.round((row.total / kpis.maxStateTotal) * 100);
              const passW = Math.round((row.passed / kpis.maxStateTotal) * 100);
              return (
                <div key={row.state} className="grid grid-cols-12 items-center gap-3 text-xs">
                  <div className="col-span-4 sm:col-span-3 truncate text-slate-200 font-medium">
                    {row.state}
                  </div>
                  <div className="col-span-6 sm:col-span-7 space-y-1">
                    <div className="h-2.5 w-full rounded bg-[#0B111A] overflow-hidden">
                      <div
                        className="h-full rounded bg-sky-500"
                        style={{ width: `${Math.max(4, totalW)}%` }}
                      />
                    </div>
                    <div className="h-2 w-full rounded bg-[#0B111A] overflow-hidden">
                      <div
                        className="h-full rounded bg-emerald-500"
                        style={{ width: `${row.passed > 0 ? Math.max(4, passW) : 0}%` }}
                      />
                    </div>
                  </div>
                  <div className="col-span-2 text-left font-mono-tech text-[11px] text-slate-300 tabular-nums">
                    {row.passed}/{row.total}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Search, Filters & Table */}
      <div className="rounded-xl border border-slate-800 bg-[#131C29] p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
          <div className="sm:col-span-6 relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ابحث بالاسم، الجهة، البريد، أو رقم الشهادة..."
              className="w-full rounded-lg border border-slate-700 bg-[#0B111A] py-2 pr-9 pl-3 text-white placeholder:text-slate-500 focus:border-[#008B3D] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-2 text-white focus:border-[#008B3D] focus:outline-none"
            >
              <option value="ALL">جميع الولايات</option>
              {SUDAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'PASSED' | 'TRAINING')}
              className="w-full rounded-lg border border-slate-700 bg-[#0B111A] px-3 py-2 text-white focus:border-[#008B3D] focus:outline-none"
            >
              <option value="ALL">كل الحالات</option>
              <option value="PASSED">مجتازون بشهادة</option>
              <option value="TRAINING">قيد التدريب</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 px-3 font-semibold">الاسم الكامل</th>
                <th className="py-2.5 px-3 font-semibold">الولاية</th>
                <th className="py-2.5 px-3 font-semibold">الجهة / المهنة</th>
                <th className="py-2.5 px-3 font-semibold">التواصل / البريد</th>
                <th className="py-2.5 px-3 font-semibold">النسبة</th>
                <th className="py-2.5 px-3 font-semibold">الشهادة</th>
                <th className="py-2.5 px-3 font-semibold">التاريخ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    لا توجد نتائج مطابقة لمعايير البحث الحالية.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.uid} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-semibold text-white whitespace-nowrap">
                      {r.fullName}
                    </td>
                    <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">{r.state}</td>
                    <td className="py-2.5 px-3 text-slate-300">{r.organization}</td>
                    <td className="py-2.5 px-3 text-slate-400 font-mono-tech text-[11px]">
                      {r.contact || r.email}
                    </td>
                    <td className="py-2.5 px-3 font-mono-tech text-sky-300 tabular-nums">
                      {r.overallScore ?? 0}%
                    </td>
                    <td className="py-2.5 px-3 font-mono-tech whitespace-nowrap">
                      {r.certificateId ? (
                        <span className="rounded bg-emerald-950/60 border border-emerald-700/60 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                          {r.certificateId}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-500">قيد التدريب</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">
                      {formatCreatedAt(r.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
