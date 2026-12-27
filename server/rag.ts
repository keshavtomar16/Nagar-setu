import { AGENT_KNOWLEDGE_BASE, CONVERSATIONAL_KNOWLEDGE } from './agentKnowledge.ts';
import { POLICE_WATCHLIST_RECORDS } from './seedPoliceRecords.ts';
import { CORE_AGENTS, DEPARTMENTS, GOVT_HELPLINES } from '../src/shared/catalog.ts';
import type { Incident } from '../src/shared/types.ts';

export interface RagChunk {
  id: string;
  agentScope: string; // specific agentId, or 'global' for site_guide/citizen_intake
  category: 'SOP' | 'Fact' | 'FAQ' | 'Helpline' | 'Ticket' | 'Fleet' | 'Analytics' | 'Watchlist' | 'Platform' | 'Identity' | 'Conversation';
  title: string;
  text: string;
  tokens: Set<string>;
  tf: Map<string, number>;
  length: number;
}

export interface RetrievedSource {
  id: string;
  title: string;
  category: RagChunk['category'];
  score: number;
}

export interface RagRetrievalResult {
  chunks: Array<{ id: string; title: string; category: RagChunk['category']; text: string; score: number }>;
  sources: RetrievedSource[];
  contextText: string;
}

const STOP_WORDS = new Set([
  'the', 'is', 'in', 'at', 'of', 'a', 'an', 'and', 'or', 'to', 'for', 'on', 'with',
  'by', 'from', 'as', 'be', 'are', 'was', 'were', 'it', 'this', 'that', 'these',
  'those', 'can', 'could', 'would', 'should', 'will', 'do', 'does', 'did', 'has',
  'have', 'had', 'not', 'no', 'if', 'which', 'whom', 'when', 'where', 'my', 'we',
  'our', 'they', 'their', 'ka', 'ki', 'ke', 'ko', 'se', 'aur', 'par', 'mein',
  'please', 'pls', 'give', 'show', 'need', 'want', 'all', 'any', 'some', 'more',
  'very', 'just',
]);

// Light synonym expansion so Hinglish, identity & casual queries match SOP/data chunks accurately
const SYNONYM_MAP: Record<string, string[]> = {
  hi: ['hello', 'hey', 'greeting', 'namaste', 'conversation'],
  hello: ['hi', 'hey', 'greeting', 'namaste', 'conversation'],
  hey: ['hi', 'hello', 'greeting', 'conversation'],
  namaste: ['hello', 'hi', 'greeting', 'conversation'],
  thanks: ['thank', 'shukriya', 'farewell', 'conversation'],
  thank: ['thanks', 'shukriya', 'conversation'],
  shukriya: ['thanks', 'thank', 'conversation'],
  bye: ['goodbye', 'farewell', 'conversation'],
  who: ['identity', 'about', 'role', 'name', 'introduce'],
  about: ['identity', 'intro', 'role', 'overview', 'tell'],
  yourself: ['identity', 'about', 'role', 'capabilities'],
  you: ['identity', 'about', 'yourself', 'role'],
  kaun: ['who', 'identity', 'about', 'role'],
  apne: ['identity', 'about', 'yourself'],
  bare: ['about', 'identity'],
  creator: ['keshav', 'made', 'built', 'platform'],
  keshav: ['creator', 'made', 'built', 'tomar'],
  profile: ['account', 'avatar', 'cover', 'password', 'bio', 'complaints', 'settings'],
  avatar: ['profile', 'photo', 'account'],
  pani: ['water', 'leak', 'pipe', 'tanker', 'supply'],
  paani: ['water', 'leak', 'pipe', 'tanker', 'supply'],
  paaniwala: ['water'],
  bijli: ['electricity', 'power', 'wire', 'transformer', 'streetlight'],
  light: ['streetlight', 'electricity', 'power', 'dark'],
  sadak: ['road', 'pothole', 'traffic', 'highway'],
  gaddha: ['pothole', 'road'],
  kachra: ['garbage', 'waste', 'sanitation', 'trash'],
  aag: ['fire', 'smoke', 'hydrant', 'burn'],
  hospital: ['health', 'clinic', 'ambulance', 'medical'],
  dengue: ['mosquito', 'fogging', 'health', 'stagnant'],
  machhar: ['mosquito', 'fogging', 'health'],
  chor: ['police', 'theft', 'criminal', 'watchlist', 'suspect'],
  criminal: ['suspect', 'wanted', 'watch', 'detained', 'watchlist', 'offense', 'police'],
  criminals: ['suspect', 'wanted', 'watch', 'detained', 'watchlist', 'offense', 'police'],
  suspect: ['watchlist', 'wanted', 'detained', 'alias', 'case', 'police'],
  suspects: ['watchlist', 'wanted', 'detained', 'alias', 'case', 'police'],
  thana: ['police', 'patrol', 'station'],
  hawa: ['air', 'aqi', 'pm25', 'pollution', 'dust'],
  kutta: ['stray', 'dog', 'animal', 'rescue'],
  gaay: ['cattle', 'animal', 'highway', 'rescue'],
  janwar: ['animal', 'rescue', 'shelter', 'stray'],
  shortage: ['short', 'required', 'available', 'missing', 'crew', 'vehicle', 'fleet'],
  kami: ['short', 'shortage', 'required', 'available'],
  number: ['helpline', 'phone', 'call', 'emergency'],
  no: ['helpline', 'phone', 'number'],
  contact: ['helpline', 'phone', 'call'],
  predict: ['forecast', 'predicted', '7day', 'next', 'demand', 'risk'],
  prediction: ['forecast', 'predicted', '7day', 'next', 'demand', 'risk'],
  predictions: ['forecast', 'predicted', '7day', 'next', 'demand', 'risk'],
  forecast: ['predicted', 'prediction', '7day', 'next', 'demand'],
  urgent: ['priority', 'critical', 'high', 'emergency', 'life'],
  score: ['priority', 'effort', 'formula', 'weight', 'rating'],
  login: ['signin', 'signup', 'gmail', 'password', 'otp', 'role'],
  signin: ['login', 'gmail', 'password', 'role'],
  signup: ['register', 'gmail', 'otp', 'password', 'role'],
  password: ['reset', 'forgot', 'otp', 'gmail', 'login'],
  women: ['181', '1091', 'safety', 'helpline'],
  cyber: ['1930', 'fraud', 'online', 'scam'],
  ambulance: ['108', '102', 'medical', 'emergency'],
  fire: ['101', 'hydrant', 'station', 'rescue', 'smoke', 'flame'],
};

function stemToken(token: string): string {
  if (token.length <= 3) return token;
  if (token.endsWith('ies') && token.length > 4) return token.slice(0, -3) + 'y';
  if (token.endsWith('ing') && token.length > 5) return token.slice(0, -3);
  if (token.endsWith('ed') && token.length > 4) return token.slice(0, -2);
  if (token.endsWith('es') && token.length > 4) return token.slice(0, -2);
  if (token.endsWith('s') && token.length > 4) return token.slice(0, -1);
  return token;
}

function tokenize(text: string, expandSynonyms = false): string[] {
  const raw = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^-+|-+$/g, ''))
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  const out: string[] = [];
  for (const t of raw) {
    out.push(t);
    const stemmed = stemToken(t);
    if (stemmed !== t) out.push(stemmed);
    if (expandSynonyms && SYNONYM_MAP[t]) {
      for (const syn of SYNONYM_MAP[t]) {
        out.push(syn);
      }
    }
  }
  return out;
}

function buildChunk(
  id: string,
  agentScope: string,
  category: RagChunk['category'],
  title: string,
  text: string,
): RagChunk {
  const toks = tokenize(`${title} ${text}`, false);
  const tf = new Map<string, number>();
  for (const t of toks) {
    tf.set(t, (tf.get(t) || 0) + 1);
  }
  return {
    id,
    agentScope,
    category,
    title,
    text,
    tokens: new Set(toks),
    tf,
    length: Math.max(1, toks.length),
  };
}

function buildCorpus(agentId: string, incidents: Incident[]): RagChunk[] {
  const chunks: RagChunk[] = [];
  const dept = DEPARTMENTS.find((d) => d.id === agentId);
  const isGlobalAgent = agentId === 'site_guide' || agentId === 'citizen_intake' || !dept;

  // 0. Explicit Self-Identity Card & Shared Conversational Knowledge (indexed for EVERY robot)
  const core = CORE_AGENTS.find((a) => a.id === agentId);
  if (dept) {
    chunks.push(
      buildChunk(
        `identity_${dept.id}`,
        dept.id,
        'Identity',
        `About ${dept.robotName} (${dept.name})`,
        `I am ${dept.robotName}, the ${dept.robotTitle} for NagarSetu's ${dept.name} department. My specialty covers ${dept.scopeTopics.join(', ')}, live tickets, fleet shortages (${dept.fleet.crewAvailable}/${dept.fleet.crewRequired} crews, ${dept.fleet.vehiclesAvailable}/${dept.fleet.vehiclesRequired} ${dept.fleet.vehicleLabel}), 7-day forecasts, safety SOPs, and emergency helpline ${dept.emergencyPhone}. I also chat naturally about NagarSetu, greetings, and general questions, and can point you directly to another robot whenever you need a different department specialist.`,
      ),
    );
  } else if (core) {
    chunks.push(
      buildChunk(
        `identity_${core.id}`,
        core.id,
        'Identity',
        `About ${core.name} (${core.roleTitle})`,
        `I am ${core.name}, the ${core.roleTitle} on NagarSetu. ${core.description} I can help with ${core.scopeBoundary}, chat naturally in English/Hindi/Hinglish, answer everyday questions about NagarSetu, and refer you directly to any of the 9 department robots when you need specialized ticket or live department data.`,
      ),
    );
  }
  CONVERSATIONAL_KNOWLEDGE.forEach((entry, idx) => {
    chunks.push(
      buildChunk(`conv_${idx + 1}`, 'global', entry.category, entry.title, entry.text),
    );
  });

  // 1. Agent's own structured knowledge base entries
  const kb = AGENT_KNOWLEDGE_BASE[agentId];
  if (kb) {
    kb.facts.forEach((fact, idx) => {
      chunks.push(buildChunk(`kb_${agentId}_fact_${idx + 1}`, agentId, 'Fact', `${agentId.toUpperCase()} Fact #${idx + 1}`, fact));
    });
    kb.procedures.forEach((proc, idx) => {
      chunks.push(buildChunk(`kb_${agentId}_sop_${idx + 1}`, agentId, 'SOP', `${agentId.toUpperCase()} SOP #${idx + 1}`, proc));
    });
    kb.helplines.forEach((hl, idx) => {
      chunks.push(buildChunk(`kb_${agentId}_hl_${idx + 1}`, agentId, 'Helpline', `${agentId.toUpperCase()} Helpline`, hl));
    });
    kb.faqs.forEach((faq, idx) => {
      chunks.push(buildChunk(`kb_${agentId}_faq_${idx + 1}`, agentId, 'FAQ', faq.q, `Q: ${faq.q} A: ${faq.a}`));
    });
  }

  // 2. Live Department Fleet & Analytics Chunks
  const targetDepts = isGlobalAgent ? DEPARTMENTS : [dept];
  for (const d of targetDepts) {
    const crewShort = Math.max(0, d.fleet.crewRequired - d.fleet.crewAvailable);
    const vehShort = Math.max(0, d.fleet.vehiclesRequired - d.fleet.vehiclesAvailable);
    chunks.push(
      buildChunk(
        `fleet_${d.id}`,
        d.id,
        'Fleet',
        `${d.name} Fleet & Shortages`,
        `${d.name} (${d.robotName}) fleet: ${d.fleet.crewAvailable}/${d.fleet.crewRequired} crews available (${crewShort} short, ${d.fleet.crewDeployed} deployed). ${d.fleet.vehicleLabel}: ${d.fleet.vehiclesAvailable}/${d.fleet.vehiclesRequired} available (${vehShort} short, ${d.fleet.vehiclesDeployed} deployed). Equipment ready: ${d.fleet.equipmentUnitsAvailable}/${d.fleet.equipmentUnitsRequired}. Budget utilization: ${d.fleet.budgetUtilizationPct}%. Emergency helpline: ${d.emergencyPhone}.`,
      ),
    );
    const peak = d.analytics.series.reduce(
      (best, p) => (p.predicted > best.predicted ? p : best),
      d.analytics.series[0],
    );
    chunks.push(
      buildChunk(
        `analytics_${d.id}`,
        d.id,
        'Analytics',
        `${d.name} Analytics & 7-Day Forecast`,
        `${d.name} SLA compliance: ${d.analytics.slaCompliancePct}%, avg resolution: ${d.analytics.avgResolutionHours}h, reopened rate: ${d.analytics.reopenedRatePct}%. Forecast: ${d.analytics.forecastSummary} Peak predicted day: ${peak.day} (${peak.predicted} vs baseline ${peak.baseline}). Silent-area alert: ${d.analytics.silentAreaAlert} Recurring hotspot: ${d.analytics.recurringHotspot}`,
      ),
    );
    chunks.push(
      buildChunk(
        `mix_${d.id}`,
        d.id,
        'Analytics',
        `${d.name} Issue Breakdown`,
        `${d.name} issue categories: ${d.analytics.categoryBreakdown.map((c) => `${c.name}: ${c.count}`).join(', ')}. Stations: ${d.stationCount}.`,
      ),
    );
  }

  // 3. Live Incidents / Tickets (strictly scoped to the department for department bots)
  const relevantIncidents = isGlobalAgent
    ? incidents
    : incidents.filter((i) => i.departmentId === dept.id || i.secondaryDepartments.includes(dept.id));

  for (const inc of relevantIncidents) {
    const priorityTag = inc.lifeThreatening
      ? 'LIFE-THREATENING EMERGENCY'
      : inc.priorityScore >= 50
        ? `PRIORITY (${inc.priorityLevel})`
        : `NON-PRIORITY (${inc.priorityLevel})`;
    chunks.push(
      buildChunk(
        `ticket_${inc.ticketCode}`,
        inc.departmentId,
        'Ticket',
        `Ticket ${inc.ticketCode} (${priorityTag})`,
        `${inc.ticketCode}: ${inc.title}. Zone: ${inc.ward}. Status: ${inc.status}. Priority: ${inc.priorityScore.toFixed(1)}/100 (${priorityTag}), Effort: ${inc.effortScore.toFixed(1)}/100. Reporter: ${inc.reporterName}. Summary: ${inc.translatedSummary || inc.description}`,
      ),
    );
  }

  // 4. Government Helplines (available globally to SetuGuide / IntakeBot / matching dept)
  if (isGlobalAgent) {
    for (const h of GOVT_HELPLINES) {
      const nums = h.secondary ? `${h.number} / ${h.secondary}` : h.number;
      chunks.push(
        buildChunk(
          `hl_${h.id}`,
          'global',
          'Helpline',
          `${h.label} Helpline (${nums})`,
          `${h.label}: dial ${nums} (${h.category}). ${h.note}`,
        ),
      );
    }
    // Also index concise cross-agent summaries so SetuGuide & IntakeBot can route accurately
    for (const core of CORE_AGENTS) {
      chunks.push(
        buildChunk(
          `platform_core_${core.id}`,
          'global',
          'Platform',
          `Agent ${core.name}`,
          `${core.name} (${core.roleTitle}): ${core.description} Scope: ${core.scopeBoundary}`,
        ),
      );
    }
    chunks.push(
      buildChunk(
        'platform_overview',
        'global',
        'Platform',
        'NagarSetu Platform Overview & Scoring',
        `Total live tickets: ${incidents.length}. Life-threatening emergencies: ${incidents.filter((i) => i.lifeThreatening).length}. Pending verification: ${incidents.filter((i) => i.status === 'awaiting_verification').length}. Roles: citizen, field_crew, department (9 depts), city_commissioner, admin, developer. Priority formula: safety 30%, people affected 20%, vulnerable places 15%, escalation risk 15%, time pending 10%, evidence 10%. Effort formula: complexity 30%, crew 25%, equipment 15%, departments 15%, time 15%.`,
      ),
    );
  }

  // 5. Police Watchlist (STRICTLY indexed only for PoliceBot!)
  if (agentId === 'police') {
    const wanted = POLICE_WATCHLIST_RECORDS.filter((r) => r.status === 'Wanted').length;
    const underWatch = POLICE_WATCHLIST_RECORDS.filter((r) => r.status === 'Under Watch').length;
    const detained = POLICE_WATCHLIST_RECORDS.filter((r) => r.status === 'Detained').length;
    chunks.push(
      buildChunk(
        'watchlist_summary',
        'police',
        'Watchlist',
        'Police Watchlist Summary (Demo Data)',
        `Fictional demo watchlist totals: ${POLICE_WATCHLIST_RECORDS.length} records (${wanted} Wanted, ${underWatch} Under Watch, ${detained} Detained). High-risk suspects are viewable strictly inside the Police & Public Safety dashboard.`,
      ),
    );
    for (const rec of POLICE_WATCHLIST_RECORDS) {
      chunks.push(
        buildChunk(
          `watchlist_${rec.caseCode}`,
          'police',
          'Watchlist',
          `Watchlist ${rec.caseCode} — ${rec.aliasName} (Demo)`,
          `Case ${rec.caseCode}: ${rec.aliasName} [Fictional Demo]. Status: ${rec.status}. Risk: ${rec.riskLevel}. Offense: ${rec.offenseCategory}. Last seen: ${rec.lastSeenZone} on ${rec.lastSeenDate}. Assigned unit: ${rec.assignedUnit}. Linked ticket: ${rec.linkedTicket || 'None'}. Notes: ${rec.notes}`,
        ),
      );
    }
  }

  return chunks;
}

/**
 * Retrieve the top-K most relevant domain chunks for a user question using BM25 scoring
 * with synonym/Hinglish normalization. Always stays inside the requested agent's corpus.
 */
export function retrieveRagContext(
  agentId: string,
  query: string,
  incidents: Incident[],
  topK = 7,
): RagRetrievalResult {
  const corpus = buildCorpus(agentId, incidents);
  if (corpus.length === 0) {
    return { chunks: [], sources: [], contextText: 'No indexed documents found.' };
  }

  const N = corpus.length;
  const avgDl = corpus.reduce((sum, c) => sum + c.length, 0) / N;
  const qTokens = tokenize(query, true);
  const uniqueQ = Array.from(new Set(qTokens));

  // Compute document frequency per query token
  const df = new Map<string, number>();
  for (const term of uniqueQ) {
    let count = 0;
    for (const doc of corpus) {
      if (doc.tokens.has(term)) count++;
    }
    df.set(term, count);
  }

  const k1 = 1.4;
  const b = 0.72;
  const scored = corpus.map((doc) => {
    let score = 0;
    for (const term of uniqueQ) {
      const freq = doc.tf.get(term) || 0;
      if (freq === 0) continue;
      const docFreq = df.get(term) || 0;
      const idf = Math.log(1 + (N - docFreq + 0.5) / (docFreq + 0.5));
      const tfNorm = (freq * (k1 + 1)) / (freq + k1 * (1 - b + b * (doc.length / avgDl)));
      score += idf * tfNorm;
    }

    // Small domain boost when exact ticket code or case code appears in query
    const lowerQuery = query.toLowerCase();
    const lowerTitle = doc.title.toLowerCase();
    if (lowerQuery.includes('ns-2026') && lowerTitle.includes('ns-2026')) {
      const match = lowerQuery.match(/ns-2026-\d{3}/);
      if (match && lowerTitle.includes(match[0])) score += 8;
    }
    if (lowerQuery.includes('pl-2026') && lowerTitle.includes('pl-2026')) {
      const match = lowerQuery.match(/pl-2026-\d{3}/);
      if (match && lowerTitle.includes(match[0])) score += 8;
    }

    // Mild freshness boost for fleet/analytics overview chunks when query asks general status
    if ((doc.category === 'Fleet' || doc.category === 'Analytics') && score > 0) {
      score *= 1.1;
    }

    // Strong boost for self-identity & conversational chunks when user asks about the bot or greets
    if (
      doc.category === 'Identity' &&
      /(about you|yourself|who are you|what are you|what do you do|what can you do|introduce|tell me about|kaun ho|apne bare|tum kaun)/.test(
        lowerQuery,
      )
    ) {
      score += 10;
    }
    if (
      doc.category === 'Conversation' &&
      /^(hi|hello|hey|namaste|salam|good morning|good afternoon|good evening|how are you|kaise ho|kya haal|thanks|thank you|shukriya|bye|goodbye)\b/.test(
        lowerQuery.trim(),
      )
    ) {
      score += 6;
    }

    return { doc, score };
  });

  scored.sort((a, b) => b.score - a.score);

  // Pick top-K relevant hits; if query had sparse matches, add key fleet/summary anchors
  const positive = scored.filter((s) => s.score > 0.15).slice(0, topK);
  const selected = positive.length > 0 ? positive : [];

  // Always include the department's Fleet or Analytics summary if fewer than 2 strong hits
  if (selected.length < 2) {
    const anchors = corpus.filter(
      (c) =>
        (c.category === 'Fleet' || c.category === 'Analytics' || c.id === 'platform_overview') &&
        !selected.some((s) => s.doc.id === c.id),
    );
    for (const a of anchors.slice(0, 2 - selected.length)) {
      selected.push({ doc: a, score: 0.1 });
    }
  }

  const maxScore = Math.max(0.01, ...selected.map((s) => s.score));
  const formattedChunks = selected.map(({ doc, score }) => ({
    id: doc.id,
    title: doc.title,
    category: doc.category,
    text: doc.text,
    score: Number(Math.min(0.99, score / maxScore).toFixed(2)),
  }));

  const sources: RetrievedSource[] = formattedChunks.map((c) => ({
    id: c.id,
    title: c.title,
    category: c.category,
    score: c.score,
  }));

  const contextText = formattedChunks
    .map((c, idx) => `[SRC-${idx + 1} | ${c.category} | ${c.title}]\n${c.text}`)
    .join('\n\n');

  return { chunks: formattedChunks, sources, contextText };
}
