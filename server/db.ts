import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AgentChatLogEntry,
  AuditEntry,
  EmailLogEntry,
  GuardianEvent,
  Incident,
  LoginLogEntry,
} from '../src/shared/types.ts';
import {
  calculateEffortScore,
  calculatePriorityScore,
  getPriorityLevel,
  getSlaTarget,
} from '../src/shared/scoring.ts';
import { hashOtp, hashPassword, verifyOtpHash, type StoredUserRecord } from './auth.ts';
import { EXTRA_DEPT_INCIDENTS } from './seedIncidents.ts';

interface PendingOtp {
  email: string;
  codeHash: string;
  codeSalt: string;
  purpose: 'signup' | 'reset';
  expiresAt: number;
  createdAt: number;
  attempts: number;
  used: boolean;
}

interface StoreShape {
  users: StoredUserRecord[];
  incidents: Incident[];
  guardianEvents: GuardianEvent[];
  auditLog: AuditEntry[];
  otps: PendingOtp[];
  emailLogs?: EmailLogEntry[];
  chatLogs?: AgentChatLogEntry[];
  loginLogs?: LoginLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'nagarsetu_store.json');

const IMG_WATER_SCHOOL = '/src/assets/images/report_water_leak_school_1798029592024.jpg';
const IMG_ROAD_POTHOLE = '/src/assets/images/report_road_pothole_1798029595403.jpg';
const IMG_STREETLIGHT = '/src/assets/images/report_streetlight_outage_1798029594016.jpg';
const IMG_GARBAGE = '/src/assets/images/report_garbage_overflow_1798029596141.jpg';
const IMG_FIRE_TRANSFORMER = '/src/assets/images/report_fire_hazard_proof_1798029595314.jpg';

function makeIncident(partial: Omit<Incident, 'priorityScore' | 'priorityLevel' | 'effortScore' | 'slaTargetLabel'>): Incident {
  const priorityScore = calculatePriorityScore(partial.priorityFactors);
  const effortScore = calculateEffortScore(partial.effortFactors);
  const priorityLevel = getPriorityLevel(priorityScore);
  return {
    ...partial,
    priorityScore,
    priorityLevel,
    effortScore,
    slaTargetLabel: getSlaTarget(priorityLevel, partial.lifeThreatening),
  };
}

const DEPT_SEED_ACCOUNTS: Array<{
  id: string;
  fullName: string;
  email: string;
  departmentId: NonNullable<StoredUserRecord['departmentId']>;
}> = [
  { id: 'usr_dept_water', fullName: 'Water & Drainage Dept', email: 'water.dept@gmail.com', departmentId: 'water' },
  { id: 'usr_dept_roads', fullName: 'Roads & Traffic Dept', email: 'roads.dept@gmail.com', departmentId: 'roads' },
  { id: 'usr_dept_electricity', fullName: 'Electricity & Streetlights Dept', email: 'electricity.dept@gmail.com', departmentId: 'electricity' },
  { id: 'usr_dept_sanitation', fullName: 'Sanitation & Garbage Dept', email: 'sanitation.dept@gmail.com', departmentId: 'sanitation' },
  { id: 'usr_dept_fire', fullName: 'Fire & Rescue Dept', email: 'fire.dept@gmail.com', departmentId: 'fire' },
  { id: 'usr_dept_health', fullName: 'Public Health Dept', email: 'health.dept@gmail.com', departmentId: 'health' },
  { id: 'usr_dept_police', fullName: 'Police & Public Safety Dept', email: 'police.dept@gmail.com', departmentId: 'police' },
  { id: 'usr_dept_environment', fullName: 'Environment & Air Dept', email: 'environment.dept@gmail.com', departmentId: 'environment' },
  { id: 'usr_dept_animals', fullName: 'Animal Welfare Dept', email: 'animals.dept@gmail.com', departmentId: 'animal_welfare' },
];

function buildSeedStore(): StoreShape {
  const demoPass = hashPassword('Nagar@2026');
  const users: StoredUserRecord[] = [
    {
      id: 'usr_citizen',
      fullName: 'Aarav Sharma',
      email: 'citizen.demo@gmail.com',
      passwordHash: demoPass.hash,
      passwordSalt: demoPass.salt,
      role: 'citizen',
      ward: 'Citywide',
      emailVerified: true,
      createdAt: '2026-12-01T08:00:00.000Z',
    },
    {
      id: 'usr_crew',
      fullName: 'Vikram Patel',
      email: 'crew.demo@gmail.com',
      passwordHash: demoPass.hash,
      passwordSalt: demoPass.salt,
      role: 'field_crew',
      departmentId: 'water',
      ward: 'Citywide',
      emailVerified: true,
      createdAt: '2026-12-01T08:05:00.000Z',
    },
    {
      id: 'usr_officer',
      fullName: 'Meera Nair',
      email: 'officer.water@gmail.com',
      passwordHash: demoPass.hash,
      passwordSalt: demoPass.salt,
      role: 'department_officer',
      departmentId: 'water',
      ward: 'Citywide',
      emailVerified: true,
      createdAt: '2026-12-01T08:10:00.000Z',
    },
    {
      id: 'usr_head',
      fullName: 'Rajesh Verma',
      email: 'head.water@gmail.com',
      passwordHash: demoPass.hash,
      passwordSalt: demoPass.salt,
      role: 'department_head',
      departmentId: 'water',
      ward: 'Citywide',
      emailVerified: true,
      createdAt: '2026-12-01T08:15:00.000Z',
    },
    ...DEPT_SEED_ACCOUNTS.map((acct, idx) => ({
      id: acct.id,
      fullName: acct.fullName,
      email: acct.email,
      passwordHash: demoPass.hash,
      passwordSalt: demoPass.salt,
      role: 'department_head' as const,
      departmentId: acct.departmentId,
      ward: 'Citywide',
      emailVerified: true,
      createdAt: `2026-12-01T08:${String(35 + idx).padStart(2, '0')}:00.000Z`,
    })),
    {
      id: 'usr_commissioner',
      fullName: 'Dr. Kavita Rao',
      email: 'commissioner.demo@gmail.com',
      passwordHash: demoPass.hash,
      passwordSalt: demoPass.salt,
      role: 'city_commissioner',
      ward: 'Citywide',
      emailVerified: true,
      createdAt: '2026-12-01T08:20:00.000Z',
    },
    {
      id: 'usr_admin',
      fullName: 'Keshav Singh Tomar',
      email: 'admin.nagarsetu@gmail.com',
      passwordHash: demoPass.hash,
      passwordSalt: demoPass.salt,
      role: 'admin',
      ward: 'Citywide',
      emailVerified: true,
      createdAt: '2026-12-01T08:25:00.000Z',
    },
    ...(process.env.DEV_EMAIL && process.env.DEV_PASSWORD
      ? (() => {
          const devHash = hashPassword(process.env.DEV_PASSWORD!);
          return [
            {
              id: 'usr_developer',
              fullName: 'Keshav Singh Tomar',
              displayName: 'Keshav Singh Tomar',
              email: process.env.DEV_EMAIL!.trim().toLowerCase(),
              passwordHash: devHash.hash,
              passwordSalt: devHash.salt,
              role: 'developer' as const,
              ward: 'Citywide',
              emailVerified: true,
              createdAt: '2026-12-01T08:30:00.000Z',
              tokenVersion: 1,
            },
          ];
        })()
      : []),
  ];

  const incidents: Incident[] = [
    // Exact worked example from the PDF: Priority 74.5 (High), Effort 57.5
    makeIncident({
      id: 'inc_001',
      ticketCode: 'NS-2026-101',
      title: 'Burst water main outside Govt. Higher Secondary School',
      description: 'Clean drinking water main is gushing across the school entrance lane, flooding the pedestrian footpath just before afternoon dispersal.',
      originalLanguage: 'English',
      departmentId: 'water',
      secondaryDepartments: ['roads', 'health'],
      ward: 'Ward 04',
      address: 'School Road, near Gate 2, Riverside',
      lat: 28.6212,
      lng: 77.2045,
      mapX: 38,
      mapY: 36,
      photoUrl: IMG_WATER_SCHOOL,
      citizenConfirmed: false,
      sensorConfirmed: true,
      sensorNote: 'Flow meter FM-04 spiked +340% at 09:14 AM',
      lifeThreatening: false,
      requiresHumanApproval: true,
      humanApprovalAction: 'Authorize 300mm main valve shutoff affecting 420 homes',
      status: 'awaiting_verification',
      proofPhotoUrl: IMG_WATER_SCHOOL,
      priorityFactors: {
        safety: 7,
        peopleAffected: 8,
        vulnerablePlaces: 9,
        escalationRisk: 8,
        timePending: 3,
        evidenceStrength: 9,
      },
      effortFactors: {
        complexity: 6,
        crewSkills: 5,
        equipmentCost: 6,
        departmentsInvolved: 7,
        repairTime: 5,
      },
      reporterId: 'usr_citizen',
      reporterName: 'Aarav Sharma',
      assignedCrewId: 'usr_crew',
      assignedCrewName: 'Vikram Patel (Rapid Hydro-2)',
      duplicateIds: ['inc_002'],
      mergedFromCodes: ['NS-2026-102'],
      rootCauseCluster: 'RC-HYDRO-04',
      checklist: [
        { id: 'c1', label: 'Isolate secondary school branch valve', done: true },
        { id: 'c2', label: 'Deploy orange perimeter cones & traffic marshal', done: true },
        { id: 'c3', label: 'Clamp burst pipe collar & test pressure', done: false },
      ],
      createdAt: '2026-12-23T02:15:00.000Z',
      updatedAt: '2026-12-23T04:10:00.000Z',
    }),
    makeIncident({
      id: 'inc_003',
      ticketCode: 'NS-2026-103',
      title: 'Overheating transformer box sparking near City Bakery shops',
      description: 'Heavy soot mark and crackling arc sparks seen on sidewalk transformer enclosure beside crowded bakery row. Smell of burnt insulation.',
      originalLanguage: 'English',
      departmentId: 'fire',
      secondaryDepartments: ['electricity', 'police'],
      ward: 'Ward 09',
      address: 'Bazaar Chowk, Old Market Row',
      lat: 28.6264,
      lng: 77.2212,
      mapX: 66,
      mapY: 33,
      photoUrl: IMG_FIRE_TRANSFORMER,
      citizenConfirmed: false,
      sensorConfirmed: true,
      sensorNote: 'Thermal relay TR-09 alerted 96°C casing spike',
      lifeThreatening: true,
      requiresHumanApproval: true,
      humanApprovalAction: 'Cut Feeder B3 power line & dispatch Fire Tender FT-02',
      status: 'emergency_bypass',
      priorityFactors: {
        safety: 10,
        peopleAffected: 9,
        vulnerablePlaces: 8,
        escalationRisk: 9,
        timePending: 2,
        evidenceStrength: 9,
      },
      effortFactors: {
        complexity: 7,
        crewSkills: 8,
        equipmentCost: 7,
        departmentsInvolved: 9,
        repairTime: 6,
      },
      reporterId: 'usr_citizen',
      reporterName: 'Sunita Joshi',
      assignedCrewName: 'Fire Engine Unit 02 + Lineman Squad',
      duplicateIds: [],
      mergedFromCodes: [],
      rootCauseCluster: 'RC-FIRE-09',
      checklist: [
        { id: 'c1', label: 'Evacuate adjacent bakery sidewalk (25m cordon)', done: true },
        { id: 'c2', label: 'Standby CO2/dry powder suppression unit', done: true },
        { id: 'c3', label: 'De-energize feeder with human officer sign-off', done: false },
      ],
      createdAt: '2026-12-23T04:05:00.000Z',
      updatedAt: '2026-12-23T04:18:00.000Z',
    }),
    makeIncident({
      id: 'inc_004',
      ticketCode: 'NS-2026-104',
      title: 'Deep rainwater pothole at arterial intersection crosswalk',
      description: 'Large crater holding rainwater causing sudden swerving of two-wheelers and school autos at peak hours.',
      originalLanguage: 'English',
      departmentId: 'roads',
      secondaryDepartments: ['police'],
      ward: 'Ward 06',
      address: 'Tech Corridor Cross, Ring Road East',
      lat: 28.6041,
      lng: 77.2412,
      mapX: 80,
      mapY: 68,
      photoUrl: IMG_ROAD_POTHOLE,
      citizenConfirmed: false,
      sensorConfirmed: true,
      sensorNote: 'Fleet bus telemetry logged 14 severe jolt events',
      lifeThreatening: false,
      requiresHumanApproval: false,
      status: 'assigned',
      priorityFactors: {
        safety: 7,
        peopleAffected: 9,
        vulnerablePlaces: 5,
        escalationRisk: 7,
        timePending: 7,
        evidenceStrength: 8,
      },
      effortFactors: {
        complexity: 5,
        crewSkills: 4,
        equipmentCost: 5,
        departmentsInvolved: 3,
        repairTime: 4,
      },
      reporterId: 'usr_citizen',
      reporterName: 'Rohan Kulkarni',
      assignedCrewName: 'Asphalt Hot-Mix Team A',
      duplicateIds: [],
      mergedFromCodes: ['NS-2026-098'],
      rootCauseCluster: 'RC-ROAD-06',
      checklist: [
        { id: 'c1', label: 'Pump out standing rainwater', done: true },
        { id: 'c2', label: 'Apply tack coat and hot-mix aggregate', done: false },
      ],
      createdAt: '2026-12-22T11:20:00.000Z',
      updatedAt: '2026-12-23T01:40:00.000Z',
    }),
    makeIncident({
      id: 'inc_005',
      ticketCode: 'NS-2026-105',
      title: 'Dark crosswalk after primary streetlight pole outage',
      description: 'Tall LED pole failed above pedestrian crossing leaving evening commuters invisible to turning vehicles.',
      originalLanguage: 'English',
      departmentId: 'electricity',
      secondaryDepartments: ['police'],
      ward: 'Ward 12',
      address: 'Station Plaza Avenue, Zone 12',
      lat: 28.6165,
      lng: 77.2121,
      mapX: 52,
      mapY: 42,
      photoUrl: IMG_STREETLIGHT,
      citizenConfirmed: false,
      sensorConfirmed: true,
      sensorNote: 'Smart pole PLC-124 offline since 18:40',
      lifeThreatening: false,
      requiresHumanApproval: false,
      status: 'in_progress',
      priorityFactors: {
        safety: 7,
        peopleAffected: 7,
        vulnerablePlaces: 6,
        escalationRisk: 6,
        timePending: 6,
        evidenceStrength: 8,
      },
      effortFactors: {
        complexity: 4,
        crewSkills: 5,
        equipmentCost: 3,
        departmentsInvolved: 2,
        repairTime: 3,
      },
      reporterId: 'usr_citizen',
      reporterName: 'Neha Verma',
      assignedCrewName: 'Bucket Truck Unit L-03',
      duplicateIds: [],
      mergedFromCodes: [],
      checklist: [
        { id: 'c1', label: 'Inspect feeder relay fuse', done: true },
        { id: 'c2', label: 'Swap faulty LED driver module', done: false },
      ],
      createdAt: '2026-12-22T19:05:00.000Z',
      updatedAt: '2026-12-23T03:00:00.000Z',
    }),
    makeIncident({
      id: 'inc_006',
      ticketCode: 'NS-2026-106',
      title: 'Overflowing solid waste collection bay near residential block',
      description: 'Four green waste bins are overflowing onto the sidewalk attracting stray dogs and obstructing pedestrians.',
      originalLanguage: 'English',
      departmentId: 'sanitation',
      secondaryDepartments: ['health', 'animal_welfare'],
      ward: 'Ward 01',
      address: 'Block C Concrete Bay, Central Civic',
      lat: 28.6139,
      lng: 77.2090,
      mapX: 48,
      mapY: 46,
      photoUrl: IMG_GARBAGE,
      citizenConfirmed: false,
      sensorConfirmed: true,
      sensorNote: 'Ultrasonic bin sensor SB-02 reports 97% fill',
      lifeThreatening: false,
      requiresHumanApproval: false,
      status: 'pending_review',
      priorityFactors: {
        safety: 4,
        peopleAffected: 6,
        vulnerablePlaces: 5,
        escalationRisk: 6,
        timePending: 8,
        evidenceStrength: 9,
      },
      effortFactors: {
        complexity: 2,
        crewSkills: 2,
        equipmentCost: 3,
        departmentsInvolved: 2,
        repairTime: 2,
      },
      reporterId: 'usr_citizen',
      reporterName: 'Ananya Sen',
      duplicateIds: [],
      mergedFromCodes: [],
      checklist: [
        { id: 'c1', label: 'Dispatch hydraulic compactor #04', done: false },
        { id: 'c2', label: 'Sanitize concrete bay after pickup', done: false },
      ],
      createdAt: '2026-12-21T16:40:00.000Z',
      updatedAt: '2026-12-22T22:10:00.000Z',
    }),
    // Duplicate candidate waiting to be merged into inc_001!
    makeIncident({
      id: 'inc_007',
      ticketCode: 'NS-2026-107',
      title: 'School gate par paani bhar gaya hai (water pipe leak)',
      description: 'School gate ke saamne subah se tez paani beh raha hai, bacchon ko chalne mein dikkat ho rahi hai.',
      originalLanguage: 'Hinglish',
      translatedSummary: 'Heavy water flow in front of the school gate since morning, making it hard for children to walk.',
      departmentId: 'water',
      secondaryDepartments: ['roads'],
      ward: 'Riverside',
      address: 'Govt. School Front Gate, Riverside',
      lat: 28.6215,
      lng: 77.2049,
      mapX: 40,
      mapY: 38,
      photoUrl: IMG_WATER_SCHOOL,
      citizenConfirmed: false,
      sensorConfirmed: true,
      sensorNote: 'Likely duplicate of NS-2026-101 (42m distance)',
      lifeThreatening: false,
      requiresHumanApproval: false,
      status: 'pending_review',
      priorityFactors: {
        safety: 7,
        peopleAffected: 8,
        vulnerablePlaces: 9,
        escalationRisk: 7,
        timePending: 2,
        evidenceStrength: 8,
      },
      effortFactors: {
        complexity: 5,
        crewSkills: 5,
        equipmentCost: 5,
        departmentsInvolved: 4,
        repairTime: 4,
      },
      reporterId: 'usr_citizen',
      reporterName: 'Deepak Mishra',
      duplicateIds: [],
      mergedFromCodes: [],
      rootCauseCluster: 'RC-HYDRO-04',
      checklist: [{ id: 'c1', label: 'Review for merge into NS-2026-101', done: false }],
      createdAt: '2026-12-23T03:00:00.000Z',
      updatedAt: '2026-12-23T03:00:00.000Z',
    }),
    makeIncident({
      id: 'inc_008',
      ticketCode: 'NS-2026-108',
      title: 'Stagnant drainage culvert behind Riverside clinic',
      description: 'Standing murky water attracting mosquitoes right behind the outpatient clinic wing.',
      originalLanguage: 'English',
      departmentId: 'health',
      secondaryDepartments: ['water', 'sanitation'],
      ward: 'Riverside',
      address: 'Depot Lane, Riverside Clinic',
      lat: 28.5998,
      lng: 77.1980,
      mapX: 31,
      mapY: 61,
      citizenConfirmed: false,
      sensorConfirmed: false,
      lifeThreatening: false,
      requiresHumanApproval: false,
      status: 'assigned',
      priorityFactors: {
        safety: 6,
        peopleAffected: 7,
        vulnerablePlaces: 9,
        escalationRisk: 8,
        timePending: 6,
        evidenceStrength: 6,
      },
      effortFactors: {
        complexity: 4,
        crewSkills: 4,
        equipmentCost: 4,
        departmentsInvolved: 6,
        repairTime: 4,
      },
      reporterId: 'usr_citizen',
      reporterName: 'Farhan Khan',
      assignedCrewName: 'Vector Control Fogging Team 1',
      duplicateIds: [],
      mergedFromCodes: [],
      rootCauseCluster: 'RC-HYDRO-04',
      checklist: [
        { id: 'c1', label: 'Clear silt obstruction in culvert', done: true },
        { id: 'c2', label: 'Run larvicide & evening fogging pass', done: false },
      ],
      createdAt: '2026-12-21T09:10:00.000Z',
      updatedAt: '2026-12-22T15:30:00.000Z',
    }),
    makeIncident({
      id: 'inc_009',
      ticketCode: 'NS-2026-109',
      title: 'Blocked fire hydrant H-07 with low pressure drop',
      description: 'Parked delivery vans and debris blocking hydrant access beside timber shops; telemetry reads 28 PSI.',
      originalLanguage: 'English',
      departmentId: 'fire',
      secondaryDepartments: ['police', 'water'],
      ward: 'Ward 09',
      address: 'Timber Lane, Old Market',
      lat: 28.6289,
      lng: 77.2245,
      mapX: 72,
      mapY: 28,
      citizenConfirmed: false,
      sensorConfirmed: true,
      sensorNote: 'Hydrant pressure transducer dropped to 28 PSI',
      lifeThreatening: false,
      requiresHumanApproval: true,
      humanApprovalAction: 'Issue immediate tow & valve line boost order',
      status: 'pending_review',
      priorityFactors: {
        safety: 9,
        peopleAffected: 8,
        vulnerablePlaces: 6,
        escalationRisk: 8,
        timePending: 5,
        evidenceStrength: 9,
      },
      effortFactors: {
        complexity: 5,
        crewSkills: 6,
        equipmentCost: 5,
        departmentsInvolved: 7,
        repairTime: 4,
      },
      reporterId: 'usr_citizen',
      reporterName: 'Harpreet Singh',
      duplicateIds: [],
      mergedFromCodes: [],
      checklist: [{ id: 'c1', label: 'Restore 60+ PSI & clear access bay', done: false }],
      createdAt: '2026-12-22T14:20:00.000Z',
      updatedAt: '2026-12-23T02:15:00.000Z',
    }),
    makeIncident({
      id: 'inc_010',
      ticketCode: 'NS-2026-110',
      title: 'PM2.5 construction dust plume without mist barriers',
      description: 'Demolition debris truck dumping uncovered rubble near residential towers; Sensor A-09 jumped to 268 AQI.',
      originalLanguage: 'English',
      departmentId: 'environment',
      secondaryDepartments: ['roads'],
      ward: 'Ward 14',
      address: 'Metro Site Gate 2, West Bypass',
      lat: 28.6025,
      lng: 77.2280,
      mapX: 64,
      mapY: 72,
      citizenConfirmed: false,
      sensorConfirmed: true,
      sensorNote: 'AQI monitor A-09 peaked at 268 ug/m3',
      lifeThreatening: false,
      requiresHumanApproval: false,
      status: 'in_progress',
      priorityFactors: {
        safety: 6,
        peopleAffected: 9,
        vulnerablePlaces: 7,
        escalationRisk: 7,
        timePending: 5,
        evidenceStrength: 9,
      },
      effortFactors: {
        complexity: 4,
        crewSkills: 4,
        equipmentCost: 6,
        departmentsInvolved: 4,
        repairTime: 5,
      },
      reporterId: 'usr_citizen',
      reporterName: 'Priya Menon',
      assignedCrewName: 'Anti-Smog Mist Unit 02',
      duplicateIds: [],
      mergedFromCodes: [],
      checklist: [
        { id: 'c1', label: 'Deploy mist cannon on downwind edge', done: true },
        { id: 'c2', label: 'Issue dust-cover compliance notice', done: false },
      ],
      createdAt: '2026-12-22T07:45:00.000Z',
      updatedAt: '2026-12-23T01:10:00.000Z',
    }),
    makeIncident({
      id: 'inc_011',
      ticketCode: 'NS-2026-111',
      title: 'Emergency lane blocked by illegal evening stalls',
      description: 'Ambulance turning arc restricted near Night Market east entrance during peak hours.',
      originalLanguage: 'English',
      departmentId: 'police',
      secondaryDepartments: ['roads'],
      ward: 'Ward 12',
      address: 'Night Market East Gate',
      lat: 28.6194,
      lng: 77.2314,
      mapX: 74,
      mapY: 48,
      citizenConfirmed: false,
      sensorConfirmed: false,
      lifeThreatening: false,
      requiresHumanApproval: true,
      humanApprovalAction: 'Approve joint encroachment clearing shift',
      status: 'pending_review',
      priorityFactors: {
        safety: 7,
        peopleAffected: 8,
        vulnerablePlaces: 6,
        escalationRisk: 7,
        timePending: 4,
        evidenceStrength: 6,
      },
      effortFactors: {
        complexity: 5,
        crewSkills: 6,
        equipmentCost: 3,
        departmentsInvolved: 6,
        repairTime: 5,
      },
      reporterId: 'usr_citizen',
      reporterName: 'Arjun Mehta',
      duplicateIds: [],
      mergedFromCodes: [],
      checklist: [{ id: 'c1', label: 'Verify emergency clearance markings', done: false }],
      createdAt: '2026-12-22T20:10:00.000Z',
      updatedAt: '2026-12-23T02:00:00.000Z',
    }),
    makeIncident({
      id: 'inc_012',
      ticketCode: 'NS-2026-112',
      title: 'Injured stray dog sheltering near Sector 7 bus bay',
      description: 'Limping dog with leg wound sitting close to moving traffic curb; needs humane rescue van.',
      originalLanguage: 'English',
      departmentId: 'animal_welfare',
      secondaryDepartments: [],
      ward: 'Ward 01',
      address: 'Sector 7 Bus Stop, Ring Road',
      lat: 28.5982,
      lng: 77.1912,
      mapX: 25,
      mapY: 66,
      citizenConfirmed: false,
      sensorConfirmed: false,
      lifeThreatening: false,
      requiresHumanApproval: false,
      status: 'assigned',
      priorityFactors: {
        safety: 5,
        peopleAffected: 4,
        vulnerablePlaces: 3,
        escalationRisk: 6,
        timePending: 4,
        evidenceStrength: 7,
      },
      effortFactors: {
        complexity: 3,
        crewSkills: 5,
        equipmentCost: 3,
        departmentsInvolved: 1,
        repairTime: 3,
      },
      reporterId: 'usr_citizen',
      reporterName: 'Kavya Rao',
      assignedCrewName: 'Humane Rescue Van A-01',
      duplicateIds: [],
      mergedFromCodes: [],
      checklist: [{ id: 'c1', label: 'Safely transport to municipal shelter vet', done: false }],
      createdAt: '2026-12-23T00:30:00.000Z',
      updatedAt: '2026-12-23T03:30:00.000Z',
    }),
    makeIncident({
      id: 'inc_013',
      ticketCode: 'NS-2026-113',
      title: 'Silent-area pressure loss on East Colony main feeder',
      description: 'Automated alert: flow drop of 32% overnight with only 1 citizen call — proactive inspection scheduled.',
      originalLanguage: 'English',
      departmentId: 'water',
      secondaryDepartments: [],
      ward: 'East Colony',
      address: 'East Colony Line 4',
      lat: 28.6095,
      lng: 77.2355,
      mapX: 84,
      mapY: 54,
      citizenConfirmed: true,
      sensorConfirmed: true,
      sensorNote: 'Restored to nominal 54 PSI after seal replacement',
      lifeThreatening: false,
      requiresHumanApproval: false,
      status: 'closed',
      proofPhotoUrl: IMG_WATER_SCHOOL,
      priorityFactors: {
        safety: 4,
        peopleAffected: 6,
        vulnerablePlaces: 4,
        escalationRisk: 6,
        timePending: 2,
        evidenceStrength: 9,
      },
      effortFactors: {
        complexity: 4,
        crewSkills: 4,
        equipmentCost: 4,
        departmentsInvolved: 1,
        repairTime: 3,
      },
      reporterId: 'usr_officer',
      reporterName: 'IoT Twin Sensor',
      assignedCrewName: 'Vikram Patel (Rapid Hydro-2)',
      duplicateIds: [],
      mergedFromCodes: [],
      checklist: [{ id: 'c1', label: 'Replace gasket & verify pressure log', done: true }],
      createdAt: '2026-12-20T05:00:00.000Z',
      updatedAt: '2026-12-21T14:20:00.000Z',
    }),
    ...EXTRA_DEPT_INCIDENTS,
  ];

  const guardianEvents: GuardianEvent[] = [
    {
      id: 'grd_init1',
      timestamp: '2026-12-23T04:12:00.000Z',
      attackType: 'XSS',
      severity: 'High',
      sourceIp: '203.0.113.42',
      path: '/api/incidents',
      action: 'Blocked',
      summary: 'Script tag injection intercepted on complaint description field.',
    },
    {
      id: 'grd_init2',
      timestamp: '2026-12-23T03:54:00.000Z',
      attackType: 'SQLi',
      severity: 'High',
      sourceIp: '198.51.100.17',
      path: '/api/auth/login',
      action: 'Blocked',
      summary: 'Boolean tautology login bypass attempt neutralized safely.',
    },
    {
      id: 'grd_init3',
      timestamp: '2026-12-23T03:20:00.000Z',
      attackType: 'PromptInjection',
      severity: 'Medium',
      sourceIp: '192.0.2.88',
      path: '/api/ai/chat',
      action: 'Blocked',
      summary: 'Attempt to override AquaBot scope rules halted by Guardian filter.',
    },
  ];

  const auditLog: AuditEntry[] = [
    {
      id: 'aud_1',
      timestamp: '2026-12-23T04:18:00.000Z',
      actor: 'ApexRescue (Emergency Agent)',
      role: 'AI Agent',
      action: 'Bypassed normal rating queue for live transformer sparking',
      target: 'NS-2026-103',
      outcome: 'Escalated',
    },
    {
      id: 'aud_2',
      timestamp: '2026-12-23T04:10:00.000Z',
      actor: 'Vikram Patel',
      role: 'field_crew',
      action: 'Uploaded proof-of-work photo awaiting citizen confirmation',
      target: 'NS-2026-101',
      outcome: 'Updated',
    },
    {
      id: 'aud_3',
      timestamp: '2026-12-23T02:45:00.000Z',
      actor: 'LinkBot (Root-Cause Agent)',
      role: 'AI Agent',
      action: 'Flagged NS-2026-107 as duplicate candidate for NS-2026-101 (42m apart)',
      target: 'RC-HYDRO-04',
      outcome: 'Updated',
    },
  ];

  return { users, incidents, guardianEvents, auditLog, otps: [] };
}

let storeCache: StoreShape | null = null;

function ensureLoaded(): StoreShape {
  if (storeCache) return storeCache;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(STORE_PATH)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')) as StoreShape;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.incidents)) {
        let changed = false;
        const demoPass = hashPassword('Nagar@2026');
        // Never re-seed the old public developer.nagarsetu@gmail.com demo account.
        // Only ensure a developer account from DEV_EMAIL/DEV_PASSWORD env vars when provided.
        const envDevEmail = process.env.DEV_EMAIL?.trim().toLowerCase();
        const envDevPassword = process.env.DEV_PASSWORD;
        if (envDevEmail && envDevPassword && !parsed.users.some((u) => u.email.toLowerCase() === envDevEmail)) {
          const devHash = hashPassword(envDevPassword);
          parsed.users.push({
            id: 'usr_developer',
            fullName: 'Keshav Singh Tomar',
            displayName: 'Keshav Singh Tomar',
            email: envDevEmail,
            passwordHash: devHash.hash,
            passwordSalt: devHash.salt,
            role: 'developer',
            ward: 'Citywide',
            emailVerified: true,
            createdAt: new Date().toISOString(),
            tokenVersion: 1,
          });
          changed = true;
        }
        // Preserve & backfill past login events from auditLog into dedicated persistent loginLogs
        if (!Array.isArray(parsed.loginLogs)) {
          parsed.loginLogs = [];
          changed = true;
        }
        if (parsed.loginLogs.length === 0 && Array.isArray(parsed.auditLog)) {
          const pastLogins = parsed.auditLog.filter((a) =>
            /signed in|registered new gmail/i.test(a.action),
          );
          for (const a of pastLogins) {
            const matchedUser = parsed.users.find(
              (u) => u.email.toLowerCase() === String(a.target || '').toLowerCase(),
            );
            parsed.loginLogs.push({
              id: `lgn_bf_${a.id}`,
              timestamp: a.timestamp,
              userId: matchedUser?.id,
              userName: a.actor,
              email: a.target,
              role: a.role,
              departmentId: matchedUser?.departmentId,
              method: /google/i.test(a.action)
                ? 'google'
                : /registered/i.test(a.action)
                  ? 'gmail_otp_signup'
                  : 'password',
              outcome: a.outcome === 'Blocked' ? 'Failed' : 'Success',
              note: a.action,
            });
          }
          if (pastLogins.length > 0) changed = true;
        }
        if (!Array.isArray(parsed.chatLogs)) {
          parsed.chatLogs = [];
          changed = true;
        }
        for (const acct of DEPT_SEED_ACCOUNTS) {
          if (!parsed.users.some((u) => u.email.toLowerCase() === acct.email.toLowerCase())) {
            parsed.users.push({
              id: acct.id,
              fullName: acct.fullName,
              email: acct.email,
              passwordHash: demoPass.hash,
              passwordSalt: demoPass.salt,
              role: 'department_head',
              departmentId: acct.departmentId,
              ward: 'Citywide',
              emailVerified: true,
              createdAt: new Date().toISOString(),
            });
            changed = true;
          }
        }
        // Clean legacy Ward XX text inside persisted seeded incident titles/addresses
        for (const inc of parsed.incidents) {
          if (typeof inc.title === 'string' && /Ward \d+/i.test(inc.title)) {
            inc.title = inc.title
              .replace(/behind Ward 04 clinic/gi, 'behind Riverside clinic')
              .replace(/on Ward 14 main feeder/gi, 'on East Colony main feeder');
            changed = true;
          }
          if (typeof inc.address === 'string' && /Ward \d+/i.test(inc.address)) {
            inc.address = inc.address
              .replace(/,?\s*Ward 04/gi, ', Riverside')
              .replace(/,?\s*Ward 14/gi, '')
              .replace(/,\s*Riverside,\s*Riverside/gi, ', Riverside');
            changed = true;
          }
        }
        for (const extra of EXTRA_DEPT_INCIDENTS) {
          if (!parsed.incidents.some((i) => i.id === extra.id)) {
            parsed.incidents.push(extra);
            changed = true;
          }
        }
        storeCache = parsed;
        if (changed) {
          persist();
        }
        return storeCache;
      }
    } catch {
      // Fall through to fresh seed if corrupted
    }
  }
  storeCache = buildSeedStore();
  persist();
  return storeCache;
}

function persist(): void {
  if (!storeCache) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmp = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(storeCache, null, 2), 'utf8');
  fs.renameSync(tmp, STORE_PATH);
}

export const db = {
  getUsers(): StoredUserRecord[] {
    return ensureLoaded().users;
  },
  findUserByEmail(email: string): StoredUserRecord | undefined {
    const normalized = email.trim().toLowerCase();
    return ensureLoaded().users.find((u) => u.email.toLowerCase() === normalized);
  },
  findUserById(id: string): StoredUserRecord | undefined {
    return ensureLoaded().users.find((u) => u.id === id);
  },
  addUser(user: StoredUserRecord): StoredUserRecord {
    const s = ensureLoaded();
    s.users.push(user);
    persist();
    return user;
  },
  updateUser(id: string, patch: Partial<StoredUserRecord>): StoredUserRecord | null {
    const s = ensureLoaded();
    const u = s.users.find((item) => item.id === id);
    if (!u) return null;
    Object.assign(u, patch);
    persist();
    return u;
  },
  deleteUser(id: string): boolean {
    const s = ensureLoaded();
    const before = s.users.length;
    s.users = s.users.filter((item) => item.id !== id);
    if (s.users.length !== before) {
      persist();
      return true;
    }
    return false;
  },
  getOtpCooldownSeconds(email: string, purpose: 'signup' | 'reset'): number {
    const s = ensureLoaded();
    const normalized = email.trim().toLowerCase();
    const latest = s.otps.find((o) => o.email === normalized && o.purpose === purpose && !o.used);
    if (!latest || !latest.createdAt) return 0;
    const elapsedMs = Date.now() - latest.createdAt;
    const cooldownMs = 30 * 1000;
    return elapsedMs < cooldownMs ? Math.ceil((cooldownMs - elapsedMs) / 1000) : 0;
  },
  saveOtp(email: string, code: string, purpose: 'signup' | 'reset'): void {
    const s = ensureLoaded();
    const normalized = email.trim().toLowerCase();
    s.otps = s.otps.filter((o) => !(o.email === normalized && o.purpose === purpose));
    const { hash, salt } = hashOtp(code);
    s.otps.push({
      email: normalized,
      codeHash: hash,
      codeSalt: salt,
      purpose,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
      used: false,
    });
    persist();
  },
  consumeOtp(
    email: string,
    code: string,
    purpose: 'signup' | 'reset',
  ): { ok: boolean; error?: string } {
    const s = ensureLoaded();
    const normalized = email.trim().toLowerCase();
    const found = s.otps.find(
      (o) => o.email === normalized && o.purpose === purpose && !o.used,
    );
    if (!found) {
      return { ok: false, error: 'No active verification code found. Please request a new code.' };
    }
    if (found.expiresAt <= Date.now()) {
      found.used = true;
      persist();
      return { ok: false, error: 'This code has expired. Please request a new code.' };
    }
    if ((found.attempts || 0) >= 5) {
      found.used = true;
      persist();
      return { ok: false, error: 'Too many wrong attempts. Please request a fresh code.' };
    }
    if (!found.codeHash || !found.codeSalt || !verifyOtpHash(code, found.codeHash, found.codeSalt)) {
      found.attempts = (found.attempts || 0) + 1;
      persist();
      const left = Math.max(0, 5 - found.attempts);
      return {
        ok: false,
        error:
          left > 0
            ? `Incorrect verification code. ${left} attempt${left === 1 ? '' : 's'} remaining.`
            : 'Too many wrong attempts. Please request a fresh code.',
      };
    }
    found.used = true;
    persist();
    return { ok: true };
  },
  getEmailLogs(): EmailLogEntry[] {
    const s = ensureLoaded();
    if (!Array.isArray(s.emailLogs)) s.emailLogs = [];
    return s.emailLogs;
  },
  addEmailLog(entry: Omit<EmailLogEntry, 'id' | 'timestamp'>): EmailLogEntry {
    const s = ensureLoaded();
    if (!Array.isArray(s.emailLogs)) s.emailLogs = [];
    const full: EmailLogEntry = {
      ...entry,
      id: `eml_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
    };
    s.emailLogs.unshift(full);
    if (s.emailLogs.length > 100) {
      s.emailLogs = s.emailLogs.slice(0, 100);
    }
    persist();
    return full;
  },
  getChatLogs(): AgentChatLogEntry[] {
    const s = ensureLoaded();
    if (!Array.isArray(s.chatLogs)) s.chatLogs = [];
    return s.chatLogs;
  },
  addChatLog(entry: Omit<AgentChatLogEntry, 'id' | 'timestamp'>): AgentChatLogEntry {
    const s = ensureLoaded();
    if (!Array.isArray(s.chatLogs)) s.chatLogs = [];
    const full: AgentChatLogEntry = {
      ...entry,
      id: `chl_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
    };
    s.chatLogs.unshift(full);
    if (s.chatLogs.length > 5000) {
      s.chatLogs = s.chatLogs.slice(0, 5000);
    }
    persist();
    return full;
  },
  getLoginLogs(): LoginLogEntry[] {
    const s = ensureLoaded();
    if (!Array.isArray(s.loginLogs)) s.loginLogs = [];
    return s.loginLogs;
  },
  addLoginLog(entry: Omit<LoginLogEntry, 'id' | 'timestamp'>): LoginLogEntry {
    const s = ensureLoaded();
    if (!Array.isArray(s.loginLogs)) s.loginLogs = [];
    const full: LoginLogEntry = {
      ...entry,
      id: `lgn_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
    };
    s.loginLogs.unshift(full);
    if (s.loginLogs.length > 2000) {
      s.loginLogs = s.loginLogs.slice(0, 2000);
    }
    persist();
    return full;
  },
  getIncidents(): Incident[] {
    return ensureLoaded().incidents;
  },
  findIncident(id: string): Incident | undefined {
    return ensureLoaded().incidents.find((i) => i.id === id);
  },
  addIncident(incident: Incident): Incident {
    const s = ensureLoaded();
    s.incidents.unshift(incident);
    persist();
    return incident;
  },
  updateIncident(id: string, patch: Partial<Incident>): Incident | null {
    const s = ensureLoaded();
    const inc = s.incidents.find((i) => i.id === id);
    if (!inc) return null;
    Object.assign(inc, patch, { updatedAt: new Date().toISOString() });
    persist();
    return inc;
  },
  deleteIncident(id: string): boolean {
    const s = ensureLoaded();
    const before = s.incidents.length;
    s.incidents = s.incidents.filter((i) => i.id !== id);
    if (s.incidents.length !== before) {
      persist();
      return true;
    }
    return false;
  },
  getGuardianEvents(): GuardianEvent[] {
    return ensureLoaded().guardianEvents;
  },
  addGuardianEvent(event: GuardianEvent): void {
    const s = ensureLoaded();
    s.guardianEvents.unshift(event);
    if (s.guardianEvents.length > 80) {
      s.guardianEvents = s.guardianEvents.slice(0, 80);
    }
    persist();
  },
  getAuditLog(): AuditEntry[] {
    return ensureLoaded().auditLog;
  },
  addAudit(entry: Omit<AuditEntry, 'id' | 'timestamp'>): AuditEntry {
    const s = ensureLoaded();
    const full: AuditEntry = {
      ...entry,
      id: `aud_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
    };
    s.auditLog.unshift(full);
    if (s.auditLog.length > 2000) {
      s.auditLog = s.auditLog.slice(0, 2000);
    }
    persist();
    return full;
  },
};
