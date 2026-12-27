import { motion } from 'framer-motion';
import {
  Leaf,
  PawPrint,
  PencilLine,
  Recycle,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import type { AgentProfile } from '../shared/types';

interface RobotMascotProps {
  variant: AgentProfile['robotVariant'];
  accentHex: string;
  secondaryHex?: string;
  size?: number;
  mode?: 'idle' | 'walk' | 'jump' | 'wave' | 'dance';
  className?: string;
}

const IMG_GUIDE_USER = '/assets/aistudio/OIP_617af19d.webp';
const IMG_WATER = '/src/assets/images/robot_water_chibi_1798033544587.jpg';
const IMG_FIRE = '/src/assets/images/robot_fire_chibi_1798033545680.jpg';
const IMG_ROADS = '/src/assets/images/robot_roads_chibi_1798033547511.jpg';
const IMG_ELECTRICITY = '/src/assets/images/robot_electricity_chibi_1798033546942.jpg';
const IMG_ECO = '/src/assets/images/robot_eco_chibi_1798033547095.jpg';
const IMG_HEALTH = '/src/assets/images/robot_health_chibi_1798033548746.jpg';

interface MascotVisualConfig {
  src: string;
  alt: string;
  filter?: string;
  badge?: 'shield' | 'paw' | 'recycle' | 'leaf' | 'pencil' | 'guardian';
}

function getMascotConfig(variant: AgentProfile['robotVariant']): MascotVisualConfig {
  switch (variant) {
    case 'water':
      return { src: IMG_WATER, alt: 'AquaBot water mascot' };
    case 'fire':
      return { src: IMG_FIRE, alt: 'FireBot rescue mascot' };
    case 'roads':
      return { src: IMG_ROADS, alt: 'Roady traffic mascot' };
    case 'electricity':
      return { src: IMG_ELECTRICITY, alt: 'VoltBot power mascot' };
    case 'environment':
      return { src: IMG_ECO, alt: 'EcoBot air and canopy mascot', badge: 'leaf' };
    case 'sanitation':
      return {
        src: IMG_ECO,
        alt: 'CleanBot sanitation mascot',
        filter: 'hue-rotate(-14deg) saturate(1.18) brightness(1.04)',
        badge: 'recycle',
      };
    case 'health':
      return { src: IMG_HEALTH, alt: 'MedBot health mascot' };
    case 'police':
      return {
        src: IMG_WATER,
        alt: 'PoliceBot police & public safety mascot',
        filter: 'hue-rotate(38deg) saturate(1.22) contrast(1.04)',
        badge: 'shield',
      };
    case 'animal_welfare':
      return {
        src: IMG_GUIDE_USER,
        alt: 'PawBot animal welfare mascot',
        filter: 'hue-rotate(-14deg) saturate(1.22) brightness(1.04)',
        badge: 'paw',
      };
    case 'intake':
      return {
        src: IMG_ROADS,
        alt: 'IntakeBot report guide mascot',
        filter: 'saturate(1.15) brightness(1.05)',
        badge: 'pencil',
      };
    case 'guardian':
      return {
        src: IMG_WATER,
        alt: 'Guardian security robot',
        filter: 'hue-rotate(12deg) saturate(1.18) brightness(1.06)',
        badge: 'guardian',
      };
    case 'guide':
    default:
      return { src: IMG_GUIDE_USER, alt: 'SetuGuide cute robot mascot' };
  }
}

/**
 * Cute 3D plush-robot mascots styled after the user's reference image.
 * Rendered inside a soft radial-masked circular frame so they float cleanly like PNG stickers
 * with lively Framer Motion dance, bounce, wave, and idle animations.
 */
export function RobotMascot({
  variant,
  accentHex,
  size = 92,
  mode = 'idle',
  className = '',
}: RobotMascotProps) {
  const cfg = getMascotConfig(variant);

  const anim =
    mode === 'dance'
      ? {
          y: [0, -24, 0, -18, 0, -26, 0],
          x: [0, -14, 0, 14, 0, -10, 0],
          rotate: [-10, 10, -12, 12, -8, 8, -10],
          scaleX: [1.06, 0.94, 1.08, 0.94, 1.06, 0.93, 1.06],
          scaleY: [0.94, 1.08, 0.92, 1.08, 0.94, 1.09, 0.94],
          transition: { duration: 1.0, repeat: Infinity, ease: 'easeInOut' as const },
        }
      : mode === 'jump'
        ? {
            y: [0, -22, 0, -14, 0],
            scaleX: [1.06, 0.93, 1.08, 0.95, 1.04],
            scaleY: [0.94, 1.09, 0.92, 1.06, 0.95],
            rotate: [-5, 6, -4, 5, -5],
            transition: { duration: 0.72, repeat: Infinity, ease: 'easeInOut' as const },
          }
        : mode === 'walk'
          ? {
              y: [0, -8, 0, -8, 0],
              rotate: [-6, 6, -6, 6, -6],
              transition: { duration: 0.56, repeat: Infinity, ease: 'easeInOut' as const },
            }
          : mode === 'wave'
            ? {
                y: [0, -6, 0],
                rotate: [-4, 4, -4],
                scale: [1, 1.03, 1],
                transition: { duration: 1.6, repeat: Infinity, ease: 'easeInOut' as const },
              }
            : {
                y: [0, -4, 0],
                scale: [1, 1.02, 1],
                transition: { duration: 2.3, repeat: Infinity, ease: 'easeInOut' as const },
              };

  const badgeSize = Math.max(18, Math.round(size * 0.25));
  const iconSize = Math.max(10, Math.round(badgeSize * 0.56));

  const renderBadge = () => {
    if (!cfg.badge || size < 44) return null;
    const Icon =
      cfg.badge === 'shield'
        ? Shield
        : cfg.badge === 'paw'
          ? PawPrint
          : cfg.badge === 'recycle'
            ? Recycle
            : cfg.badge === 'leaf'
              ? Leaf
              : cfg.badge === 'guardian'
                ? ShieldCheck
                : PencilLine;
    return (
      <span
        className="absolute bottom-[4%] right-[4%] flex items-center justify-center rounded-full border-2 border-[#070b14] shadow-lg"
        style={{
          width: badgeSize,
          height: badgeSize,
          backgroundColor: accentHex,
        }}
      >
        <Icon size={iconSize} className="text-slate-950 stroke-[2.5]" />
      </span>
    );
  };

  return (
    <motion.div
      className={`relative inline-flex items-center justify-center select-none shrink-0 ${className}`}
      style={{ width: size, height: size, transformOrigin: 'bottom center' }}
      animate={anim}
    >
      {/* Soft ambient accent glow matching each robot */}
      <span
        className="pointer-events-none absolute inset-[8%] rounded-full opacity-35 blur-md"
        style={{ backgroundColor: accentHex }}
      />

      {/* Seamless PNG-style floating circular portrait with soft radial edge fade */}
      <img
        src={cfg.src}
        alt={cfg.alt}
        referrerPolicy="no-referrer"
        draggable={false}
        className="relative z-10 w-full h-full object-cover rounded-full drop-shadow-[0_10px_22px_rgba(0,0,0,0.55)]"
        style={{
          filter: cfg.filter,
          maskImage: 'radial-gradient(circle at 50% 50%, black 60%, transparent 99%)',
          WebkitMaskImage: 'radial-gradient(circle at 50% 50%, black 60%, transparent 99%)',
        }}
      />

      {renderBadge()}
    </motion.div>
  );
}
