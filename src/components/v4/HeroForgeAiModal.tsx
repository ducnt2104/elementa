import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Atom,
  CheckCircle2,
  Cpu,
  Flame,
  Play,
  Shield,
  Sparkles,
  Swords,
  Wand2,
  X,
} from 'lucide-react';
import { rustApiClient, RustApiError } from '../../services/rustApiClient';
import {
  HeroForgeBlueprint,
  HeroForgeValidationResult,
  HeroRole,
  wasmBridge,
} from '../../services/wasmBridge';
import { soundManagerV4 } from '../../vfx/soundManagerV4';

export interface HeroForgeAiModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPlayForgedHero?: (hero: unknown) => void;
}

interface ForgedHeroPreview {
  blueprint: HeroForgeBlueprint;
  passive_vi: string;
  skills: Array<{
    key: 'Q' | 'W' | 'E' | 'R';
    name_vi: string;
    detail: string;
    cooldown_secs: number;
    damage?: number;
  }>;
  source: 'ai' | 'template';
  modelLabel: string;
  powerBudget: number;
}

const ELEMENT_PRESETS: Array<{ symbol: string; name: string; defaultRole: HeroRole }> = [
  { symbol: 'Na', name: 'Natri', defaultRole: 'Fighter' },
  { symbol: 'Fe', name: 'Sắt', defaultRole: 'Tank' },
  { symbol: 'U', name: 'Urani', defaultRole: 'Mage' },
  { symbol: 'Pt', name: 'Bạch Kim', defaultRole: 'Support' },
  { symbol: 'Cl', name: 'Clo', defaultRole: 'Assassin' },
  { symbol: 'Ag', name: 'Bạc', defaultRole: 'Marksman' },
  { symbol: 'He', name: 'Heli', defaultRole: 'Support' },
  { symbol: 'Al', name: 'Nhôm', defaultRole: 'Fighter' },
];

const ROLE_OPTIONS: Array<{ value: HeroRole; label: string }> = [
  { value: 'Fighter', label: 'Đấu Sĩ' },
  { value: 'Mage', label: 'Pháp Sư' },
  { value: 'Tank', label: 'Đỡ Đòn' },
  { value: 'Assassin', label: 'Sát Thủ' },
  { value: 'Marksman', label: 'Xạ Thủ' },
  { value: 'Support', label: 'Hỗ Trợ' },
];

const QUICK_PROMPTS = [
  'Đấu sĩ Natri bùng nổ thủy phân, lao vào gây sóng xung kích',
  'Pháp sư Urani gây sát thương chuẩn phân hạch tầm xa',
  'Đỡ đòn Sắt giáp hợp kim phản sát thương nhiệt nhôm',
];

const LOCAL_CHEMISTRY_TEMPLATES: Array<{
  id: string;
  label: string;
  blueprint: HeroForgeBlueprint;
  passive_vi: string;
  wName: string;
  wDetail: string;
  eName: string;
  eDetail: string;
  qName: string;
  rName: string;
}> = [
  {
    id: 'tpl_na_hydro',
    label: 'Na • Chiến Binh Thủy Phân',
    blueprint: {
      name: 'Natri Xung Kích',
      element_symbol: 'Na',
      role: 'Fighter',
      max_hp: 660,
      max_mana: 320,
      attack_damage: 62,
      ability_power: 20,
      armor: 32,
      magic_resist: 28,
      move_speed: 345,
      attack_range: 150,
      skill_q_damage: 95,
      skill_q_cooldown: 6,
      skill_r_damage: 240,
      skill_r_cooldown: 65,
      lore: 'Kim loại kiềm nhóm IA kích nổ ngay khi chạm nước, tạo sóng đẩy lùi và khí H2 cháy lan.',
    },
    passive_vi: 'Kiềm Hoạt Hóa: Đòn đánh thường lên mục tiêu Ẩm Ướt gây thêm sát thương nổ lan.',
    qName: 'Thủy Phân Bùng Nổ',
    wName: 'Lướt Sóng Kiềm',
    wDetail: 'Lướt nhanh qua mục tiêu, để lại vệt NaOH làm chậm 25%.',
    eName: 'Bọc Màng Oxit',
    eDetail: 'Nhận khiên hấp thụ sát thương trong 2.5 giây.',
    rName: 'Đại Nổ 2Na + 2H₂O',
  },
  {
    id: 'tpl_fe_bastion',
    label: 'Fe • Pháo Đài Hợp Kim',
    blueprint: {
      name: 'Thiết Giáp Hợp Kim',
      element_symbol: 'Fe',
      role: 'Tank',
      max_hp: 840,
      max_mana: 290,
      attack_damage: 54,
      ability_power: 10,
      armor: 46,
      magic_resist: 40,
      move_speed: 330,
      attack_range: 145,
      skill_q_damage: 70,
      skill_q_cooldown: 6,
      skill_r_damage: 200,
      skill_r_cooldown: 75,
      lore: 'Hợp kim thép tôi cường lực che chắn đồng đội và phản đòn nhiệt nhôm 2500°C.',
    },
    passive_vi: 'Từ Tính Sắt: Chịu đòn giúp cộng dồn giáp hợp kim tối đa +15%.',
    qName: 'Va Đập Quặng Sắt',
    wName: 'Lò Cao Kiên Cố',
    wDetail: 'Giảm 25% sát thương nhận vào và phản lại tia lửa nhiệt.',
    eName: 'Hút Từ Trường',
    eDetail: 'Kéo nhẹ tướng địch trong tầm gần và làm chậm 1.2 giây.',
    rName: 'Hàn Nhiệt Nhôm 2500°C',
  },
  {
    id: 'tpl_u_fission',
    label: 'U • Pháp Sư Phân Hạch',
    blueprint: {
      name: 'Urani Phân Hạch',
      element_symbol: 'U',
      role: 'Mage',
      max_hp: 560,
      max_mana: 440,
      attack_damage: 44,
      ability_power: 54,
      armor: 22,
      magic_resist: 32,
      move_speed: 330,
      attack_range: 520,
      skill_q_damage: 110,
      skill_q_cooldown: 7,
      skill_r_damage: 285,
      skill_r_cooldown: 75,
      lore: 'Phóng hạt neutron kích hoạt phân hạch dây chuyền, gây sát thương chuẩn xuyên mọi lớp giáp.',
    },
    passive_vi: 'Đồng Vị U-235: Kỹ năng trúng đích đánh dấu Bức Xạ, giảm kháng phép mục tiêu.',
    qName: 'Tia Neutron Xuyên',
    wName: 'Vùng Phóng Xạ',
    wDetail: 'Tạo vùng Cherenkov gây sát thương theo giây trong 3 giây.',
    eName: 'Dịch Chuyển Lượng Tử',
    eDetail: 'Lùi nhanh ra sau và nhận lá chắn năng lượng ngắn.',
    rName: 'Chuỗi Phân Hạch 200 MeV',
  },
  {
    id: 'tpl_pt_catalyst',
    label: 'Pt • Xúc Tác Hoàng Kim',
    blueprint: {
      name: 'Bạch Kim Xúc Tác',
      element_symbol: 'Pt',
      role: 'Support',
      max_hp: 620,
      max_mana: 410,
      attack_damage: 46,
      ability_power: 45,
      armor: 30,
      magic_resist: 36,
      move_speed: 335,
      attack_range: 450,
      skill_q_damage: 75,
      skill_q_cooldown: 7,
      skill_r_damage: 190,
      skill_r_cooldown: 70,
      lore: 'Bậc thầy xúc tác miễn ăn mòn, gia tốc phản ứng và bảo hộ đồng đội khỏi khống chế.',
    },
    passive_vi: 'Hạ Năng Lượng Hoạt Hóa: Đồng minh gần cạnh được giảm 10% hồi chiêu.',
    qName: 'Tia Xúc Tác Pt',
    wName: 'Trung Hòa Thanh Tẩy',
    wDetail: 'Giải hiệu ứng bất lợi và hồi máu cho đồng minh chỉ định.',
    eName: 'Màng Trơ Quý Kim',
    eDetail: 'Tạo khiên chống ăn mòn cho bản thân và 1 đồng đội.',
    rName: 'Cộng Hưởng Bạch Kim',
  },
];

function computePowerBudget(bp: HeroForgeBlueprint): number {
  return Math.trunc(
    bp.max_hp / 10 +
      bp.attack_damage * 1.4 +
      bp.ability_power * 1.3 +
      bp.armor * 1.2 +
      bp.magic_resist * 1.1 +
      (bp.move_speed - 300) * 1.5 +
      bp.attack_range / 12 +
      (bp.skill_q_damage / Math.max(1, bp.skill_q_cooldown)) * 3 +
      (bp.skill_r_damage / Math.max(1, bp.skill_r_cooldown)) * 8,
  );
}

function buildPreviewFromBlueprint(
  blueprint: HeroForgeBlueprint,
  source: 'ai' | 'template',
  modelLabel: string,
  customMeta?: {
    passive_vi: string;
    qName: string;
    wName: string;
    wDetail: string;
    eName: string;
    eDetail: string;
    rName: string;
  },
): ForgedHeroPreview {
  const sym = blueprint.element_symbol;
  const passive_vi =
    customMeta?.passive_vi ??
    `Nội tại ${sym}: Đòn đánh tích điện hóa trị, khuếch đại sát thương khi kích hoạt phản ứng.`;

  return {
    blueprint,
    passive_vi,
    skills: [
      {
        key: 'Q',
        name_vi: customMeta?.qName ?? `Xung Kích ${sym}`,
        detail: `Gây ${blueprint.skill_q_damage} sát thương hóa học & gắn ấn nguyên tố ${sym}.`,
        cooldown_secs: blueprint.skill_q_cooldown,
        damage: blueprint.skill_q_damage,
      },
      {
        key: 'W',
        name_vi: customMeta?.wName ?? `Chuyển Pha ${sym}`,
        detail: customMeta?.wDetail ?? 'Tăng tốc di chuyển & cường hóa đòn đánh kế tiếp.',
        cooldown_secs: 10,
      },
      {
        key: 'E',
        name_vi: customMeta?.eName ?? `Lá Chắn Hóa Trị`,
        detail: customMeta?.eDetail ?? 'Tạo lớp bảo vệ giảm sát thương phản ứng trong 2.5 giây.',
        cooldown_secs: 12,
      },
      {
        key: 'R',
        name_vi: customMeta?.rName ?? `Tuyệt Kỹ Phản Ứng ${sym}`,
        detail: `Bùng nổ diện rộng gây ${blueprint.skill_r_damage} sát thương cực đại.`,
        cooldown_secs: blueprint.skill_r_cooldown,
        damage: blueprint.skill_r_damage,
      },
    ],
    source,
    modelLabel,
    powerBudget: computePowerBudget(blueprint),
  };
}

function buildDeterministicTemplateFor(symbol: string, role: HeroRole): ForgedHeroPreview {
  const exact = LOCAL_CHEMISTRY_TEMPLATES.find(
    (t) => t.blueprint.element_symbol.toLowerCase() === symbol.toLowerCase(),
  );
  if (exact) {
    return buildPreviewFromBlueprint(
      { ...exact.blueprint, role },
      'template',
      'Bản Mẫu Hóa Học Chuẩn',
      exact,
    );
  }
  const cleanSym = symbol.trim().slice(0, 3) || 'Na';
  const isRanged = role === 'Mage' || role === 'Marksman' || role === 'Support';
  const bp: HeroForgeBlueprint = {
    name: `Chiến Binh ${cleanSym}`,
    element_symbol: cleanSym,
    role,
    max_hp: role === 'Tank' ? 810 : isRanged ? 580 : 660,
    max_mana: isRanged ? 400 : 310,
    attack_damage: role === 'Marksman' || role === 'Assassin' ? 64 : 52,
    ability_power: role === 'Mage' || role === 'Support' ? 46 : 20,
    armor: role === 'Tank' ? 44 : 28,
    magic_resist: role === 'Tank' ? 38 : 30,
    move_speed: role === 'Assassin' ? 350 : 335,
    attack_range: isRanged ? 480 : 150,
    skill_q_damage: role === 'Mage' ? 100 : 85,
    skill_q_cooldown: 6,
    skill_r_damage: role === 'Mage' ? 255 : 225,
    skill_r_cooldown: 70,
    lore: `Tướng nguyên tố ${cleanSym} cân bằng chuẩn đấu trường MOBA 2.5D.`,
  };
  return buildPreviewFromBlueprint(bp, 'template', 'Bản Mẫu Hóa Học Chuẩn');
}

export const HeroForgeAiModal: React.FC<HeroForgeAiModalProps> = ({
  isOpen,
  onClose,
  onPlayForgedHero,
}) => {
  const [elementSymbol, setElementSymbol] = useState<string>('Na');
  const [role, setRole] = useState<HeroRole>('Fighter');
  const [prompt, setPrompt] = useState<string>(QUICK_PROMPTS[0]);
  const [loading, setLoading] = useState<boolean>(false);
  const [maintenanceNotice, setMaintenanceNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<ForgedHeroPreview>(() =>
    buildPreviewFromBlueprint(
      LOCAL_CHEMISTRY_TEMPLATES[0].blueprint,
      'template',
      'Bản Mẫu Hóa Học Chuẩn',
      LOCAL_CHEMISTRY_TEMPLATES[0],
    ),
  );
  const [validation, setValidation] = useState<HeroForgeValidationResult>({ valid: true });

  // Escape to close
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        soundManagerV4.playSfx('ui_click');
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // Run WASM validator whenever preview blueprint changes
  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    wasmBridge
      .validateHeroForge(preview.blueprint)
      .then((res) => {
        if (alive) setValidation(res);
      })
      .catch(() => {
        if (alive) setValidation({ valid: true });
      });
    return () => {
      alive = false;
    };
  }, [isOpen, preview]);

  const roleLabel = useMemo(
    () => ROLE_OPTIONS.find((r) => r.value === preview.blueprint.role)?.label ?? preview.blueprint.role,
    [preview.blueprint.role],
  );

  if (!isOpen) return null;

  const handleForgeAi = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt || loading) return;

    soundManagerV4.playSfx('ui_click');
    setLoading(true);
    setMaintenanceNotice(null);

    try {
      const res = await rustApiClient.forgeHeroAi(cleanPrompt, elementSymbol, role);
      const check = await wasmBridge.validateHeroForge(res.blueprint);
      setValidation(check);
      setPreview(buildPreviewFromBlueprint(res.blueprint, 'ai', res.model || 'AI Forge'));
      soundManagerV4.playSfx('pack_reveal_legendary');
    } catch (err) {
      const isUnavailable =
        err instanceof RustApiError &&
        (err.status === 503 ||
          err.code === 'HERO_FORGE_UNAVAILABLE' ||
          err.isOffline ||
          err.status === 0);

      if (isUnavailable) {
        setMaintenanceNotice(
          'Xưởng AI tạm bảo trì hoặc ngoại tuyến — đã tự động nạp Bản Mẫu Hóa Học chuẩn để bạn thử ngay.',
        );
      } else {
        setMaintenanceNotice(
          err instanceof Error
            ? `${err.message} — bạn có thể dùng Bản Mẫu Hóa Học bên dưới.`
            : 'Không thể kết nối Xưởng AI — đã chuyển sang Bản Mẫu Hóa Học chuẩn.',
        );
      }

      const fallback = buildDeterministicTemplateFor(elementSymbol, role);
      setPreview(fallback);
      soundManagerV4.playSfx('card_place');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadTemplate = (tpl: (typeof LOCAL_CHEMISTRY_TEMPLATES)[number]) => {
    soundManagerV4.playSfx('card_draw');
    setElementSymbol(tpl.blueprint.element_symbol);
    setRole(tpl.blueprint.role);
    setPreview(buildPreviewFromBlueprint(tpl.blueprint, 'template', 'Bản Mẫu Hóa Học Chuẩn', tpl));
  };

  const handlePlayNow = () => {
    soundManagerV4.playSfx('moba_skill');
    onPlayForgedHero?.({
      ...preview.blueprint,
      passive_vi: preview.passive_vi,
      skills: preview.skills,
      source: preview.source,
      validated: validation.valid,
    });
    onClose();
  };

  const budgetPct = Math.min(100, Math.round((preview.powerBudget / 460) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-obsidian/90 p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Xưởng Rèn Tướng AI"
    >
      <div className="w-full max-w-4xl rounded-2xl border border-cyan-ion/40 bg-navy-dark shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-navy border-b border-navy-light/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-ion/15 border border-cyan-ion/40 flex items-center justify-center shrink-0">
              <Wand2 className="w-4 h-4 text-cyan-ion" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black text-ivory truncate">
                Xưởng Rèn Tướng AI
              </h2>
              <div className="text-[11px] text-ivory-muted truncate">
                Tạo tướng nguyên tố MOBA cân bằng chuẩn
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundManagerV4.playSfx('ui_click');
              onClose();
            }}
            aria-label="Đóng xưởng rèn tướng"
            className="w-9 h-9 rounded-lg border border-navy-light bg-obsidian/70 hover:border-coral-reaction/60 text-ivory-muted hover:text-coral-reaction flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 max-h-[78vh] overflow-y-auto">
          {/* Left: Prompt & Controls */}
          <form onSubmit={handleForgeAi} className="lg:col-span-5 space-y-3.5">
            {/* Element Picker */}
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-ivory flex items-center justify-between">
                <span>Nguyên Tố Lõi</span>
                <span className="font-mono text-cyan-ion">{elementSymbol}</span>
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {ELEMENT_PRESETS.map((el) => {
                  const active = elementSymbol === el.symbol;
                  return (
                    <button
                      key={el.symbol}
                      type="button"
                      onClick={() => {
                        soundManagerV4.playSfx('ui_click');
                        setElementSymbol(el.symbol);
                        setRole(el.defaultRole);
                      }}
                      className={`min-h-[42px] rounded-lg border px-2 py-1 text-center transition-colors ${
                        active
                          ? 'bg-cyan-ion text-obsidian border-cyan-ion font-black'
                          : 'bg-obsidian/80 border-navy-light text-ivory hover:border-cyan-ion/50'
                      }`}
                    >
                      <div className="font-mono font-black text-xs leading-tight">{el.symbol}</div>
                      <div className={`text-[9px] truncate ${active ? 'text-obsidian/80' : 'text-ivory-muted'}`}>
                        {el.name}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Role Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-ivory">Vai Trò Đấu Trường</label>
              <div className="grid grid-cols-3 gap-1.5">
                {ROLE_OPTIONS.map((r) => {
                  const active = role === r.value;
                  return (
                    <button
                      key={r.value}
                      type="button"
                      onClick={() => {
                        soundManagerV4.playSfx('ui_click');
                        setRole(r.value);
                      }}
                      className={`min-h-[38px] rounded-lg border text-xs font-bold transition-colors ${
                        active
                          ? 'bg-amber-400 text-obsidian border-amber-400'
                          : 'bg-obsidian/80 border-navy-light text-ivory-muted hover:text-ivory'
                      }`}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Prompt Input */}
            <div className="space-y-1.5">
              <label htmlFor="hero-forge-prompt" className="text-xs font-extrabold text-ivory">
                Ý Tưởng Bộ Chiêu
              </label>
              <textarea
                id="hero-forge-prompt"
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                maxLength={240}
                placeholder="VD: Đấu sĩ Natri bùng nổ thủy phân..."
                className="w-full rounded-xl bg-obsidian border border-navy-light focus:border-cyan-ion focus:outline-none p-2.5 text-xs sm:text-sm text-ivory placeholder:text-ivory-muted/60 resize-none"
              />
              <div className="flex flex-wrap gap-1">
                {QUICK_PROMPTS.map((qp, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      soundManagerV4.playSfx('ui_click');
                      setPrompt(qp);
                    }}
                    className="px-2 py-1 rounded-md bg-navy border border-navy-light text-[10px] font-semibold text-ivory-muted hover:text-cyan-ion truncate max-w-full"
                  >
                    Gợi ý #{idx + 1}
                  </button>
                ))}
              </div>
            </div>

            {/* Submit Forge Button */}
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-cyan-ion to-lime-mineral text-obsidian font-black text-sm flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-50 shadow-md shadow-cyan-ion/20"
            >
              {loading ? (
                <>
                  <Cpu className="w-4 h-4 animate-spin" />
                  <span>Đang Rèn Tướng...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Rèn Tướng AI</span>
                </>
              )}
            </button>

            {/* Graceful Degradation Notice */}
            {maintenanceNotice && (
              <div className="rounded-xl border border-amber-400/50 bg-amber-400/10 p-2.5 flex items-start gap-2 text-xs text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span className="leading-snug">{maintenanceNotice}</span>
              </div>
            )}

            {/* Offline / Local Blueprint Templates */}
            <div className="pt-2 border-t border-navy-light/60 space-y-1.5">
              <div className="text-[11px] font-bold text-ivory-muted flex items-center gap-1.5">
                <Atom className="w-3.5 h-3.5 text-cyan-ion" />
                <span>Bản Mẫu Hóa Học Sẵn Có</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {LOCAL_CHEMISTRY_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleLoadTemplate(tpl)}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-navy-light bg-obsidian/80 hover:border-cyan-ion/50 text-left text-[11px] font-bold text-ivory truncate"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          </form>

          {/* Right: Live Validated Hero Preview */}
          <div className="lg:col-span-7 rounded-2xl border border-navy-light bg-obsidian/90 p-4 space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              {/* Hero Header */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-navy-light/60">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-cyan-ion/30 via-navy to-amber-400/30 border-2 border-cyan-ion flex flex-col items-center justify-center shrink-0">
                    <span className="font-mono font-black text-xl text-ivory leading-none">
                      {preview.blueprint.element_symbol}
                    </span>
                    <span className="text-[9px] font-bold text-cyan-ion uppercase mt-0.5">
                      {roleLabel}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-black text-ivory truncate">
                      {preview.blueprint.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="px-2 py-0.5 rounded bg-navy border border-navy-light text-[10px] font-mono text-ivory-muted">
                        {preview.modelLabel}
                      </span>
                      {validation.valid ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-lime-mineral/15 border border-lime-mineral/50 text-[10px] font-bold text-lime-mineral">
                          <CheckCircle2 className="w-3 h-3" />
                          Cân Bằng Hợp Lệ
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-coral-reaction/15 border border-coral-reaction/50 text-[10px] font-bold text-coral-reaction">
                          <AlertTriangle className="w-3 h-3" />
                          {validation.error_code || 'Cần chỉnh chỉ số'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Power Budget Gauge */}
                <div className="text-right shrink-0">
                  <div className="text-[10px] text-ivory-muted font-semibold">Ngân Sách Sức Mạnh</div>
                  <div className="font-mono font-black text-sm text-cyan-ion tabular-nums">
                    {preview.powerBudget} / 460
                  </div>
                  <div className="w-24 h-1.5 rounded-full bg-navy overflow-hidden mt-1">
                    <div
                      className={`h-full ${preview.powerBudget <= 460 ? 'bg-cyan-ion' : 'bg-coral-reaction'}`}
                      style={{ width: `${budgetPct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Compact 8-Stat Grid */}
              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: 'HP', val: preview.blueprint.max_hp, cls: 'text-lime-mineral' },
                  { label: 'Mana', val: preview.blueprint.max_mana, cls: 'text-sky-300' },
                  { label: 'Công AD', val: preview.blueprint.attack_damage, cls: 'text-coral-reaction' },
                  { label: 'Phép AP', val: preview.blueprint.ability_power, cls: 'text-purple-300' },
                  { label: 'Giáp', val: preview.blueprint.armor, cls: 'text-amber-300' },
                  { label: 'Kháng Phép', val: preview.blueprint.magic_resist, cls: 'text-cyan-ion' },
                  { label: 'Tốc Chạy', val: preview.blueprint.move_speed, cls: 'text-ivory' },
                  { label: 'Tầm Đánh', val: preview.blueprint.attack_range, cls: 'text-ivory' },
                ].map((s) => (
                  <div key={s.label} className="rounded-lg bg-navy/85 border border-navy-light/70 p-2">
                    <div className="text-[10px] text-ivory-muted truncate">{s.label}</div>
                    <div className={`font-mono font-black text-xs sm:text-sm tabular-nums ${s.cls}`}>
                      {s.val}
                    </div>
                  </div>
                ))}
              </div>

              {/* Passive Strip */}
              <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2 flex items-start gap-2">
                <Shield className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="text-xs text-ivory leading-snug">{preview.passive_vi}</div>
              </div>

              {/* 4 Balanced Skills Q / W / E / R */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {preview.skills.map((sk) => (
                  <div
                    key={sk.key}
                    className="rounded-xl border border-navy-light bg-navy/80 p-2.5 space-y-1 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-md font-mono font-black text-xs flex items-center justify-center shrink-0 ${
                            sk.key === 'R'
                              ? 'bg-coral-reaction text-obsidian'
                              : 'bg-cyan-ion text-obsidian'
                          }`}
                        >
                          {sk.key}
                        </span>
                        <span className="text-xs font-extrabold text-ivory truncate">{sk.name_vi}</span>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-ivory-muted tabular-nums shrink-0">
                        {sk.cooldown_secs}s
                      </span>
                    </div>
                    <p className="text-[11px] text-ivory-muted leading-snug">{sk.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer Play CTA */}
            <div className="pt-3 border-t border-navy-light/60 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] text-ivory-muted">
                <Flame className="w-3.5 h-3.5 text-coral-reaction" />
                <span>Sẵn sàng mang vào đấu trường thử nghiệm</span>
              </div>
              <button
                type="button"
                disabled={!validation.valid}
                onClick={handlePlayNow}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-coral-reaction text-obsidian font-black text-sm flex items-center gap-2 hover:brightness-105 disabled:opacity-40 shadow-lg shadow-coral-reaction/25"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Chơi Thử Ngay</span>
                <Swords className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HeroForgeAiModal;
