export interface PoliceWatchlistRecord {
  id: string;
  caseCode: string;
  aliasName: string;
  offenseCategory: string;
  riskLevel: 'High' | 'Medium' | 'Low';
  status: 'Wanted' | 'Under Watch' | 'Detained';
  lastSeenZone: string;
  lastSeenDate: string;
  assignedUnit: string;
  linkedTicket?: string;
  notes: string;
}

/**
 * Fictional sample watchlist records strictly for NagarSetu's Police & Public Safety demo dashboard.
 * All names, case codes, and incidents are invented demo entries.
 */
export const POLICE_WATCHLIST_RECORDS: PoliceWatchlistRecord[] = [
  {
    id: 'pw_01',
    caseCode: 'PL-2026-401',
    aliasName: 'Raju "Cable" Verma (Demo)',
    offenseCategory: 'Public Copper & Transformer Theft',
    riskLevel: 'High',
    status: 'Wanted',
    lastSeenZone: 'Old Market',
    lastSeenDate: '2026-12-22',
    assignedUnit: 'Night Patrol SUV-02',
    linkedTicket: 'NS-2026-103',
    notes: 'Suspected of tampering with feeder junction locks during evening outages; CCTV clip matched near Bazaar Chowk.',
  },
  {
    id: 'pw_02',
    caseCode: 'PL-2026-402',
    aliasName: 'Vikky S. (Demo)',
    offenseCategory: 'Hit-and-Run / Rash Driving',
    riskLevel: 'High',
    status: 'Wanted',
    lastSeenZone: 'Riverside',
    lastSeenDate: '2026-12-23',
    assignedUnit: 'Traffic Enforcement Bike Unit 2',
    linkedTicket: 'NS-2026-137',
    notes: 'Unregistered white hatchback spotted speeding past School Road dispersal zone; partial plate logged by radar.',
  },
  {
    id: 'pw_03',
    caseCode: 'PL-2026-403',
    aliasName: 'Mohan "Scrap" Das (Demo)',
    offenseCategory: 'Illegal Toxic Waste & Tire Burning',
    riskLevel: 'Medium',
    status: 'Under Watch',
    lastSeenZone: 'West Bypass',
    lastSeenDate: '2026-12-22',
    assignedUnit: 'Beat Patrol Unit 05',
    linkedTicket: 'NS-2026-139',
    notes: 'Repeat offender flagged jointly with Air & Eco Dept for late-night rubber burning along Canal Bank.',
  },
  {
    id: 'pw_04',
    caseCode: 'PL-2026-404',
    aliasName: 'Karan B. (Demo)',
    offenseCategory: 'Online UPI / Civic Fee Phishing',
    riskLevel: 'High',
    status: 'Under Watch',
    lastSeenZone: 'Tech Corridor',
    lastSeenDate: '2026-12-21',
    assignedUnit: 'Cyber Cell Desk (1930)',
    notes: 'Multiple citizen reports of fake QR stickers claiming municipal water bill penalties. Escalated to Cyber Cell.',
  },
  {
    id: 'pw_05',
    caseCode: 'PL-2026-405',
    aliasName: 'Sandeep "Rider" K. (Demo)',
    offenseCategory: 'Late-Night Chain Snatching Alerts',
    riskLevel: 'High',
    status: 'Wanted',
    lastSeenZone: 'Station Plaza',
    lastSeenDate: '2026-12-22',
    assignedUnit: 'Women Safety Patrol SUV-04',
    linkedTicket: 'NS-2026-135',
    notes: 'Targeted dark pedestrian subway corridor when CCTV CAM-114 went offline; beat patrol pair stationed.',
  },
  {
    id: 'pw_06',
    caseCode: 'PL-2026-406',
    aliasName: 'Rakesh T. (Demo)',
    offenseCategory: 'Emergency Lane Encroachment',
    riskLevel: 'Medium',
    status: 'Under Watch',
    lastSeenZone: 'Old Market',
    lastSeenDate: '2026-12-22',
    assignedUnit: 'Night Market Squad',
    linkedTicket: 'NS-2026-111',
    notes: 'Organizing unauthorized evening stalls blocking ambulance turning arc after prior written warnings.',
  },
  {
    id: 'pw_07',
    caseCode: 'PL-2026-407',
    aliasName: 'Ajay "Sound" P. (Demo)',
    offenseCategory: 'Noise Ordinance Repeat Violation',
    riskLevel: 'Low',
    status: 'Detained',
    lastSeenZone: 'East Colony',
    lastSeenDate: '2026-12-21',
    assignedUnit: 'Night Patrol SUV-02',
    linkedTicket: 'NS-2026-138',
    notes: 'Equipment seized after exceeding 94 dB past quiet hours; awaiting magistrate clearance.',
  },
  {
    id: 'pw_08',
    caseCode: 'PL-2026-408',
    aliasName: 'Dinesh M. (Demo)',
    offenseCategory: 'Abandoned Vehicle / Forged Plate',
    riskLevel: 'Medium',
    status: 'Detained',
    lastSeenZone: 'Central Civic',
    lastSeenDate: '2026-12-20',
    assignedUnit: 'Civic Bank Beat Officer',
    linkedTicket: 'NS-2026-136',
    notes: 'Scooter impounded outside bank ATM lane after chassis mismatch check; under verification.',
  },
];
