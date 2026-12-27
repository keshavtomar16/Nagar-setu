export type UserRole =
  | 'citizen'
  | 'field_crew'
  | 'department_officer'
  | 'department_head'
  | 'city_commissioner'
  | 'admin'
  | 'developer';

export type DepartmentId =
  | 'water'
  | 'roads'
  | 'electricity'
  | 'sanitation'
  | 'health'
  | 'fire'
  | 'police'
  | 'environment'
  | 'animal_welfare';

export type PriorityLevel = 'Critical' | 'High' | 'Medium' | 'Low';

export type TicketStatus =
  | 'emergency_bypass'
  | 'pending_review'
  | 'assigned'
  | 'in_progress'
  | 'awaiting_verification'
  | 'closed'
  | 'reopened';

export interface PriorityFactors {
  safety: number; // 30%
  peopleAffected: number; // 20%
  vulnerablePlaces: number; // 15%
  escalationRisk: number; // 15%
  timePending: number; // 10%
  evidenceStrength: number; // 10%
}

export interface EffortFactors {
  complexity: number; // 30%
  crewSkills: number; // 25%
  equipmentCost: number; // 15%
  departmentsInvolved: number; // 15%
  repairTime: number; // 15%
}

export interface Incident {
  id: string;
  ticketCode: string;
  title: string;
  description: string;
  originalLanguage: string;
  translatedSummary?: string;
  departmentId: DepartmentId;
  secondaryDepartments: DepartmentId[];
  ward: string;
  address: string;
  lat: number;
  lng: number;
  mapX: number; // 0-100 normalized city map position
  mapY: number; // 0-100 normalized city map position
  photoUrl?: string;
  proofPhotoUrl?: string;
  citizenConfirmed: boolean;
  sensorConfirmed: boolean;
  sensorNote?: string;
  lifeThreatening: boolean;
  requiresHumanApproval: boolean;
  humanApprovalAction?: string;
  humanApprovedBy?: string;
  status: TicketStatus;
  priorityFactors: PriorityFactors;
  effortFactors: EffortFactors;
  priorityScore: number;
  priorityLevel: PriorityLevel;
  effortScore: number;
  reporterId: string;
  reporterName: string;
  assignedCrewId?: string;
  assignedCrewName?: string;
  duplicateIds: string[];
  mergedFromCodes: string[];
  rootCauseCluster?: string;
  checklist: { id: string; label: string; done: boolean }[];
  createdAt: string;
  updatedAt: string;
  slaTargetLabel: string;
}

export interface ResourceFleet {
  crewRequired: number;
  crewAvailable: number;
  crewDeployed: number;
  vehicleLabel: string;
  vehiclesRequired: number;
  vehiclesAvailable: number;
  vehiclesDeployed: number;
  equipmentUnitsRequired: number;
  equipmentUnitsAvailable: number;
  budgetUtilizationPct: number;
}

export interface PredictionPoint {
  day: string;
  predicted: number;
  baseline: number;
  rainfallRisk?: number;
}

export interface DepartmentAnalytics {
  slaCompliancePct: number;
  avgResolutionHours: number;
  reopenedRatePct: number;
  silentAreaAlert: string;
  recurringHotspot: string;
  forecastSummary: string;
  series: PredictionPoint[];
  categoryBreakdown: { name: string; count: number }[];
}

export interface DepartmentInfo {
  id: DepartmentId;
  name: string;
  shortName: string;
  tagline: string;
  accentHex: string;
  secondaryHex: string;
  robotName: string;
  robotTitle: string;
  robotSpecialty: string;
  predefinedQuestions: string[];
  scopeTopics: string[];
  refusalExample: string;
  fleet: ResourceFleet;
  analytics: DepartmentAnalytics;
  stationCount: number;
  emergencyPhone: string;
}

export type CoreAgentId =
  | 'citizen_intake'
  | 'rating'
  | 'root_cause'
  | 'emergency'
  | 'resource'
  | 'validator'
  | 'verification'
  | 'orchestrator'
  | 'site_guide'
  | 'guardian';

export interface AgentProfile {
  id: CoreAgentId | DepartmentId;
  name: string;
  roleTitle: string;
  accentHex: string;
  secondaryHex: string;
  category: 'core' | 'department';
  description: string;
  scopeBoundary: string;
  predefinedQuestions: string[];
  robotVariant:
    | 'water'
    | 'roads'
    | 'electricity'
    | 'sanitation'
    | 'health'
    | 'fire'
    | 'police'
    | 'environment'
    | 'animal_welfare'
    | 'intake'
    | 'rating'
    | 'root_cause'
    | 'emergency'
    | 'resource'
    | 'validator'
    | 'verification'
    | 'orchestrator'
    | 'guide'
    | 'guardian';
}

export interface UserNotificationPrefs {
  emailUpdates: boolean;
  resolutionAlerts: boolean;
}

export type ProfileCoverTheme =
  | 'ocean'
  | 'indigo'
  | 'emerald'
  | 'sunset'
  | 'violet'
  | 'slate'
  | 'teal'
  | 'amber';

export interface SafeUser {
  id: string;
  fullName: string;
  displayName?: string;
  username?: string;
  email: string;
  role: UserRole;
  departmentId?: DepartmentId;
  ward?: string;
  phone?: string;
  defaultAddress?: string;
  bio?: string;
  preferredLanguage?: string;
  coverTheme?: ProfileCoverTheme;
  avatarUrl?: string;
  notificationPrefs?: UserNotificationPrefs;
  authProvider?: 'gmail_otp' | 'google' | 'demo_seed';
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt?: string;
  passwordUpdatedAt?: string;
}

export interface EmailLogEntry {
  id: string;
  timestamp: string;
  to: string;
  purpose: 'signup_otp' | 'reset_otp' | 'welcome' | 'password_changed';
  mode: 'smtp' | 'sandbox';
  status: 'Sent' | 'Sandbox' | 'Failed';
  detail: string;
}

export interface WardScorecard {
  ward: string;
  zone: string;
  pending: number;
  resolved: number;
  reopened: number;
  avgPriority: number;
  silentAreaRisk: 'Low' | 'Moderate' | 'High';
  score: number;
}

export interface FireStation {
  id: string;
  name: string;
  ward: string;
  lat: number;
  lng: number;
  mapX: number;
  mapY: number;
  trucksReady: number;
  trucksTotal: number;
  crewsReady: number;
}

export interface FireHydrant {
  id: string;
  label: string;
  lat: number;
  lng: number;
  mapX: number;
  mapY: number;
  pressurePsi: number;
  status: 'Active' | 'Low Pressure' | 'Maintenance';
}

export interface GuardianEvent {
  id: string;
  timestamp: string;
  attackType: 'XSS' | 'SQLi' | 'PathTraversal' | 'PromptInjection' | 'RateLimit' | 'AuthGuard';
  severity: 'High' | 'Medium' | 'Low';
  sourceIp: string;
  path: string;
  action: 'Blocked' | 'Sanitized' | 'Rate-Limited' | 'Verified';
  summary: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: string;
  action: string;
  target: string;
  outcome: 'Approved' | 'Blocked' | 'Updated' | 'Merged' | 'Closed' | 'Escalated';
}

export interface NlpIntakeResult {
  departmentId: DepartmentId;
  secondaryDepartments: DepartmentId[];
  normalizedTitle: string;
  translatedSummary: string;
  detectedLanguage: string;
  sentiment: 'Calm' | 'Concerned' | 'Urgent' | 'Panic';
  lifeThreatening: boolean;
  vulnerablePlaceDetected: boolean;
  requiresHumanApproval: boolean;
  humanApprovalReason?: string;
  priorityFactors: PriorityFactors;
  effortFactors: EffortFactors;
  priorityScore: number;
  priorityLevel: PriorityLevel;
  effortScore: number;
  keywords: string[];
  reasoning: string;
}

export interface RagSourceMeta {
  id: string;
  title: string;
  category: string;
  score: number;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'agent';
  text: string;
  outOfScope?: boolean;
  suggestedAgent?: string;
  engine?: string;
  sources?: RagSourceMeta[];
  timestamp: string;
}

export interface AgentChatLogEntry {
  id: string;
  timestamp: string;
  userId: string;
  userName: string;
  userEmail: string;
  userRole: string;
  agentId: string;
  agentName: string;
  userMessage: string;
  agentReply: string;
  outOfScope: boolean;
  suggestedAgent?: string;
}

export interface LoginLogEntry {
  id: string;
  timestamp: string;
  userId?: string;
  userName: string;
  email: string;
  role: string;
  departmentId?: DepartmentId;
  method: 'password' | 'google' | 'gmail_otp_signup';
  outcome: 'Success' | 'Failed';
  note?: string;
}
