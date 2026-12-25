// src/components/ui/CurrencyValueGuide.tsx
// Clear Two-Tier Currency Comparison Panel (ELC vs ATM · 1 ATM ≈ 10 ELC)
// Explains the sharp difference in rarity, value, earning sources, and purchasing power.

import React, { useState } from 'react';
import { CURRENCY_METADATA } from '../../domain/currencySystem';
import { Atom, ChevronDown, ChevronUp, Coins, Scale } from 'lucide-react';

export interface CurrencyValueGuideProps {
  elcBalance: number;
  atmBalance: number;
  defaultExpanded?: boolean;
}

export const CurrencyValueGuide: React.FC<CurrencyValueGuideProps> = ({
  elcBalance,
  atmBalance,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const elcMeta = CURRENCY_METADATA.ELC;
  const atmMeta = CURRENCY_METADATA.ATM;

  return (
    <section
      aria-label="Hệ thống tiền tệ thống nhất ELC và ATM"
      data-testid="currency-value-guide"
      className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4 sm:p-5 space-y-4 shadow-lg"
    >
      {/* Always-Visible Compact Summary Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* ELC Capsule */}
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-400/45">
            <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-base font-black text-amber-300 tabular-nums">
                  {Math.max(0, Math.floor(elcBalance)).toLocaleString('vi-VN')} ELC
                </span>
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 text-xs font-bold">
                  Phổ Thông
                </span>
              </div>
              <div className="text-xs text-slate-300">
                Mua Gói Bài (150 ELC), Thẻ Lẻ &amp; Mở Tướng
              </div>
            </div>
          </div>

          {/* Explicit 10:1 Value Ratio Pill */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-950 border border-cyan-400/45 text-xs font-mono font-extrabold text-cyan-200">
            <Scale className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>1 ATM ≈ 10 ELC</span>
          </div>

          {/* ATM Capsule */}
          <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-cyan-500/10 border border-cyan-400/45">
            <div className="w-9 h-9 rounded-lg bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
              <Atom className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-base font-black text-cyan-300 tabular-nums">
                  {Math.max(0, Math.floor(atmBalance)).toLocaleString('vi-VN')} ATM
                </span>
                <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-xs font-bold">
                  Cao Cấp ×10
                </span>
              </div>
              <div className="text-xs text-slate-300">
                Chế Tạo Thẻ, Thẻ UR/SEC &amp; Ngoại Trang Độc Quyền
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-950 hover:border-cyan-400/50 text-slate-200 text-sm font-bold inline-flex items-center justify-center gap-1.5 transition shrink-0"
        >
          <span>{expanded ? 'Thu gọn bảng giá trị' : 'Xem chi tiết ELC vs ATM'}</span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* Detailed Side-by-Side Value Breakdown */}
      {expanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-800 animate-fadeIn">
          {/* ELC Detail */}
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/15 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Coins className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-extrabold text-amber-200">{elcMeta.nameVi}</h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 font-mono text-xs font-bold">
                {elcMeta.valueBadgeVi}
              </span>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">{elcMeta.descriptionVi}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-bold text-emerald-300 uppercase tracking-wide">Nguồn Kiếm</div>
                <ul className="space-y-1 text-slate-300 list-disc pl-4">
                  {elcMeta.earnSourcesVi.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1">
                <div className="font-bold text-amber-300 uppercase tracking-wide">Công Dụng</div>
                <ul className="space-y-1 text-slate-300 list-disc pl-4">
                  {elcMeta.spendUsesVi.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* ATM Detail */}
          <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/15 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Atom className="w-5 h-5 text-cyan-300" />
                <h3 className="text-base font-extrabold text-cyan-200">{atmMeta.nameVi}</h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 font-mono text-xs font-bold">
                {atmMeta.valueBadgeVi}
              </span>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">{atmMeta.descriptionVi}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <div className="font-bold text-emerald-300 uppercase tracking-wide">Nguồn Kiếm</div>
                <ul className="space-y-1 text-slate-300 list-disc pl-4">
                  {atmMeta.earnSourcesVi.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1">
                <div className="font-bold text-cyan-300 uppercase tracking-wide">Công Dụng Cao Cấp</div>
                <ul className="space-y-1 text-slate-300 list-disc pl-4">
                  {atmMeta.spendUsesVi.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
