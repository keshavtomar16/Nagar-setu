import type {
  EffortFactors,
  PriorityFactors,
  PriorityLevel,
  UserRole,
} from './types';

function clampFactor(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(10, Math.round(value * 10) / 10));
}

/**
 * Priority score (0–100):
 * safety 30%, people affected 20%, vulnerable places 15%,
 * escalation risk 15%, time pending 10%, evidence 10%
 */
export function calculatePriorityScore(f: PriorityFactors): number {
  const total =
    clampFactor(f.safety) * 0.3 +
    clampFactor(f.peopleAffected) * 0.2 +
    clampFactor(f.vulnerablePlaces) * 0.15 +
    clampFactor(f.escalationRisk) * 0.15 +
    clampFactor(f.timePending) * 0.1 +
    clampFactor(f.evidenceStrength) * 0.1;
  return Math.round(total * 10 * 10) / 10;
}

/**
 * Effort score (0–100):
 * complexity 30%, crew 25%, equipment 15%, departments 15%, time 15%
 */
export function calculateEffortScore(f: EffortFactors): number {
  const total =
    clampFactor(f.complexity) * 0.3 +
    clampFactor(f.crewSkills) * 0.25 +
    clampFactor(f.equipmentCost) * 0.15 +
    clampFactor(f.departmentsInvolved) * 0.15 +
    clampFactor(f.repairTime) * 0.15;
  return Math.round(total * 10 * 10) / 10;
}

export function getPriorityLevel(score: number): PriorityLevel {
  if (score >= 75) return 'Critical';
  if (score >= 50) return 'High';
  if (score >= 25) return 'Medium';
  return 'Low';
}

export function getSlaTarget(level: PriorityLevel, lifeThreatening: boolean): string {
  if (lifeThreatening) return 'Immediate human dispatch';
  switch (level) {
    case 'Critical':
      return 'Immediate dispatch & senior alert';
    case 'High':
      return 'Schedule within 24 hours';
    case 'Medium':
      return 'Schedule within 3 days';
    case 'Low':
      return 'Planned maintenance cycle';
  }
}

export const ROLE_LABELS: Record<UserRole, string> = {
  citizen: 'Citizen',
  field_crew: 'Field Crew',
  department_officer: 'Department',
  department_head: 'Department',
  city_commissioner: 'City Commissioner',
  admin: 'System Admin',
  developer: 'Developer (All Access)',
};

export const ROLE_PERMISSIONS_SUMMARY: Record<UserRole, string> = {
  citizen: 'Report problems with photo & GPS, track own tickets, confirm or reopen resolved fixes.',
  field_crew: 'View assigned field jobs, checklist & routes, upload proof-of-work photos.',
  department_officer: 'View, prioritize, assign crews, merge duplicates, and update tickets inside own department.',
  department_head: 'View prioritized citizen issues, approve high-impact actions, manage crews/vehicles, and review predictions.',
  city_commissioner: 'Cross-department command view, resolve conflicts, and inspect the Top 10 urgent queue.',
  admin: 'Manage users, roles, audit logs, rules, and Guardian cybersecurity shield.',
  developer: 'Master access across all 9 departments, live city map, 3D fleet, emergency bypass queue, users, audit log, and Guardian shield.',
};

export function isValidGmail(email: string): boolean {
  return /^[a-zA-Z0-9._%+-]+@gmail\.com$/i.test(email.trim());
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
