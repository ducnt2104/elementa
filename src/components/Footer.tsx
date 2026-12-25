// src/components/Footer.tsx
// Commercial 3-Column Footer for ELEMENTA (Đội ngũ DNT)
// Includes 4 full Vietnamese legal/info modals and floating right-edge `Tiện ích` drawer.

import React, { useEffect, useState } from 'react';
import {
  Atom,
  ChevronRight,
  FileText,
  HelpCircle,
  Info,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import { sound } from '../audio/soundEngine';
import { ModalPortal } from './ui/ModalPortal';

export type FooterInfoModalId = 'about' | 'guide' | 'terms' | 'privacy';

export interface FooterProps {
  /** Completely hides Footer and floating Tiện ích tab during active TCG/MOBA matches */
  hidden?: boolean;
  onOpenRookieGuide: () => void;
  onOpenAudioVfx: () => void;
  onOpenControlsEditor: () => void;
  onOpenSupportContact?: () => void;
  onNavigateCodex?: () => void;
}

interface ModalDocSection {
  heading: string;
  body: string[];
  bullets?: string[];
}

interface ModalDocContent {
  id: FooterInfoModalId;
  title: string;
  subtitle: string;
  badge: string;
  updatedAt: string;
  sections: ModalDocSection[];
}

const FOOTER_MODAL_DOCS: Record<FooterInfoModalId, ModalDocContent> = {
  about: {
    id: 'about',
    title: 'Giới thiệu ELEMENTA',
    subtitle: 'Hệ sinh thái đấu trường chiến thuật hóa học 2D/3D chuẩn hóa dữ liệu IUPAC & GDPT 2018',
    badge: 'ĐỘI NGŨ DNT',
    updatedAt: 'Cập nhật: 2026',
    sections: [
      {
        heading: '1. Tầm nhìn & Sứ mệnh sản phẩm',
        body: [
          'ELEMENTA được phát triển bởi Đội ngũ DNT với mục tiêu kiến tạo một sân chơi chiến thuật đỉnh cao, nơi toàn bộ 118 nguyên tố hóa học trong Bảng Tuần Hoàn IUPAC cùng hàng trăm phản ứng thực tế trở thành sức mạnh chiến đấu sống động trên cả hai đấu trường TCG và MOBA.',
          'Mọi cơ chế tương tác — từ độ âm điện Pauling, năng lượng ion hóa, cấu hình electron cho đến phản ứng oxi hóa – khử, trung hòa axit – bazơ, kết tủa hay nhiệt phân — đều được kiểm định chặt chẽ theo chương trình Khoa học Tự nhiên và Hóa học GDPT 2018.',
        ],
      },
      {
        heading: '2. Hai trụ cột lối chơi liên thông (Cross-Mode Synergy)',
        body: [
          'Người chơi sở hữu một hồ sơ thống nhất liên kết trực tiếp giữa hai thể loại chiến thuật đặc sắc:',
        ],
        bullets: [
          'ELEMENTA TCG (8000 LP): Đấu bài chiến thuật theo lượt với 5 ô Nguyên Tố, 5 ô Phép/Bẫy Phản Ứng, 1 ô Môi Trường và Extra Deck Hợp Chất. Kích hoạt phương trình hóa học cân bằng để tạo combo lật kèo.',
          'ELEMENTA MOBA (3v3 & 5v5): Đấu trường thời gian thực trên Thung Lũng Liên Kết với bản đồ đa làn, trụ bảo vệ, quái rừng nguyên tố và chuỗi phản ứng kỹ năng giữa các Tướng Nguyên Tố.',
          'Liên thông Tiến trình: Sở hữu và nâng cấp thẻ bài Nguyên Tố trong TCG sẽ tự động mở khóa Tướng MOBA, Trang phục và Nội tại tương ứng; ngược lại, nâng cấp Thông thạo Tướng MOBA sẽ thưởng thẻ bài hiếm và Hiệu ứng Đặc trưng cho TCG.',
        ],
      },
      {
        heading: '3. Kiến trúc công nghệ hiện đại',
        body: [
          'ELEMENTA vận hành trên lõi tính toán hiệu năng cao với WebAssembly, đồ họa WebGL2/Three.js hỗ trợ tối ưu 3 mức cấu hình cho cả máy tính lẫn thiết bị di động, âm thanh thích ứng theo diễn biến trận đấu và hệ thống Bảo vệ Trận Đấu (Battle Guard) tự động kết nối lại khi mất mạng.',
        ],
      },
      {
        heading: '4. Đơn vị phát triển',
        body: [
          'Sản phẩm thuộc bản quyền phát triển của Đội ngũ DNT — Xã Nam Cát Tiên, Thành phố Đồng Nai. Mọi ý kiến đóng góp chuyên môn, hợp tác giáo dục và giải đấu cộng đồng xin gửi về dongnaitechnology.vn@gmail.com hoặc Hotline 0332484932.',
        ],
      },
    ],
  },
  guide: {
    id: 'guide',
    title: 'Hướng dẫn chơi ELEMENTA',
    subtitle: 'Lộ trình nhập môn nhanh từ Học Viện Tân Thủ đến Đấu Trường Xếp Hạng',
    badge: 'HƯỚNG DẪN CHƠI',
    updatedAt: 'Phiên bản chuẩn 2026',
    sections: [
      {
        heading: '1. Khởi đầu tại Học Viện Tân Thủ',
        body: [
          'Tài khoản mới tự động nhận Bộ Bài Tân Thủ Cân Bằng (40 lá) cùng 3 Tướng Nguyên Tố cơ bản (Natri, Sắt, Hiđro). Bạn nên hoàn thành khóa Thực hành tương tác trong Học Viện Tân Thủ để làm chủ nhịp trận TCG và kỹ năng định hướng MOBA chỉ trong vài phút.',
        ],
      },
      {
        heading: '2. Luật chơi ELEMENTA TCG (8000 LP)',
        body: [
          'Mỗi đấu thủ bắt đầu với 8000 Điểm Sinh Lực (LP) và bộ bài Chính 40–60 lá kèm Bộ bài Phụ (Extra Deck) tối đa 15 lá. Mỗi lượt gồm 6 giai đoạn rõ ràng:',
        ],
        bullets: [
          'Rút bài → Chuẩn bị → Chính 1 → Chiến đấu → Chính 2 → Kết thúc.',
          'Triệu hồi Nguyên Tố (tối đa 5 ô) và đặt Phép/Bẫy Phản Ứng (tối đa 5 ô) cùng 1 lá Môi Trường (Phòng Thí Nghiệm, Lò Phản Ứng, Biển Axit...).',
          'Kết hợp đúng chất tham gia và điều kiện môi trường để kích hoạt Chuỗi Phản Ứng Hóa Học gây sát thương nổ, ăn mòn, kết tủa hoặc tạo Khiên Khí Hiếm.',
          'Theo dõi Nhật ký lượt đánh ở góc màn hình và điều chỉnh tốc độ AI (1x / 1.5x / 2x) để dễ dàng nắm bắt từng bước đi của đối thủ.',
        ],
      },
      {
        heading: '3. Luật chơi ELEMENTA MOBA (3v3 & 5v5)',
        body: [
          'Chọn chế độ 3v3 tốc độ cao hoặc 5v5 chiến thuật đầy đủ 3 đường, rừng nguyên tố, bụi cỏ ẩn thân và sông năng lượng. Phá hủy trụ bảo vệ và Nhà Chính (Nexus) đối phương để giành chiến thắng.',
        ],
        bullets: [
          'Trên Máy tính: Di chuyển bằng WASD / phím mũi tên (hoặc chuột), tung chiêu bằng phím 1-2-3 / Q-W-E-R, có thể đổi phím tùy ý trong Tùy chỉnh điều khiển.',
          'Trên Điện thoại: Xoay ngang màn hình toàn cảnh, sử dụng Cần điều khiển ảo (Joystick) bên trái và cụm kỹ năng bên phải. Bạn có thể kéo thả vị trí, phóng to/thu nhỏ và chỉnh độ mờ từng nút trong Trình chỉnh sửa Mobile HUD.',
          'Chú ý vùng cảnh báo kỹ năng (Telegraph) trên mặt đất để kịp thời né chiêu định hướng từ đối phương và máy.',
        ],
      },
      {
        heading: '4. Bảo vệ trận đấu & Tự động kết nối lại',
        body: [
          'Trong lúc thi đấu TCG hoặc MOBA, thanh điều hướng toàn cục sẽ tự động khóa để tránh nhấn nhầm thoát trận. Nếu cần rời trận sớm, hãy mở Cài đặt trong trận và chọn Đầu hàng. Trường hợp tải lại trang (F5) hoặc rớt mạng tạm thời, hệ thống sẽ lưu trạng thái trận đấu và khôi phục ngay khi bạn quay lại.',
        ],
      },
    ],
  },
  terms: {
    id: 'terms',
    title: 'Điều khoản sử dụng',
    subtitle: 'Quy định về tài khoản, giao dịch vật phẩm trong game và quy tắc ứng xử cộng đồng',
    badge: 'ĐIỀU KHOẢN PHÁP LÝ',
    updatedAt: 'Hiệu lực từ 01/01/2026',
    sections: [
      {
        heading: '1. Chấp nhận điều khoản',
        body: [
          'Khi truy cập, đăng ký tài khoản hoặc sử dụng dịch vụ trò chơi ELEMENTA do Đội ngũ DNT vận hành, bạn xác nhận đã đọc, hiểu và đồng ý tuân thủ toàn bộ quy định tại văn bản này.',
        ],
      },
      {
        heading: '2. Tài khoản & Bảo mật thông tin đăng nhập',
        body: [
          'Người chơi chịu trách nhiệm bảo mật mật khẩu, phiên đăng nhập và mọi hoạt động phát sinh từ tài khoản của mình. Không chia sẻ, mua bán hoặc chuyển nhượng tài khoản trái phép.',
        ],
        bullets: [
          'Mỗi cá nhân chỉ nên sử dụng thông tin đăng ký trung thực để được hỗ trợ khôi phục khi cần thiết.',
          'Đội ngũ DNT có quyền tạm khóa hoặc đình chỉ vĩnh viễn các tài khoản có dấu hiệu gian lận, khai thác lỗi hệ thống (exploit) hoặc giả mạo quản trị viên.',
        ],
      },
      {
        heading: '3. Tiền tệ ảo, Cửa hàng & Vật phẩm số',
        body: [
          'Đơn vị tiền tệ trong trò chơi gồm ELC (Element Coin), ATM (Nguyên Tử Tinh Thể) và Bụi Nguyên Tử chỉ có giá trị sử dụng trong hệ sinh thái ELEMENTA, không có giá trị quy đổi thành tiền mặt ngoài đời thực.',
          'Mọi giao dịch mở gói bài, mua trang phục, tùy chỉnh giao diện và nhận quà từ Giftcode đều được xác thực máy chủ, công khai tỷ lệ rơi và bộ đếm bảo hiểm (Pity Counter) minh bạch.',
        ],
      },
      {
        heading: '4. Quy tắc thi đấu công bằng (Fair Play)',
        body: [
          'Nghiêm cấm mọi hành vi sử dụng phần mềm thứ ba can thiệp bộ nhớ, tự động hóa thao tác (bot/macro), cố tình dàn xếp tỷ số Xếp Hạng (win-trading) hoặc sử dụng ngôn từ công kích, thiếu văn hóa trong phòng chờ và khung trò chuyện.',
        ],
      },
      {
        heading: '5. Quyền sở hữu trí tuệ & Thay đổi dịch vụ',
        body: [
          'Toàn bộ mã nguồn, thiết kế giao diện, hiệu ứng đồ họa, âm thanh, hệ thống thẻ bài và nhân vật trong ELEMENTA thuộc quyền sở hữu của Đội ngũ DNT. Đội ngũ DNT có quyền cân bằng chỉ số trò chơi, cập nhật tính năng và điều chỉnh điều khoản nhằm đảm bảo trải nghiệm công bằng nhất cho cộng đồng.',
        ],
      },
    ],
  },
  privacy: {
    id: 'privacy',
    title: 'Chính sách bảo mật',
    subtitle: 'Cam kết minh bạch trong thu thập, lưu trữ và bảo vệ dữ liệu người chơi ELEMENTA',
    badge: 'BẢO VỆ DỮ LIỆU',
    updatedAt: 'Hiệu lực từ 01/01/2026',
    sections: [
      {
        heading: '1. Dữ liệu chúng tôi thu thập',
        body: [
          'ELEMENTA chỉ thu thập những thông tin tối thiểu cần thiết để vận hành tài khoản, lưu tiến trình thi đấu và chống gian lận:',
        ],
        bullets: [
          'Thông tin tài khoản: Email đăng nhập, tên hiển thị, mật khẩu đã được băm một chiều an toàn (Argon2/bcrypt) và vai trò người dùng.',
          'Dữ liệu tiến trình trò chơi: Bộ sưu tập 118 nguyên tố, bộ bài, lịch sử đấu, điểm Xếp Hạng MMR, tiến độ Thẻ Mùa Giải, số dư ELC/ATM và nhật ký giao dịch vật phẩm.',
          'Dữ liệu kỹ thuật & Tùy chỉnh cục bộ: Cài đặt âm thanh, mức đồ họa, bố cục phím/Mobile HUD và bản sao lưu trạng thái trận đấu (Match Snapshot) lưu trong trình duyệt để hỗ trợ kết nối lại nhanh.',
        ],
      },
      {
        heading: '2. Mục đích sử dụng dữ liệu',
        body: [
          'Thông tin của bạn được sử dụng để xác thực đăng nhập, đồng bộ kho thẻ bài & vật phẩm đa thiết bị, ghép trận Xếp Hạng công bằng, gửi thông báo hòm thư và ghi nhận Nhật ký kiểm toán (Audit Log) bảo vệ an toàn hệ thống.',
          'Đội ngũ DNT cam kết KHÔNG bán, cho thuê hoặc trao đổi dữ liệu cá nhân của người chơi cho bất kỳ bên thứ ba nào vì mục đích thương mại hay quảng cáo trái phép.',
        ],
      },
      {
        heading: '3. Biện pháp bảo vệ & Lưu trữ',
        body: [
          'Kết nối giữa ứng dụng và máy chủ được mã hóa bảo mật; mọi giao dịch tiền tệ và quyền quản trị đều được kiểm tra bằng mã thông báo JWT có thời hạn, cơ chế chống trùng lặp giao dịch (idempotency) và giới hạn tần suất truy cập (Rate Limiting).',
        ],
      },
      {
        heading: '4. Quyền của người chơi & Kênh liên hệ',
        body: [
          'Bạn có quyền xuất bản sao lưu tiến trình, cập nhật tên hiển thị, hoặc yêu cầu xóa dữ liệu tài khoản bất cứ lúc nào. Mọi yêu cầu liên quan đến quyền riêng tư vui lòng liên hệ trực tiếp Đội ngũ DNT qua email dongnaitechnology.vn@gmail.com hoặc hotline 0332484932.',
        ],
      },
    ],
  },
};

export const Footer: React.FC<FooterProps> = ({
  hidden = false,
  onOpenRookieGuide,
  onOpenAudioVfx,
  onOpenControlsEditor,
  onOpenSupportContact,
  onNavigateCodex,
}) => {
  const [activeModal, setActiveModal] = useState<FooterInfoModalId | null>(null);

  if (hidden) return null;

  const currentDoc = activeModal ? FOOTER_MODAL_DOCS[activeModal] : null;

  const openModal = (id: FooterInfoModalId) => {
    sound.playUiClick();
    setActiveModal(id);
  };

  return (
    <>
      {/* =====================================================================
          COMMERCIAL 3-COLUMN FOOTER (ĐỘI NGŨ DNT)
          ===================================================================== */}
      <footer
        aria-label="Thông tin thương hiệu và liên hệ Đội ngũ DNT"
        className="relative mt-auto border-t border-slate-800/90 bg-[#070B14] text-slate-300 select-none"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10">
            {/* Column 1: Thương hiệu */}
            <div className="md:col-span-5 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 via-sky-500 to-indigo-600 p-[1.5px] shadow-lg shadow-cyan-500/20">
                  <div className="w-full h-full rounded-[10px] bg-[#0B0F19] flex items-center justify-center">
                    <Atom className="w-5 h-5 text-cyan-300" />
                  </div>
                </div>
                <span className="font-serif font-black text-xl tracking-wider text-white">
                  ELEMENTA
                </span>
              </div>

              <p className="text-sm text-slate-400 leading-relaxed max-w-md">
                Đấu trường chiến thuật thẻ bài TCG &amp; MOBA nguyên tố hóa học tương tác 2D/3D với 118 nguyên tố và hệ thống phản ứng thực chiến.
              </p>

              <p className="text-sm font-bold text-slate-100">
                Đơn vị phát triển: <span className="text-cyan-300">Đội ngũ DNT</span>
              </p>
            </div>

            {/* Column 2: THÔNG TIN & HỖ TRỢ */}
            <div className="md:col-span-3 space-y-3.5">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-100">
                THÔNG TIN &amp; HỖ TRỢ
              </h3>
              <ul className="space-y-2.5 text-sm">
                {(
                  [
                    { id: 'about', label: 'Giới thiệu ELEMENTA' },
                    { id: 'guide', label: 'Hướng dẫn chơi' },
                    { id: 'terms', label: 'Điều khoản sử dụng' },
                    { id: 'privacy', label: 'Chính sách bảo mật' },
                  ] as const
                ).map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => openModal(item.id)}
                      className="group inline-flex items-center gap-1.5 text-slate-400 hover:text-cyan-300 transition-colors text-left"
                    >
                      <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-cyan-400 group-hover:translate-x-0.5 transition-transform" />
                      <span>{item.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 3: LIÊN HỆ ĐỘI NGŨ DNT */}
            <div className="md:col-span-4 space-y-3.5">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-100">
                LIÊN HỆ ĐỘI NGŨ DNT
              </h3>
              <ul className="space-y-3 text-sm">
                <li className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <span className="text-slate-300 leading-relaxed">
                    <span className="text-slate-500">Địa chỉ: </span>
                    Xã Nam Cát Tiên, Thành phố Đồng Nai
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Mail className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <span className="text-slate-300 break-all">
                    <span className="text-slate-500">Email: </span>
                    <a
                      href="mailto:dongnaitechnology.vn@gmail.com"
                      className="text-slate-200 hover:text-cyan-300 underline decoration-slate-700 hover:decoration-cyan-400 underline-offset-2 transition-colors"
                    >
                      dongnaitechnology.vn@gmail.com
                    </a>
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Phone className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                  <span className="text-slate-300 font-mono">
                    <span className="font-sans text-slate-500">Hotline: </span>
                    <a
                      href="tel:0332484932"
                      className="text-slate-200 hover:text-cyan-300 font-semibold transition-colors"
                    >
                      0332484932
                    </a>
                  </span>
                </li>
              </ul>
            </div>
          </div>

          {/* Horizontal Divider + Copyright */}
          <div className="mt-8 pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-slate-300">
            <p className="text-center sm:text-left">
              © 2026 ELEMENTA — Phát triển bởi Đội ngũ DNT. Bảo lưu mọi quyền.
            </p>
            <div className="flex items-center gap-3 text-sm font-mono text-slate-400">
              <span>118 Nguyên Tố IUPAC</span>
              <span aria-hidden="true">•</span>
              <span>TCG &amp; MOBA 2D/3D</span>
            </div>
          </div>
        </div>
      </footer>

      {/* =====================================================================
          4 LEGAL & INFO MODALS (Portal + High Contrast)
          ===================================================================== */}
      <ModalPortal
        isOpen={Boolean(currentDoc)}
        onClose={() => setActiveModal(null)}
        ariaLabel={currentDoc?.title || 'Thông tin ELEMENTA'}
        maxWidthClass="max-w-2xl"
      >
        {currentDoc && (
          <div>
            <div className="h-1 w-full bg-gradient-to-r from-cyan-400 via-sky-500 to-indigo-500" />

            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 px-6 py-5 border-b border-slate-800 bg-slate-900">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-mono font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-400/35">
                    {currentDoc.id === 'about' && <Info className="w-4 h-4" />}
                    {currentDoc.id === 'guide' && <HelpCircle className="w-4 h-4" />}
                    {currentDoc.id === 'terms' && <FileText className="w-4 h-4" />}
                    {currentDoc.id === 'privacy' && <ShieldCheck className="w-4 h-4" />}
                    {currentDoc.badge}
                  </span>
                  <span className="text-sm font-mono text-slate-400">
                    {currentDoc.updatedAt}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                  {currentDoc.title}
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {currentDoc.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setActiveModal(null);
                }}
                aria-label="Đóng hộp thoại"
                className="min-w-[44px] min-h-[44px] shrink-0 rounded-xl border border-slate-700 bg-slate-800 text-slate-200 hover:text-white hover:border-cyan-400/50 flex items-center justify-center transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Switcher Tabs */}
            <div className="flex items-center gap-2 px-6 py-3 border-b border-slate-800 bg-slate-950/60 overflow-x-auto scrollbar-none">
              {(
                [
                  { id: 'about', label: 'Giới thiệu' },
                  { id: 'guide', label: 'Hướng dẫn chơi' },
                  { id: 'terms', label: 'Điều khoản' },
                  { id: 'privacy', label: 'Bảo mật' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    sound.playUiClick();
                    setActiveModal(tab.id);
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition ${
                    activeModal === tab.id
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Modal Content */}
            <div className="p-6 max-h-[60vh] overflow-y-auto space-y-5 text-base leading-relaxed">
              {currentDoc.sections.map((section, idx) => (
                <section key={idx} className="space-y-2">
                  <h3 className="text-lg font-extrabold text-cyan-200">
                    {section.heading}
                  </h3>
                  {section.body.map((p, pIdx) => (
                    <p key={pIdx} className="text-slate-200 text-base leading-relaxed">
                      {p}
                    </p>
                  ))}
                  {section.bullets && (
                    <ul className="space-y-2 pl-1 pt-1">
                      {section.bullets.map((b, bIdx) => (
                        <li
                          key={bIdx}
                          className="flex items-start gap-2.5 text-base text-slate-200"
                        >
                          <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0 mt-2.5" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            {/* Modal Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-slate-800 bg-slate-950/60">
              <span className="text-sm text-slate-300">
                © 2026 ELEMENTA — Đội ngũ DNT • Hotline: <strong className="font-mono text-white">0332484932</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  sound.playUiClick();
                  setActiveModal(null);
                }}
                className="px-5 py-2.5 min-h-[44px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-base font-extrabold transition"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        )}
      </ModalPortal>
    </>
  );
};

export default Footer;
