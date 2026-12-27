import { GoogleGenAI } from '@google/genai';
import type { DepartmentInfo, NlpIntakeResult } from '../src/shared/types.ts';
import {
  calculateEffortScore,
  calculatePriorityScore,
  getPriorityLevel,
} from '../src/shared/scoring.ts';

const apiKey = process.env.GEMINI_API_KEY;

function getAiClient(): GoogleGenAI | null {
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 8) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const VALID_DEPARTMENTS = new Set([
  'water',
  'roads',
  'electricity',
  'sanitation',
  'health',
  'fire',
  'police',
  'environment',
  'animal_welfare',
]);

export async function analyzeComplaintNlp(
  description: string,
  address: string,
  ward: string,
  hasPhoto: boolean,
): Promise<NlpIntakeResult> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('Gemini API key is not configured on the server. Check Settings > Secrets.');
  }

  const prompt = `Analyze this civic complaint submitted on NagarSetu:
Description: """${description}"""
Address: "${address}"
Ward: "${ward}"
Photo attached: ${hasPhoto ? 'Yes' : 'No'}

Return structured JSON categorizing this problem into one primary departmentId from:
water, roads, electricity, sanitation, health, fire, police, environment, animal_welfare.

Also detect the original language (e.g., English, Hindi, Hinglish, Marathi, Tamil), translate/normalize to crisp English, flag life-threatening emergencies (fire, live electrocution, gas leak, building collapse, drowning, violence, cardiac/medical emergency), flag if near vulnerable places (school, hospital, clinic, shelter, elderly home), and score every priority factor (0-10) and effort factor (0-10) accurately:
- Priority: safety (30%), peopleAffected (20%), vulnerablePlaces (15%), escalationRisk (15%), timePending (10%, assume 3 for brand new report), evidenceStrength (10%, higher when photo/specific location given)
- Effort: complexity (30%), crewSkills (25%), equipmentCost (15%), departmentsInvolved (15%), repairTime (15%)`;

  const interaction = await ai.interactions.create({
    model: 'gemini-3.5-flash-lite',
    input: prompt,
    system_instruction:
      'You are the NagarSetu Citizen Intake & Rating AI Engine. Perform accurate multilingual NLP understanding, department routing, emergency triage, and objective 0-10 rubric scoring. Never hallucinate facts not supported by the complaint.',
    generation_config: {
      thinking_level: 'minimal',
    },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          departmentId: { type: 'string' },
          secondaryDepartments: { type: 'array', items: { type: 'string' } },
          normalizedTitle: { type: 'string' },
          translatedSummary: { type: 'string' },
          detectedLanguage: { type: 'string' },
          sentiment: { type: 'string' },
          lifeThreatening: { type: 'boolean' },
          vulnerablePlaceDetected: { type: 'boolean' },
          requiresHumanApproval: { type: 'boolean' },
          humanApprovalReason: { type: 'string' },
          priorityFactors: {
            type: 'object',
            properties: {
              safety: { type: 'number' },
              peopleAffected: { type: 'number' },
              vulnerablePlaces: { type: 'number' },
              escalationRisk: { type: 'number' },
              timePending: { type: 'number' },
              evidenceStrength: { type: 'number' },
            },
            required: [
              'safety',
              'peopleAffected',
              'vulnerablePlaces',
              'escalationRisk',
              'timePending',
              'evidenceStrength',
            ],
          },
          effortFactors: {
            type: 'object',
            properties: {
              complexity: { type: 'number' },
              crewSkills: { type: 'number' },
              equipmentCost: { type: 'number' },
              departmentsInvolved: { type: 'number' },
              repairTime: { type: 'number' },
            },
            required: [
              'complexity',
              'crewSkills',
              'equipmentCost',
              'departmentsInvolved',
              'repairTime',
            ],
          },
          keywords: { type: 'array', items: { type: 'string' } },
          reasoning: { type: 'string' },
        },
        required: [
          'departmentId',
          'normalizedTitle',
          'translatedSummary',
          'detectedLanguage',
          'sentiment',
          'lifeThreatening',
          'vulnerablePlaceDetected',
          'requiresHumanApproval',
          'priorityFactors',
          'effortFactors',
          'keywords',
          'reasoning',
        ],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw);

  const deptId = VALID_DEPARTMENTS.has(parsed.departmentId) ? parsed.departmentId : 'roads';
  const secDepts = Array.isArray(parsed.secondaryDepartments)
    ? parsed.secondaryDepartments.filter((d: string) => VALID_DEPARTMENTS.has(d) && d !== deptId)
    : [];

  const priorityScore = calculatePriorityScore(parsed.priorityFactors);
  const effortScore = calculateEffortScore(parsed.effortFactors);
  const priorityLevel = getPriorityLevel(priorityScore);
  const validSentiment = ['Calm', 'Concerned', 'Urgent', 'Panic'].includes(parsed.sentiment)
    ? parsed.sentiment
    : 'Concerned';

  return {
    departmentId: deptId,
    secondaryDepartments: secDepts,
    normalizedTitle: String(parsed.normalizedTitle || 'Civic issue report').slice(0, 120),
    translatedSummary: String(parsed.translatedSummary || description).slice(0, 400),
    detectedLanguage: String(parsed.detectedLanguage || 'English'),
    sentiment: validSentiment,
    lifeThreatening: Boolean(parsed.lifeThreatening),
    vulnerablePlaceDetected: Boolean(parsed.vulnerablePlaceDetected),
    requiresHumanApproval: Boolean(parsed.requiresHumanApproval || parsed.lifeThreatening),
    humanApprovalReason: parsed.humanApprovalReason ? String(parsed.humanApprovalReason) : undefined,
    priorityFactors: parsed.priorityFactors,
    effortFactors: parsed.effortFactors,
    priorityScore,
    priorityLevel,
    effortScore,
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords.slice(0, 8).map(String) : [],
    reasoning: String(parsed.reasoning || 'Scored using NagarSetu priority and effort weights.'),
  };
}

export async function runScopedAgentChat(params: {
  agentId: string;
  agentName: string;
  agentScope: string;
  agentRoleDescription: string;
  userMessage: string;
  contextSnapshot: string;
  departments: DepartmentInfo[];
  userName?: string;
  history?: Array<{ sender: 'user' | 'agent'; text: string }>;
}): Promise<{ reply: string; outOfScope: boolean; suggestedAgent?: string }> {
  const ai = getAiClient();
  if (!ai) {
    throw new Error('Gemini API key is not configured on the server. Check Settings > Secrets.');
  }

  const directoryList = params.departments
    .map((d) => `- ${d.robotName} (${d.name} Dept): ${d.scopeTopics.join(', ')}`)
    .join('\n');

  const cleanName = (params.userName || '').trim().replace(/[\r\n]/g, ' ').slice(0, 60);
  const firstName = cleanName ? cleanName.split(/\s+/)[0] : '';

  const userMemoryBlock = firstName
    ? `\nACTIVE USER PROFILE (ALWAYS REMEMBER):\n- You are currently chatting with "${cleanName}" (call them "${firstName}" naturally!).\n- Whenever they greet you ("hi", "hello", "hey", "namaste", "kaise ho"), ALWAYS greet them warmly BY NAME (e.g., "Hi ${firstName}! ...", "Namaste ${firstName}! ...") and invite or continue the conversation.\n- Continue naturally using their name occasionally during follow-up turns (never ask their name again since you already know it!).\n`
    : '';

  const systemInstruction = `You are "${params.agentName}" on NagarSetu (${params.agentRoleDescription}).
PRIMARY SPECIALTY: ${params.agentScope}
${userMemoryBlock}
HOW TO RESPOND (CONVERSATIONAL, ACCURATE & HELPFUL):
1. ANSWER EVERY MESSAGE NATURALLY AND HELPFULLY — including greetings ("hi", "hello", "namaste"), small talk ("how are you", "thanks", "bye"), identity questions ("tell me about you", "who are you", "what can you do", "apne bare me batao"), platform/profile questions, creator questions (built by Keshav Singh Tomar), safety tips, and everyday general questions in English, Hindi, or Hinglish.
2. When asked about yourself ("tell me about you", "who are you", "what do you do"), give a friendly, clear, concise 2–3 sentence introduction covering your name, your role on NagarSetu, and what kinds of questions/tasks you help with — plus mention that you can connect users to any other NagarSetu robot if they need a specialist.
3. For concrete city questions, tickets, fleet counts, forecasts, SOPs, and helplines, answer DIRECTLY using facts and numbers from the RETRIEVED RAG CONTEXT below. Never invent ticket codes, phone numbers, or watchlist entries not present in context.
4. Keep replies clear, warm, and well-structured (2–4 concise sentences, or short bullets when listing several items). Avoid reciting your job description when the user asked a specific data/ticket question.
5. NEVER say "that's outside my domain" or harshly refuse normal conversation, greetings, identity, or general questions!
6. SPECIALIST REFERRAL: If a user asks specifically for live data, complaints, SOPs, or restricted records that belong to ANOTHER department's robot (for example, asking WaterBot for Police watchlist records, or asking Roady for live Fire hydrant PSI), answer politely what general help you can safely give (NEVER reveal restricted Police watchlist data from another robot!) AND set "suggestedAgent" to the exact specialist robot name so the user can tap to chat directly with them. Only set "outOfScope": true if you truly cannot fulfill a specialist data request yourself — keep the tone warm and helpful (e.g., "For live Police watchlist details, please connect directly with PoliceBot — I've added a quick link below.").
7. Follow the ongoing conversation context naturally if recent turns are provided below.

All NagarSetu robots for direct referral:
${directoryList}
- SetuGuide: website navigation, login/signup, user profile, roles, 3D fleet, emergency report, helplines & general chat.
- IntakeBot: reporting issues, multilingual NLP translation, priority/effort scoring, photos & GPS.

RETRIEVED RAG CONTEXT (ranked by relevance from NagarSetu identity, conversational dataset, SOPs, live tickets, fleet stats, helplines & analytics):
${params.contextSnapshot}`;

  const recentTurns = Array.isArray(params.history)
    ? params.history
        .filter((h) => h && (h.sender === 'user' || h.sender === 'agent') && typeof h.text === 'string' && h.text.trim())
        .slice(-8)
    : [];

  const formattedInput =
    recentTurns.length > 0
      ? `RECENT CONVERSATION:\n${recentTurns
          .map((h) => `${h.sender === 'user' ? (firstName || 'User') : params.agentName}: ${h.text.trim().slice(0, 400)}`)
          .join('\n')}\n\nLATEST MESSAGE FROM ${firstName || 'User'}:\n${params.userMessage}`
      : params.userMessage;

  const interaction = await ai.interactions.create({
    model: 'gemini-3.5-flash-lite',
    input: formattedInput,
    system_instruction: systemInstruction,
    generation_config: {
      thinking_level: 'minimal',
    },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reply: { type: 'string' },
          outOfScope: { type: 'boolean' },
          suggestedAgent: { type: 'string' },
        },
        required: ['reply', 'outOfScope'],
      },
    },
  });

  const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
  return {
    reply: String(parsed.reply || 'No, I could not process that request right now.'),
    outOfScope: Boolean(parsed.outOfScope),
    suggestedAgent: parsed.suggestedAgent ? String(parsed.suggestedAgent) : undefined,
  };
}
