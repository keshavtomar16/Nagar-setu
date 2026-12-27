import logoImg from '../assets/images/nagarsetu_logo_emblem_1798301400104.jpg';

interface NagarSetuLogoProps {
  size?: number;
  className?: string;
  glow?: boolean;
}

export function NagarSetuLogo({
  size = 36,
  className = '',
  glow = true,
}: NagarSetuLogoProps) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 rounded-xl overflow-hidden border border-cyan-400/40 bg-[#070b14] ${
        glow ? 'shadow-[0_0_18px_rgba(34,211,238,0.28)]' : ''
      } ${className}`}
    >
      <img
        src={logoImg}
        alt="NagarSetu logo"
        className="w-full h-full object-cover scale-[1.08]"
        draggable={false}
      />
    </div>
  );
}
