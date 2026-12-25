// src/components/deck/SandboxReactionLabModal.tsx
// Part E Value-Add: Phòng Thí Nghiệm Thử Combo (Sandbox Reaction Lab)
// Allows players to freely combine any 2 substances + optional Condition/Catalyst
// to preview the exact chemical equation, spawned product cards, and spontaneity before deckbuilding.

import React, { useMemo, useState } from 'react';
import { ModalPortal } from '../ui/ModalPortal';
import {
  CONDITION_LABELS_VI,
  CHEMICAL_REACTIONS,
  TCG_ELEMENT_TEMPLATES,
  TCG_PRODUCT_TEMPLATES,
  getTemplateById,
  previewPairReaction,
  type ArenaEnvironmentState,
  type ReactionConditionTag,
} from '../../domain/simplifiedTcgEngine';
import { recordDiscoveredReaction } from '../../domain/reactionPokedex';
import { CardIllustration } from '../../assets/svg/CardIllustrations';
import { sound } from '../../audio/soundEngine';
import { FlaskConical, Flame, Lock, Sparkles, X, Zap } from 'lucide-react';

export interface SandboxReactionLabModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const LAB_SUBSTANCES = [
  ...TCG_ELEMENT_TEMPLATES.filter((t) => !t.isConditionCard),
  TCG_PRODUCT_TEMPLATES.prod_nacl,
];

const CONDITION_OPTIONS: ReactionConditionTag[] = [
  'HEAT_2500',
  'ELECTROLYSIS',
  'CATALYST_FE_MNO2',
  'UV_LIGHT',
];

export const SandboxReactionLabModal: React.FC<SandboxReactionLabModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [reactantAId, setReactantAId] = useState<string>('el_na');
  const [reactantBId, setReactantBId] = useState<string>('el_h2o');
  const [activeConditions, setActiveConditions] = useState<ReactionConditionTag[]>([]);
  const [flashBurst, setFlashBurst] = useState<boolean>(false);

  const env: ArenaEnvironmentState = useMemo(
    () => ({
      temperatureC: activeConditions.includes('HEAT_2500') ? 2500 : 25,
      ph: 7.0,
      pressureAtm: activeConditions.includes('CATALYST_FE_MNO2') ? 200 : 1.0,
      activeConditions,
      co2FireDampenTurns: 0,
    }),
    [activeConditions],
  );

  const cardA = LAB_SUBSTANCES.find((t) => t.id === reactantAId) ?? LAB_SUBSTANCES[0];
  const cardB = LAB_SUBSTANCES.find((t) => t.id === reactantBId) ?? LAB_SUBSTANCES[1];

  const preview = useMemo(() => {
    return previewPairReaction(cardA, cardB, env);
  }, [cardA, cardB, env]);

  const toggleCondition = (cond: ReactionConditionTag) => {
    sound.playUiClick();
    setActiveConditions((prev) =>
      prev.includes(cond) ? prev.filter((c) => c !== cond) : [...prev, cond],
    );
  };

  const handleTestIgnite = () => {
    if (!preview || !preview.canTrigger) {
      sound.playErrorFizzle();
      return;
    }
    sound.playChemicalDetonation(true);
    setFlashBurst(true);
    recordDiscoveredReaction({
      reactionId: preview.recipe.id,
      equation: preview.recipe.equation,
      titleVi: preview.recipe.titleVi,
      sourceMode: 'SANDBOX',
    });
    window.setTimeout(() => setFlashBurst(false), 650);
  };

  return (
    <ModalPortal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Phòng Thí Nghiệm Thử Combo"
      maxWidthClass="max-w-4xl"
    >
      <div className="rounded-2xl border border-cyan-500/40 bg-slate-900 text-slate-100 p-5 sm:p-6 space-y-5 max-h-[88vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 flex items-center justify-center shrink-0">
              <FlaskConical className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                Phòng Thí Nghiệm Thử Combo (Sandbox Lab)
              </h2>
              <p className="text-sm text-slate-300">
                Chọn 2 chất bất kỳ &amp; bật Điều Kiện/Xúc Tác để xem phương trình và các thẻ sản phẩm sinh ra trên bàn 10 ô.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Phòng Thí Nghiệm"
            className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-300 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Reactant Pickers + Condition Switches */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 space-y-2">
            <label className="text-xs font-mono font-bold uppercase text-cyan-300">
              Chất Tham Gia 1
            </label>
            <div className="flex flex-wrap gap-1.5">
              {LAB_SUBSTANCES.map((s) => (
                <button
                  key={`a-${s.id}`}
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    setReactantAId(s.id);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-black border transition ${
                    reactantAId === s.id
                      ? 'bg-cyan-400 text-slate-950 border-cyan-300 shadow'
                      : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-cyan-400/60'
                  }`}
                >
                  {s.symbol}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 space-y-2">
            <label className="text-xs font-mono font-bold uppercase text-amber-300">
              Chất Tham Gia 2
            </label>
            <div className="flex flex-wrap gap-1.5">
              {LAB_SUBSTANCES.map((s) => (
                <button
                  key={`b-${s.id}`}
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    setReactantBId(s.id);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-black border transition ${
                    reactantBId === s.id
                      ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                      : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-amber-400/60'
                  }`}
                >
                  {s.symbol}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Condition / Catalyst Toggles */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <span className="text-xs font-mono font-bold text-slate-400 uppercase mr-1">
            Điều Kiện / Xúc Tác:
          </span>
          {CONDITION_OPTIONS.map((cond) => {
            const active = activeConditions.includes(cond);
            return (
              <button
                key={cond}
                type="button"
                onClick={() => toggleCondition(cond)}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition ${
                  active
                    ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-amber-400/50'
                }`}
              >
                {CONDITION_LABELS_VI[cond].badge}
              </button>
            );
          })}
        </div>

        {/* Live Reaction Chamber Result */}
        <div
          className={`rounded-2xl border-2 p-4 sm:p-5 transition-all ${
            flashBurst
              ? 'border-amber-300 bg-amber-500/20 scale-[1.01] shadow-2xl shadow-amber-500/30'
              : preview?.canTrigger
                ? 'border-emerald-400/60 bg-slate-950/90'
                : preview && !preview.canTrigger
                  ? 'border-amber-500/50 bg-amber-950/25'
                  : 'border-slate-800 bg-slate-950/70'
          }`}
        >
          {preview ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-lg sm:text-xl font-black text-cyan-300">
                      {preview.recipe.equation}
                    </span>
                    {preview.recipe.spontaneous ? (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-200 text-xs font-black">
                        ⚡ Tự Phản Ứng Khi Đứng Cạnh
                      </span>
                    ) : preview.recipe.requiredCondition ? (
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-black">
                        {CONDITION_LABELS_VI[preview.recipe.requiredCondition].badge}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm text-slate-300 mt-1">{preview.recipe.shortEffectVi}</p>
                </div>

                {preview.canTrigger ? (
                  <button
                    type="button"
                    onClick={handleTestIgnite}
                    className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:brightness-110 text-slate-950 text-sm font-black inline-flex items-center gap-1.5 shadow"
                  >
                    <Flame className="w-4 h-4" />
                    <span>Kích Nổ Thử Nghiệm</span>
                  </button>
                ) : (
                  <div className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5">
                    <Lock className="w-4 h-4" />
                    <span>{preview.lockedReasonVi}</span>
                  </div>
                )}
              </div>

              {/* Spawned Real Product Cards Preview */}
              <div className="space-y-2">
                <div className="text-xs font-mono font-bold uppercase text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  Thẻ Bài Sản Phẩm Sinh Ra Trên Bàn Đấu 10 Ô:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {preview.recipe.productTemplateIds.map((pid) => {
                    const prod = getTemplateById(pid);
                    if (!prod) return null;
                    return (
                      <div
                        key={pid}
                        className="rounded-xl border border-emerald-400/40 bg-slate-900 p-3 flex items-center gap-3"
                      >
                        <div className="w-14 h-14 rounded-xl bg-slate-950 border border-slate-700 p-1 shrink-0">
                          <CardIllustration
                            cardId={prod.id}
                            chemicalFormula={prod.symbol}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-mono text-sm font-black text-white">
                            {prod.symbol} · {prod.nameVi}
                          </div>
                          <div className="font-mono text-xs text-amber-300 font-bold">
                            ATK {prod.atk} / HP {prod.maxHp}
                          </div>
                          <div className="text-xs text-slate-400 line-clamp-2 mt-0.5">
                            {prod.hintVi}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-6 space-y-2">
              <Zap className="w-7 h-7 text-slate-500 mx-auto" />
              <div className="text-base font-bold text-slate-200">
                {cardA.symbol} + {cardB.symbol} chưa tạo phản ứng trực tiếp
              </div>
              <p className="text-sm text-slate-400">
                Thử các cặp chuẩn: <strong className="text-cyan-300">Na + H2O</strong>,{' '}
                <strong className="text-cyan-300">Fe + CuSO4</strong>,{' '}
                <strong className="text-cyan-300">CaCO3 + HCl</strong>,{' '}
                <strong className="text-amber-300">Al + Fe2O3 (bật 2500°C)</strong>, hoặc{' '}
                <strong className="text-emerald-300">N2 + H (bật Xúc Tác)</strong>.
              </p>
            </div>
          )}
        </div>

        {/* Quick Recipe Shortcuts */}
        <div className="space-y-2">
          <div className="text-xs font-mono font-bold uppercase text-slate-400">
            Nhấn Nhanh Công Thức Chuẩn ({CHEMICAL_REACTIONS.length}):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: 'Na + H₂O', a: 'el_na', b: 'el_h2o', conds: [] as ReactionConditionTag[] },
              { label: 'Fe + CuSO₄', a: 'el_fe', b: 'el_cuso4', conds: [] as ReactionConditionTag[] },
              { label: 'CaCO₃ + HCl', a: 'el_caco3', b: 'el_hcl', conds: [] as ReactionConditionTag[] },
              { label: '2Al + Fe₂O₃ (2500°C)', a: 'el_al', b: 'el_fe2o3', conds: ['HEAT_2500'] as ReactionConditionTag[] },
              { label: 'HCl + NaOH', a: 'el_hcl', b: 'el_naoh', conds: [] as ReactionConditionTag[] },
              { label: 'N₂ + H (Xúc tác)', a: 'el_n2', b: 'el_h', conds: ['CATALYST_FE_MNO2'] as ReactionConditionTag[] },
              { label: 'CH₄ + Cl (Tia UV)', a: 'el_ch4', b: 'el_cl', conds: ['UV_LIGHT'] as ReactionConditionTag[] },
              { label: 'NaCl Điện Phân', a: 'prod_nacl', b: 'prod_nacl', conds: ['ELECTROLYSIS'] as ReactionConditionTag[] },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setReactantAId(preset.a);
                  setReactantBId(preset.b);
                  setActiveConditions(preset.conds);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:border-cyan-400 text-xs font-mono font-bold text-slate-200 transition"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
