/**
 * Configurable IBM Granite (for SetuGuide) & Langflow Multi-Agent Orchestrator.
 * Secrets are read strictly from server-side process.env (never hardcoded, never sent to client).
 */

export interface EngineStatus {
  ibmGraniteConfigured: boolean;
  ibmGraniteModel: string;
  langflowConfigured: boolean;
  langflowFlowId: string;
  activePrimaryEngine: string;
}

export function getOrchestratorStatus(): EngineStatus {
  const graniteKey = process.env.IBM_GRANITE_API_KEY?.trim() || '';
  const graniteUrl = process.env.IBM_GRANITE_URL?.trim() || '';
  const graniteModel = process.env.IBM_GRANITE_MODEL_ID?.trim() || 'ibm/granite-3-8b-instruct';

  const langflowUrl = process.env.LANGFLOW_API_URL?.trim() || '';
  const langflowFlow = process.env.LANGFLOW_FLOW_ID?.trim() || 'nagarsetu-multi-agent-v1';

  const ibmGraniteConfigured = graniteKey.length >= 8 && graniteUrl.startsWith('http');
  const langflowConfigured = langflowUrl.startsWith('http') && langflowFlow.length > 0;

  const activePrimaryEngine = langflowConfigured
    ? `Langflow + ${ibmGraniteConfigured ? graniteModel : 'Gemini 3.5 Flash Lite'}`
    : ibmGraniteConfigured
      ? `IBM Granite (${graniteModel})`
      : 'Gemini 3.5 Flash Lite + RAG';

  return {
    ibmGraniteConfigured,
    ibmGraniteModel: graniteModel,
    langflowConfigured,
    langflowFlowId: langflowFlow,
    activePrimaryEngine,
  };
}

/**
 * Call an external Langflow workflow when LANGFLOW_API_URL is configured.
 * Returns null if unconfigured or unreachable so callers fall back smoothly.
 */
export async function tryRunLangflowWorkflow(params: {
  agentId: string;
  agentName: string;
  userMessage: string;
  ragContext: string;
}): Promise<{ reply: string; engine: string } | null> {
  const baseUrl = process.env.LANGFLOW_API_URL?.trim();
  const flowId = process.env.LANGFLOW_FLOW_ID?.trim();
  const apiKey = process.env.LANGFLOW_API_KEY?.trim();

  if (!baseUrl || !flowId || !baseUrl.startsWith('https://') && !baseUrl.startsWith('http://')) {
    return null;
  }

  const endpoint = `${baseUrl.replace(/\/+$/, '')}/api/v1/run/${encodeURIComponent(flowId)}`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { 'x-api-key': apiKey } : {}),
      },
      body: JSON.stringify({
        input_value: `[Agent: ${params.agentName} | ID: ${params.agentId}]\nContext:\n${params.ragContext}\n\nQuestion: ${params.userMessage}`,
        output_type: 'chat',
        input_type: 'chat',
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const text =
      data?.outputs?.[0]?.outputs?.[0]?.results?.message?.text ||
      data?.outputs?.[0]?.outputs?.[0]?.artifacts?.message ||
      '';
    if (typeof text === 'string' && text.trim().length > 0) {
      return { reply: text.trim(), engine: `Langflow (${flowId})` };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Call IBM Granite (OpenAI-compatible / watsonx inference endpoint) for SetuGuide AI agent
 * when IBM_GRANITE_API_KEY and IBM_GRANITE_URL are configured in server environment.
 */
export async function tryRunIbmGranite(params: {
  agentName: string;
  agentScope: string;
  userMessage: string;
  ragContext: string;
  userName?: string;
}): Promise<{ reply: string; engine: string } | null> {
  const apiKey = process.env.IBM_GRANITE_API_KEY?.trim();
  const url = process.env.IBM_GRANITE_URL?.trim();
  const model = process.env.IBM_GRANITE_MODEL_ID?.trim() || 'ibm/granite-3-8b-instruct';

  if (!apiKey || !url || (!url.startsWith('https://') && !url.startsWith('http://'))) {
    return null;
  }

  const firstName = (params.userName || '').trim().split(/\s+/)[0] || '';
  const nameHint = firstName ? ` You are chatting with ${firstName}; greet them by name warmly and remember it during the conversation.` : '';
  const systemPrompt = `You are "${params.agentName}" on NagarSetu. Primary specialty: ${params.agentScope}.${nameHint} Respond warmly and accurately to EVERY conversational question (greetings, "tell me about you", general questions, Hindi/Hinglish/English) using the context below. For specialist department data outside your specialty, help briefly and refer the user directly to the right NagarSetu robot.\n\nRETRIEVED RAG CONTEXT:\n${params.ragContext}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: params.userMessage },
        ],
        max_tokens: 320,
        temperature: 0.2,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content || data?.results?.[0]?.generated_text || '';
    if (typeof text === 'string' && text.trim().length > 0) {
      return { reply: text.trim(), engine: `IBM Granite (${model})` };
    }
    return null;
  } catch {
    return null;
  }
}
