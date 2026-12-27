/**
 * Large structured domain knowledge base used to ground every NagarSetu AI agent
 * so responses stick directly to the user's exact question with real numbers, rules, and SOPs.
 */

export interface AgentKnowledgeEntry {
  facts: string[];
  procedures: string[];
  helplines: string[];
  faqs: Array<{ q: string; a: string }>;
}

/**
 * Shared conversational, identity, greeting, platform, and general civic Q&A dataset
 * indexed for EVERY NagarSetu robot so users always receive warm, accurate answers
 * regardless of how they phrase a question.
 */
export const CONVERSATIONAL_KNOWLEDGE: Array<{
  title: string;
  category: 'Conversation' | 'Identity' | 'Platform' | 'FAQ';
  text: string;
}> = [
  {
    title: 'Greetings & Small Talk',
    category: 'Conversation',
    text: 'When a user says hi, hello, hey, namaste, good morning, good evening, how are you, kya haal hai, kaise ho, salam, or starts casual conversation, respond warmly, briefly mention you are ready to help with questions or city issues, and invite them to ask anything.',
  },
  {
    title: 'Thanks, Praise & Farewells',
    category: 'Conversation',
    text: 'When a user says thank you, thanks, shukriya, dhanyawad, great job, awesome, nice, ok, okay, bye, goodbye, or alvida, respond warmly and politely, offer help anytime they need NagarSetu again.',
  },
  {
    title: 'About NagarSetu Platform',
    category: 'Platform',
    text: 'NagarSetu ("One City, One Platform, Every Problem") is an AI-powered smart city civic management platform that connects citizens, field crews, 9 municipal departments, city leadership, and developers in one unified workspace.',
  },
  {
    title: 'Creator & Project Credit',
    category: 'Platform',
    text: 'NagarSetu was designed and built by Keshav Singh Tomar ("developed by KESHAV SINGH TOMAR"), combining modern React/TypeScript UI, Python backend blueprints, 3D fleet visualization, role-based security, RAG-grounded AI robots, and real-time civic tracking.',
  },
  {
    title: 'All 11 NagarSetu AI Robots Directory',
    category: 'Identity',
    text: 'NagarSetu features 2 platform guides — SetuGuide (website navigation, login, profile, roles, helplines, general chat) and IntakeBot (filing complaints, multilingual NLP, priority/effort scoring, photos & GPS) — plus 9 specialized department robots: AquaBot (Water & Drainage), Roady (Roads & Traffic), VoltBot (Electricity & Streetlights), CleanBot (Sanitation & Garbage), FireBot (Fire & Rescue), MediBot (Public Health), PoliceBot (Police & Public Safety), EcoBot (Environment & Air), and PawBot (Animal Welfare).',
  },
  {
    title: 'User Accounts & Individual Profiles',
    category: 'Platform',
    text: 'Every logged-in user has their own individual NagarSetu Profile page (accessible via the avatar circle in the top-right header) with three tabs: Profile & Info (custom photo avatar, full name, display name, username, ward, phone, preferred language, default street address that auto-fills new reports, short bio, 8 gradient cover themes), My Complaints (personal filed ticket history & stats), and Security & Privacy (email/resolution notification toggles, change password, export my data as JSON, delete my account).',
  },
  {
    title: 'Privacy, Security & Login Options',
    category: 'Platform',
    text: 'Users can sign in via Gmail + password, Google Sign-In, or create a verified Gmail account with 6-digit OTP verification and Forgot Password reset. No government ID is required for citizen profiles. Guardian AI Shield protects all APIs against XSS, SQLi, path traversal, and rate abuse.',
  },
  {
    title: 'Multilingual & Conversational Support',
    category: 'Conversation',
    text: 'Every NagarSetu robot understands and responds smoothly in English, Hindi, Hinglish, and regional Indian phrasing. Users can ask naturally in any style — short phrases, casual questions, formal queries, follow-ups, or "tell me about you".',
  },
  {
    title: 'How Referral Between Robots Works',
    category: 'Conversation',
    text: 'Every robot stays friendly and answers conversational, identity, platform, and general questions directly. Only when a user wants specialized live department data, tickets, watchlist records, or deep technical SOPs belonging to another department does the robot answer briefly what it knows and politely point them directly to the best specialist robot.',
  },
  {
    title: 'Priority & Effort Scoring Explained Simply',
    category: 'FAQ',
    text: 'Priority Score (0-100): safety danger 30%, people affected 20%, vulnerable places like schools/hospitals 15%, escalation risk 15%, time pending 10%, evidence strength 10%. Critical (75-100) dispatches immediately; High (50-74) within 24h; Medium (25-49) within 3 days; Low (0-24) planned maintenance. Effort Score (0-100) estimates repair complexity, crew skill, equipment cost, departments needed, and time — and never lowers priority.',
  },
  {
    title: 'Dual-Gate Proof-Based Closure',
    category: 'FAQ',
    text: 'No complaint can be marked Closed on NagarSetu without two confirmations: (1) a completion proof photo uploaded by the repair crew AND (2) either citizen confirmation or an automated IoT sensor confirmation verifying the fix.',
  },
  {
    title: 'Emergency Reporting (Fire & Accident Without Login)',
    category: 'FAQ',
    text: 'Active Fire and Serious Accident emergencies can be reported immediately from the Emergency button without signing in. They bypass normal scoring and route straight to human responders in Fire, Police, and Public Health simultaneously.',
  },
  {
    title: '3D Fleet Depot & Resource Shortages',
    category: 'FAQ',
    text: 'The 3D Fleet Depot visualizes crews and vehicles across all 9 city departments in interactive 3D. Solid models show ready units; translucent red wireframes show exact shortages so city planners see gaps immediately.',
  },
  {
    title: 'Core Emergency Numbers (India 24x7)',
    category: 'FAQ',
    text: 'Universal Emergency: 112. Police: 100. Fire: 101. Ambulance: 108 / 102. Women Helpline: 181 / 1091. Cyber Fraud: 1930. Child Helpline: 1098. Animal Rescue: 1962. Electricity: 1912. Water: 1916. LPG Leak: 1906. Highway Accident: 1073 / 1033.',
  },
  {
    title: 'Department Role Isolation & Data Safety',
    category: 'Platform',
    text: 'Each department login (water, roads, electricity, sanitation, fire, health, police, environment, animal_welfare) can only view and manage its own department tickets plus active life-threatening co-assigned emergencies. Police watchlist demo records are restricted strictly to Police, Commissioner, Admin, and Developer accounts.',
  },
  {
    title: 'What Can I Ask You?',
    category: 'Conversation',
    text: 'You can ask any robot about who it is, how NagarSetu works, live ticket status, fleet shortages, 7-day forecasts, safety steps, emergency helpline numbers, how to file a report, how to customize your profile, or everyday general questions related to city life and civic services.',
  },
  {
    title: 'General Everyday Questions & Friendly Help',
    category: 'Conversation',
    text: 'If a user asks an open-ended, curious, or everyday question (such as "tell me a joke", "how is your day", "what is AI", "give me a safety tip", "who made you", "what language do you speak"), respond naturally, helpfully, and briefly in a warm conversational tone, without ever sounding robotic or refusing unnecessarily.',
  },
];

export const AGENT_KNOWLEDGE_BASE: Record<string, AgentKnowledgeEntry> = {
  site_guide: {
    facts: [
      'NagarSetu has 9 city departments: Water & Drainage, Roads & Traffic, Electricity & Streetlights, Sanitation & Garbage, Fire & Rescue, Public Health, Police & Public Safety, Environment & Air, and Animal Welfare.',
      'Before signing in, users only see Sign In / Sign Up, 3D Fleet Depot, Emergency Report (Fire/Accident only), AI Agents, and the 18 Government Emergency Helplines.',
      'City Maps and department issue queues stay hidden until authenticated.',
      'Sample login password for all pre-seeded demo accounts is Nagar@2026.',
      'All 9 department logins use *.dept@gmail.com (water, roads, electricity, sanitation, fire, health, police, environment, animals).',
      'Other roles: citizen.demo@gmail.com (Citizen), crew.demo@gmail.com (Field Crew), commissioner.demo@gmail.com (Commissioner). Developer access is private and restricted to the site owner.',
      'Priority Score formula (0–100): danger to safety 30%, people affected 20%, vulnerable places 15%, escalation risk 15%, time pending 10%, evidence strength 10%.',
      'Effort Score formula (0–100): complexity 30%, crew skills 25%, equipment cost 15%, departments involved 15%, repair time 15%. Effort never lowers priority.',
      'Every page switch displays a 2-second loading transition with the matching cute 3D robot dancing in the center of the screen.',
    ],
    procedures: [
      'Emergency Fire or Accident: Click Emergency on the top bar or home page — no login needed. Select Fire or Serious Accident, add GPS/landmark, and send straight to human operators.',
      'Sign Up: Switch to Sign Up (Gmail), enter full name, pick role (Citizen, Field Crew, or Department + Which Department?), enter a valid @gmail.com address, request & enter the 6-digit OTP code, and set an 8+ char password.',
      'Forgot Password: Use the Forgot Password tab with your registered @gmail.com address to verify an OTP and reset your password.',
      '3D Fleet controls: Use the centered control bar at the bottom of the 3D Fleet Depot page to switch cameras (Full Depot, Vehicles Bay, Crews Bay) or switch across all 9 departments.',
    ],
    helplines: ['National Emergency 112', 'Fire 101', 'Police 100', 'Ambulance 108/102', 'Women Helpline 181/1091', 'Cyber Crime 1930'],
    faqs: [
      { q: 'How do I report a Fire or Accident without login?', a: 'Open Emergency from the home page or top menu, pick Fire or Serious Accident, tap Use My GPS Location, write a short description, and submit. No sign-in is required and it goes directly to human responders.' },
      { q: 'Which page opens after Sign In?', a: 'Citizens land on the City Map & reporting dashboard, Department logins open their own department View Issues page, and Developer/Admin/Commissioner open the Master Console with full city access.' },
      { q: 'Where do I see 3D crew & vehicle shortages?', a: 'Open 3D Fleet from the top menu. Solid 3D models show available units, while translucent red wireframe slots show exact shortages. Use the centered dock at the bottom to switch departments.' },
      { q: 'Why does Department login show View Issues instead of Report Issue?', a: 'Department accounts handle incoming citizen reports rather than filing new ones, so they see View Issues filtered by Priority (Critical/High) and Non-Priority (Medium/Low).' },
    ],
  },
  citizen_intake: {
    facts: [
      'IntakeBot understands English, Hindi, Hinglish, Marathi, Tamil, and other Indian regional languages.',
      'Attaching a photo and pinning exact GPS coordinates boosts the Evidence Strength factor (10% of Priority score).',
      'Issues near schools, hospitals, clinics, shelters, or elderly homes trigger Vulnerable Place boost (15% of Priority score).',
      'Direct life-threatening reports (active fire, live electrocution, gas leak, building collapse, drowning, violence, serious accident) bypass normal scoring and go straight to a human operator.',
      'Ticket closure requires TWO gates: (1) uploaded proof-of-work photo AND (2) either citizen confirmation or verified IoT sensor confirmation.',
      'Duplicate complaints submitted within close proximity are merged under one root-cause cluster so crews are dispatched efficiently.',
    ],
    procedures: [
      'Write the complaint in English, Hindi, or Hinglish.',
      'Click "Run NLP Understanding & Auto-Score" to translate, detect department routing, and compute Priority & Effort.',
      'Attach a photo and click the map or GPS button to drop exact coordinates.',
      'Submit the ticket to receive a NS-2026-XXX tracking code.',
    ],
    helplines: ['National Emergency 112', 'Fire 101', 'Ambulance 108', 'Police 100'],
    faqs: [
      { q: 'Which languages can I report in?', a: 'You can write in English, Hindi, Hinglish, or regional Indian languages — IntakeBot translates and summarizes it into clean English automatically.' },
      { q: 'What details raise my evidence score?', a: 'Attach a clear photo, pin exact GPS coordinates on the map, and mention nearby vulnerable landmarks like a school, clinic, or busy crossing.' },
      { q: 'Which department handles sparking wires?', a: 'Electricity & Streetlights (VoltBot) handles sparking wires and transformers; if active flames or smoke appear, Fire & Rescue (FireBot) is automatically linked as well.' },
      { q: 'Why can’t a ticket close without photo proof?', a: 'NagarSetu enforces proof-based closure: a crew must upload a completion photo AND either the citizen or an IoT sensor must confirm the problem is truly resolved.' },
    ],
  },
  water: {
    facts: [
      'SLA target: Critical 75–100 immediate dispatch; High 50–74 within 24 hours; Medium 25–49 within 3 days; Low 0–24 planned maintenance.',
      'Worked example NS-2026-101 (school water main leak): Safety 7, People 8, Vulnerable 9, Escalation 8, Pending 3, Evidence 9 = Priority 74.5 (High). Effort = 57.5.',
      'Fleet inventory: 17/24 crews available (7 short), 8/12 Water Tankers & Jetting Vans available (4 short), 14/18 equipment units ready.',
      'Silent-area alert: East Colony shows 32% pressure drop on IoT flow sensors with only 1 citizen call.',
      'Recurring hotspot: Old Market Junction 300mm main had 4 ruptures in 90 days; permanent pipe replacement recommended.',
      'Turbidity sensor TW-14 flagged 8.4 NTU (safe limit 1.0 NTU) in East Colony Block D Lane 3.',
      'Main valve shutoffs affecting 100+ homes require explicit human department approval.',
    ],
    procedures: [
      'Verify flow-meter spike or turbidity alarm before authorizing main valve shutoff.',
      'Isolate secondary branch valve first to protect schools/hospitals.',
      'Replace burst clamp, flush line until turbidity < 1.0 NTU, upload proof photo, and confirm with sensor/citizen.',
    ],
    helplines: ['Water & Drainage 1916', 'National Emergency 112'],
    faqs: [
      { q: 'Why is the school water leak rated 74.5 priority?', a: 'Weighted factors: safety 7 (30% = 2.1), people affected 8 (20% = 1.6), vulnerable school 9 (15% = 1.35), escalation 8 (15% = 1.2), time pending 3 (10% = 0.3), evidence 9 (10% = 0.9) = 7.45 × 10 = 74.5 (High).' },
      { q: 'When does shutting a main valve need approval?', a: 'Any high-impact main shutoff affecting many households, schools, or clinics requires explicit human authorization inside the ticket inspector before crews close the valve.' },
    ],
  },
  roads: {
    facts: [
      'Fleet inventory: 20/28 crews available (8 short), 9/14 Asphalt Rollers & Patch Trucks available (5 short), 15/20 equipment units ready.',
      'Blank or dead arterial traffic signals (like NS-2026-116 at Central Flyover Cross) are flagged as Emergency Bypass requiring manual traffic marshals.',
      'Recurring hotspot: Central Flyover ramp had 3 cold-mix patch failures in 6 weeks — hot-mix resurfacing recommended.',
      'Post-rain sub-base weakening forecasts +36% pothole reopenings on Tech Corridor & Old Market.',
      'Faded zebra crossings and lifted footpath tiles fall in Medium/Low Non-Priority planned maintenance.',
    ],
    procedures: [
      'Pump standing rainwater before applying tack coat and hot-mix aggregate.',
      'Place cones and reflective marshals at arterial intersections during signal outages.',
      'Close pothole tickets only after a smooth-surface photo proof plus bus-jolt sensor or citizen confirmation.',
    ],
    helplines: ['Traffic Police 103', 'Highway / Road Accident 1073 / 1033', 'Emergency 112'],
    faqs: [
      { q: 'Can a pothole be closed without proof photo?', a: 'No — every ticket requires a completion photo uploaded by the crew plus citizen or fleet-telemetry confirmation.' },
    ],
  },
  electricity: {
    facts: [
      'Fleet inventory: 14/20 crews available (6 short), 6/10 Insulated Bucket Trucks available (4 short), 12/16 equipment units ready.',
      'Sparking transformers (NS-2026-103) and low-hanging 415V live wires (NS-2026-120) bypass normal scoring and go straight to human dispatch.',
      'Feeder power cuts require human supervisor sign-off before crews de-energize the line.',
      'Hospital Annex voltage surges (NS-2026-121, 268V peak spikes on smart meter SM-408) receive Critical priority because of the vulnerable medical facility.',
      'Peak evening load rises +21% across North & Central zones from 7–9 PM.',
    ],
    procedures: [
      'Cordon 25m around sparking transformers or fallen lines immediately.',
      'Request human sign-off to isolate LT/HT feeder before bucket truck entry.',
      'Verify earthing and restore normal 230V/415V range before uploading proof and closing.',
    ],
    helplines: ['Electricity Emergency 1912', 'Fire 101', 'National Emergency 112'],
    faqs: [
      { q: 'Does a sparking transformer bypass normal scoring?', a: 'Yes. Direct electrical fire or shock hazards skip automated queue sorting and trigger an immediate Emergency Bypass alert to human operators.' },
    ],
  },
  sanitation: {
    facts: [
      'Fleet inventory: 25/32 crews available (7 short), 12/16 Hydraulic Waste Compactors available (4 short), 21/24 equipment units ready.',
      'Biomedical waste (yellow bags, NS-2026-124) requires a dedicated hazmat bio-safety van and penalty approval — never mix with regular trucks.',
      'Silent-area alert: North Transit Hub smart bin sensor reads 94% full with zero manual complaints.',
      'Recurring hotspot: Vegetable Market East Gate overflows every Friday evening; festival weekends jump +42%.',
      'Ultrasonic bin sensor SB-02 verifies clearance automatically when fill drops below 20%.',
    ],
    procedures: [
      'Separate dry, wet, and yellow biomedical waste strictly.',
      'Sanitize concrete collection bays after pickup and upload a clean-bay proof photo.',
    ],
    helplines: ['Sanitation Support 1800-120-2026', 'Municipal Helpline 112'],
    faqs: [
      { q: 'How do we confirm garbage pickup is truly done?', a: 'Crews upload a clean-bay photo AND smart ultrasonic bin sensors (or citizen confirmation) verify the bin fill level dropped.' },
    ],
  },
  fire: {
    facts: [
      'Fleet inventory: 22/30 crews available (8 short), 8/12 Fire Tenders & Ladder Trucks available (4 short), 17/22 equipment units ready.',
      '4 Fire Stations: Central Fire HQ (3/4 trucks ready), Old Market Sub-Station (2/3), Riverside Rescue Bay (1/2), Tech Corridor Station (2/3).',
      'Hydrant status: H-01 Civic Gate (68 PSI, Active), H-04 School Road (64 PSI, Active), H-07 Timber Lane (28 PSI, Low Pressure!), H-11 Market Plaza (71 PSI, Active), H-15 Flyover East (14 PSI, Maintenance!), H-19 Riverside Dock (62 PSI, Active).',
      'Active emergency alerts include NS-2026-103 (sparking transformer, Bazaar Chowk) and NS-2026-128 (LPG leak 14% LEL, Food Court Alley).',
      'No-login Emergency Report is strictly available for active Fire or Serious Accidents.',
    ],
    procedures: [
      'Evacuate at least 25–40m from electrical fires or LPG leaks.',
      'Never pour water on live electrical transformers — deploy CO2 or dry powder suppression.',
      'Use the GPS Location Map on the Fire page to find the closest fire station and live ETA.',
    ],
    helplines: ['Fire & Rescue 101', 'LPG Gas Leak 1906', 'Ambulance 108', 'National Emergency 112'],
    faqs: [
      { q: 'Which fire hydrants have low pressure?', a: 'Hydrant H-07 (Timber Lane) is at Low Pressure (28 PSI) and H-15 (Flyover East) is under Maintenance (14 PSI). All other 4 hydrants hold 62–71 PSI.' },
    ],
  },
  health: {
    facts: [
      'Fleet inventory: 17/22 crews available (5 short), 7/10 Mobile Clinics & Fogging Vans available (3 short), 13/16 equipment units ready.',
      'Active cluster: NS-2026-131 reports 6 rapid-test dengue fevers near Riverside Colony Lane 2 with oviposition trap count 3x normal.',
      'Humidity climbs forecast +28% mosquito fogging demand after Thursday rain.',
      'East Colony Urban Health Center pharmacy (NS-2026-133) is at 18% stock for ORS and paracetamol.',
      'Stagnant drainage culverts are cross-linked with Water & Sanitation via the Root-Cause Agent.',
    ],
    procedures: [
      'Run larvicide + thermal fogging within 48 hours of any dengue cluster detection.',
      'Collect dairy/food samples on suspected food poisoning reports at markets.',
      'Verify overhead school tanks hold ~0.4 mg/L residual chlorine before closing.',
    ],
    helplines: ['Ambulance 108 / 102', 'Mental Health Tele-MANAS 14416', 'National Emergency 112'],
    faqs: [
      { q: 'How does waterlogging link to health alerts?', a: 'Standing water tickets from Water & Sanitation are linked automatically to Public Health so fogging and larvicide crews are dispatched before mosquito clusters spike.' },
    ],
  },
  police: {
    facts: [
      'Fleet inventory: 21/26 crews available (5 short), 10/14 Rapid Patrol SUVs available (4 short), 18/20 equipment units ready.',
      'Primary helplines: Police 100, National Emergency 112, Women Helpline 181 / 1091, Cyber Crime & Financial Fraud 1930, Child Helpline 1098, Traffic Police 103, Anti-Corruption 1064.',
      'Active high-priority cases: NS-2026-135 (dark pedestrian underpass with offline CCTV CAM-114 at Station Plaza), NS-2026-137 (speeding near School Road, 11 cars >55 km/h), NS-2026-111 (blocked ambulance turning arc at Night Market).',
      'Fictional Watchlist Summary (strictly visible to authorized Police/Admin/Developer logins): 8 demo records (3 Wanted, 3 Under Watch, 2 Detained) including copper theft suspect Raju "Cable" Verma (PL-2026-401), hit-and-run case Vikky S. (PL-2026-402), cyber UPI phishing suspect Karan B. (PL-2026-404), and chain-snatching alert Sandeep "Rider" K. (PL-2026-405).',
      'Weekend transit surge requires +4 evening patrol units around Station Plaza.',
      'Quiet hours noise limit drops to 55 dB in residential zones after 10 PM.',
    ],
    procedures: [
      'For active violence, crime in progress, or women in immediate danger: dispatch immediately via 112 / 100 / 181 — bypass normal queue.',
      'For online UPI, card, or banking fraud: direct citizens immediately to call 1930 (Cyber Crime & Fraud Helpline) to freeze the transaction window.',
      'Pair beat patrol units whenever CCTV cameras or streetlights go offline inside pedestrian underpasses.',
      'Check the Police Department Watchlist tab (role-protected) for active Wanted / Under Watch / Detained demo suspect records linked to civic tickets.',
    ],
    helplines: ['Police 100', 'Women Safety 181 / 1091', 'Cyber Fraud 1930', 'Child Helpline 1098', 'Traffic 103', 'Emergency 112'],
    faqs: [
      { q: 'Where do I report online UPI or cyber fraud?', a: 'Call 1930 (National Cyber Crime & Fraud Helpline) immediately so bank accounts involved in the fraud can be flagged and frozen quickly.' },
      { q: 'What is the women safety emergency number?', a: 'Dial 181 (All-India Women Helpline), 1091 (Women in Distress), or 112 (All-in-One Emergency).' },
      { q: 'How many wanted or flagged demo suspects are on file?', a: 'There are 8 fictional sample watchlist records in the Police Department console: 3 Wanted, 3 Under Watch, and 2 Detained (linked to theft, hit-and-run, cyber phishing, and encroachment tickets).' },
    ],
  },
  environment: {
    facts: [
      'Fleet inventory: 12/16 crews available (4 short), 5/8 Anti-Smog Mist Trucks available (3 short), 11/14 equipment units ready.',
      'Active spike: PM2.5 sensor A-11 spiked to 342 ug/m3 from open tire burning at West Bypass Canal Bank (NS-2026-139); sensor A-09 crossed 268 AQI at Metro Site Gate 2.',
      'Low wind inversion Tue–Thu forecasts +24% particulate buildup across industrial corridors.',
      'Noise violations > 85 dB after 10 PM are jointly flagged with Police.',
    ],
    procedures: [
      'Deploy anti-smog mist cannon downwind of construction dust plumes.',
      'Extinguish illegal plastic/tire burns jointly with Fire & Police and log ash evidence.',
      'Verify PM10/PM2.5 stabilizes below safe threshold before closing ticket.',
    ],
    helplines: ['Green / Pollution Control 1800-11-4000', 'Fire 101', 'Emergency 112'],
    faqs: [
      { q: 'Which zone currently has the highest AQI spike?', a: 'West Bypass Canal Bank (Sensor A-11) leads at 342 ug/m3 PM2.5 due to open tire burning (NS-2026-139), followed by Metro Site Gate 2 (Sensor A-09) at 268 AQI.' },
    ],
  },
  animal_welfare: {
    facts: [
      'Fleet inventory: 10/14 crews available (4 short), 4/6 Humane Animal Rescue Vans available (2 short), 9/12 equipment units ready.',
      'Active emergency: NS-2026-143 reports 5 stray cows blocking dark highway lanes near West Bypass Curve (detected by thermal camera).',
      'Active injured rescue: NS-2026-112 limping dog near Sector 7 Bus Stop assigned to Humane Rescue Van A-01.',
      'Heat alerts forecast +27% hydration & rescue calls this weekend.',
    ],
    procedures: [
      'Keep a safe calm distance from injured animals — never chase into traffic; share exact GPS pin.',
      'Use reflective warning cones before moving highway cattle into humane transport vans.',
      'Log vet treatment photo or shelter intake tag before closing rescue tickets.',
    ],
    helplines: ['Animal Rescue Ambulance 1962', 'National Emergency 112'],
    faqs: [
      { q: 'How do I report an injured stray safely?', a: 'Stay calm at a safe distance, share your exact landmark or GPS pin on NagarSetu (or call 1962), and attach a photo if safe so the nearest humane rescue van can dispatch.' },
    ],
  },
};
