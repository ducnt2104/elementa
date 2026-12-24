// src/components/OnboardingModal.tsx
import React, { useState } from 'react';
import { sound } from '../audio/soundEngine';
import {
  Sparkles,
  Layers,
  Sword,
  Clock,
  Palette,
  X,
  ChevronRight,
  ChevronLeft,
  CheckCircle2
} from 'lucide-react';

interface OnboardingModalProps {
  onClose: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ onClose }) => {
  const [currentStep, setCurrentStep] = useState(0);

  const steps = [
    {
      title: '1. Thẻ Nguyên Tố',
      icon: <Sparkles className="w-8 h-8 text-cyan-ion" />,
      content:
        '118 nguyên tố với chỉ số sức mạnh gắn liền tính chất hóa học thật. Mỗi nhóm nguyên tố mang vai trò chiến thuật riêng.',
      tip: 'Kiềm IA đánh nổ mạnh • Halogen VIIA ăn mòn • Khí hiếm VIIIA tạo khiên trơ.'
    },
    {
      title: '2. Xây Bộ Bài',
      icon: <Layers className="w-8 h-8 text-copper" />,
      content:
        'Phối hợp Nguyên Tố, Phép Môi Trường và Bẫy Phản Công trong bộ bài để mở chuỗi combo tối đa.',
      tip: 'Luôn mang theo thẻ môi trường (H₂O, O₂, Nhiệt độ) để kích hoạt phản ứng chủ lực.'
    },
    {
      title: '3. Phản Ứng Thật',
      icon: <Sword className="w-8 h-8 text-coral-reaction" />,
      content:
        'Kết hợp đúng chất tham gia và điều kiện trên sân (vd: 2Na + 2H₂O → 2NaOH + H₂↑) để gây sát thương đột biến.',
      tip: 'Phản ứng sai bản chất sẽ không xảy ra — để ý dãy hoạt động kim loại!'
    },
    {
      title: '4. Đấu Trường MOBA',
      icon: <Clock className="w-8 h-8 text-lime-mineral" />,
      content:
        'Điều khiển tướng nguyên tố trên chiến trường thời gian thực 3v3 / 5v5, phá trụ và phối hợp chiêu thức tạo phản ứng diện rộng.',
      tip: 'Tận dụng dòng sông H₂O và bụi cỏ để kích hoạt hiệu ứng địa hình bất ngờ.'
    },
    {
      title: '5. Xưởng Sáng Tạo',
      icon: <Palette className="w-8 h-8 text-cyan-ion" />,
      content:
        'Tự vẽ biểu tượng và thiết kế kỹ năng nguyên tố mới. Chỉ số được kiểm duyệt và cân bằng tự động trước khi vào trận.',
      tip: 'Mô tả đúng tính chất hóa học sẽ mở khóa chỉ số mạnh và hiệu ứng chuẩn.'
    }
  ];

  const handleNext = () => {
    sound.playUiClick();
    if (currentStep < steps.length - 1) {
      setCurrentStep(s => s + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    sound.playUiClick();
    if (currentStep > 0) {
      setCurrentStep(s => s - 1);
    }
  };

  const active = steps[currentStep];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-obsidian/85 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-xl bg-gradient-to-b from-navy to-obsidian border border-navy-light rounded-2xl p-6 shadow-2xl space-y-6">
        {/* Close Button */}
        <button
          onClick={() => {
            sound.playUiClick();
            onClose();
          }}
          className="absolute top-4 right-4 p-1.5 rounded-lg bg-navy-light/60 hover:bg-navy-light text-ivory transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Step Progress Dots */}
        <div className="flex items-center justify-center gap-2">
          {steps.map((_, idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-all ${
                idx === currentStep ? 'w-8 bg-cyan-ion' : 'w-2 bg-navy-light'
              }`}
            />
          ))}
        </div>

        {/* Card Content */}
        <div className="text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-obsidian border border-navy-light flex items-center justify-center mx-auto shadow-lg shadow-cyan-ion/10">
            {active.icon}
          </div>

          <h3 className="font-serif text-xl font-bold text-ivory">
            {active.title}
          </h3>

          <p className="text-xs sm:text-sm text-ivory-muted leading-relaxed max-w-md mx-auto">
            {active.content}
          </p>

          <div className="p-3 rounded-xl bg-navy-light/40 border border-copper/30 text-xs text-copper text-left font-mono">
            <strong>Mẹo chiến thuật: </strong>
            {active.tip}
          </div>
        </div>

        {/* Navigation Buttons */}
        <div className="flex items-center justify-between border-t border-navy-light/40 pt-4">
          <button
            disabled={currentStep === 0}
            onClick={handlePrev}
            className="flex items-center gap-1 px-4 py-2 rounded-xl bg-navy-light/60 hover:bg-navy-light text-ivory text-xs font-semibold disabled:opacity-30 disabled:pointer-events-none transition-all"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Quay Lại</span>
          </button>

          <button
            onClick={() => {
              sound.playUiClick();
              onClose();
            }}
            className="text-xs text-ivory-muted hover:text-ivory transition-colors"
          >
            Bỏ qua hướng dẫn
          </button>

          <button
            onClick={handleNext}
            className="flex items-center gap-1 px-5 py-2 rounded-xl bg-cyan-ion text-obsidian text-xs font-bold transition-all hover:scale-105"
          >
            <span>{currentStep === steps.length - 1 ? 'Bắt Đầu Ngay' : 'Tiếp Theo'}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
