// src/components/OnboardingModal.tsx
// Compact 3-Step New Player Onboarding Modal (P2)
// Rendered via Portal with high-contrast dark surface & backdrop blur; never repeats once dismissed.

import React, { useState } from 'react';
import { sound } from '../audio/soundEngine';
import { ModalPortal } from './ui/ModalPortal';
import {
  Swords,
  FlaskConical,
  Coins,
  X,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

export interface OnboardingModalProps {
  isOpen: boolean;
  onComplete: () => void;
  onSkip?: () => void;
}

const ONBOARDING_STEPS = [
  {
    badge: 'Bước 1 / 3',
    title: 'Chọn Chế Độ TCG hoặc MOBA',
    icon: <Swords className="w-8 h-8 text-cyan-300" />,
    description:
      'Vào Sảnh Chiến Đấu (/play) để chọn Đấu Bài TCG (đánh theo lượt 4000 LP, hồi Năng Lượng Mol tự động) hoặc Đấu Trường MOBA (thực chiến 3 phút 60FPS).',
    tip: 'Bấm nút "Vào Trận Nhanh" ngay tại sảnh để bắt đầu chỉ trong 1 chạm.',
  },
  {
    badge: 'Bước 2 / 3',
    title: 'Kích Hoạt Phản Ứng Hóa Học Tạo Combo',
    icon: <FlaskConical className="w-8 h-8 text-amber-300" />,
    description:
      'Kết hợp 2 nguyên tố tương tác (như Na + Cl → NaCl tăng giáp, H + O → H₂O hồi máu, C + O → CO₂ thiêu đốt, Axit + Bazơ xuyên giáp) để tạo sát thương đột biến.',
    tip: 'Thẻ có thể phản ứng sẽ tự phát sáng kèm nút "Kích Hoạt Phản Ứng" — không cần học thuộc công thức.',
  },
  {
    badge: 'Bước 3 / 3',
    title: 'Hệ Thống Tiền Tệ Thống Nhất: ELC & ATM',
    icon: <Coins className="w-8 h-8 text-emerald-300" />,
    description:
      'ELC là tiền phổ thông kiếm dồi dào mỗi trận để mua Gói Bài (150 ELC), Thẻ Lẻ & mở Tướng. ATM là tinh thể cao cấp quý gấp 10 lần (1 ATM ≈ 10 ELC) dùng Chế Tạo Thẻ chỉ định, mua thẻ UR/SEC và Ngoại Trang.',
    tip: 'Bạn luôn có thể nhấn "?" để xem bảng Phím Tắt hoặc mở lại hướng dẫn này bất kỳ lúc nào.',
  },
] as const;

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onComplete,
  onSkip,
}) => {
  const [stepIndex, setStepIndex] = useState<number>(0);

  const dismiss = () => {
    sound.playUiClick();
    setStepIndex(0);
    if (onSkip) {
      onSkip();
    } else {
      onComplete();
    }
  };

  const handleNext = () => {
    sound.playUiClick();
    if (stepIndex < ONBOARDING_STEPS.length - 1) {
      setStepIndex((s) => s + 1);
    } else {
      setStepIndex(0);
      onComplete();
    }
  };

  const handlePrev = () => {
    sound.playUiClick();
    if (stepIndex > 0) {
      setStepIndex((s) => s - 1);
    }
  };

  const active = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0];
  const isLast = stepIndex === ONBOARDING_STEPS.length - 1;

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={dismiss}
      ariaLabel="Hướng dẫn tân thủ ELEMENTA"
      maxWidthClass="max-w-xl"
      zIndexClass="z-[70]"
    >
      <div className="p-6 sm:p-8 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6 text-cyan-300" />
            </div>
            <div>
              <span className="inline-block text-sm font-mono font-bold uppercase tracking-wider text-cyan-300">
                Hướng Dẫn Tân Thủ • {active.badge}
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-100 mt-0.5">
                Chào Mừng Đến ELEMENTA
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={dismiss}
            aria-label="Đóng hướng dẫn"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Indicator */}
        <div className="flex items-center justify-center gap-2.5" aria-hidden="true">
          {ONBOARDING_STEPS.map((_, idx) => (
            <div
              key={idx}
              className={`h-2 rounded-full transition-all ${
                idx === stepIndex
                  ? 'w-10 bg-cyan-400'
                  : idx < stepIndex
                    ? 'w-5 bg-emerald-400'
                    : 'w-3 bg-slate-700'
              }`}
            />
          ))}
        </div>

        {/* Step Card Content */}
        <div className="text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-slate-950 border border-slate-700 flex items-center justify-center mx-auto shadow-lg">
            {active.icon}
          </div>

          <h3 className="text-xl sm:text-2xl font-bold text-white">
            {active.title}
          </h3>

          <p className="text-base text-slate-200 leading-relaxed max-w-lg mx-auto">
            {active.description}
          </p>

          <div className="p-4 rounded-xl bg-slate-950/90 border border-cyan-500/35 text-sm sm:text-base text-cyan-200 text-left leading-relaxed">
            <strong className="text-amber-300">Mẹo nhanh: </strong>
            {active.tip}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5">
          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className="min-h-[44px] px-4 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-100 text-base font-semibold inline-flex items-center gap-1.5 transition"
              >
                <ChevronLeft className="w-5 h-5" />
                <span>Quay Lại</span>
              </button>
            )}

            <button
              type="button"
              onClick={dismiss}
              className="min-h-[44px] px-4 rounded-xl border border-slate-700 bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-white text-base font-medium transition"
            >
              Bỏ qua
            </button>
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-110 text-slate-950 text-base font-extrabold inline-flex items-center gap-2 shadow-lg shadow-cyan-500/25 transition"
          >
            {isLast ? (
              <>
                <CheckCircle2 className="w-5 h-5" />
                <span>Bắt Đầu Ngay</span>
              </>
            ) : (
              <>
                <span>Tiếp Theo</span>
                <ChevronRight className="w-5 h-5" />
              </>
            )}
          </button>
        </div>
      </div>
    </ModalPortal>
  );
};
