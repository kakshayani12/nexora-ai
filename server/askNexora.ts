import { GoogleGenAI } from '@google/genai';

export interface NexoraQueryContext {
  datasetName: string;
  domain: string;
  rowCount: number;
  columnCount: number;
  columns?: { name: string; type: string }[];
  activeFiltersSummary: string;
  calculations: { label: string; value: string }[];
  dimensionBreakdowns: { dimension: string; metric: string; rows: { key: string; value: number }[] }[];
  timeSeries?: { period: string; metric: string; value: number }[];
  correlations: { pair: string; r: number }[];
  dataQualityNotes: string[];
  conversationHistory?: { role: 'user' | 'assistant'; text: string }[];
  question: string;
}

export interface SuggestedChartPayload {
  title: string;
  chartType: 'bar' | 'horizontal-bar' | 'line' | 'area' | 'pie' | 'donut' | 'scatter' | 'treemap' | 'waterfall' | 'funnel';
  xColumn: string;
  yColumn: string;
  agg: 'sum' | 'avg' | 'count';
  reason: string;
}

export interface AskNexoraStructuredResult {
  answer: string;
  observedFindings: string[];
  assumptions: string[];
  recommendations: string[];
  calculationsUsed: { label: string; value: string }[];
  followUpQuestions: string[];
  suggestedChart?: SuggestedChartPayload | null;
}

let cachedAi: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    answer: {
      type: 'string',
      description: 'Concise, plain-language executive answer citing exact numbers from the provided calculations. Remember prior conversation turns and ask a brief clarifying question if the request is ambiguous.',
    },
    observedFindings: {
      type: 'array',
      items: { type: 'string' },
      description: '2 to 4 concrete facts strictly verified from the dataset calculations.',
    },
    assumptions: {
      type: 'array',
      items: { type: 'string' },
      description: '1 to 3 data limits, caveats, missing-column notes, or correlation-vs-causation reminders.',
    },
    recommendations: {
      type: 'array',
      items: { type: 'string' },
      description: '1 to 3 practical follow-up checks or actions clearly framed as next steps to verify.',
    },
    followUpQuestions: {
      type: 'array',
      items: { type: 'string' },
      description: '3 short, natural follow-up questions relevant to this exact dataset and conversation.',
    },
    suggestedChart: {
      type: 'object',
      nullable: true,
      description: 'Optional: only include when a new visual chart using EXACT column names from availableColumns would genuinely help answer the user question.',
      properties: {
        title: { type: 'string' },
        chartType: {
          type: 'string',
          enum: ['bar', 'horizontal-bar', 'line', 'area', 'pie', 'donut', 'scatter', 'treemap', 'waterfall', 'funnel'],
        },
        xColumn: { type: 'string' },
        yColumn: { type: 'string' },
        agg: { type: 'string', enum: ['sum', 'avg', 'count'] },
        reason: { type: 'string' },
      },
      required: ['title', 'chartType', 'xColumn', 'yColumn', 'agg', 'reason'],
    },
  },
  required: ['answer', 'observedFindings', 'assumptions', 'recommendations', 'followUpQuestions'],
};

export async function runAskNexora(
  ctx: NexoraQueryContext,
): Promise<AskNexoraStructuredResult> {
  if (!process.env.GEMINI_API_KEY) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Check your API key in Settings > Secrets.',
    );
    (err as Error & { status?: number }).status = 503;
    throw err;
  }

  const systemInstruction = [
    'You are the Nexora AI Business Analyst, a helpful, concise senior data analyst.',
    'Answer strictly using the verified calculated numbers provided in the prompt.',
    'Remember prior turns in conversationHistory so follow-up questions work naturally.',
    'If the question is ambiguous, ask one brief clarifying question inside your answer.',
    'If the available columns or rows are insufficient to answer honestly, say so clearly instead of guessing.',
    'NEVER invent, guess, or fabricate numbers, dates, categories, or causal claims from correlation alone.',
    'Always clearly distinguish OBSERVED FINDINGS (verified math) from ASSUMPTIONS/LIMITATIONS and RECOMMENDATIONS (hypotheses/checks to test).',
    'When a chart would clearly answer the user question, populate suggestedChart using EXACT column names from availableColumns; otherwise omit or set it to null.',
    'Keep the language simple, human, and free of technical jargon.',
  ].join(' ');

  const promptPayload = {
    dataset: ctx.datasetName,
    detectedDomain: ctx.domain,
    rowsAnalysed: ctx.rowCount,
    columns: ctx.columnCount,
    availableColumns: ctx.columns ?? [],
    activeFilters: ctx.activeFiltersSummary,
    verifiedCalculations: ctx.calculations,
    groupBreakdowns: ctx.dimensionBreakdowns,
    timeSeries: ctx.timeSeries ?? [],
    correlations: ctx.correlations,
    dataQualityNotes: ctx.dataQualityNotes,
    conversationHistory: (ctx.conversationHistory ?? []).slice(-10),
    userQuestion: ctx.question,
  };

  const ai = getAiClient();
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: JSON.stringify(promptPayload, null, 2),
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: RESPONSE_SCHEMA,
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The AI model returned an empty response. Please try rephrasing your question.');
  }

  const parsed = JSON.parse(text) as Partial<AskNexoraStructuredResult>;

  const validChart = (() => {
    const sc = parsed.suggestedChart;
    if (!sc || !sc.xColumn || !sc.yColumn || !sc.title) return null;
    if (ctx.columns && ctx.columns.length > 0) {
      const names = new Set(ctx.columns.map((c) => c.name));
      if (!names.has(sc.xColumn) || !names.has(sc.yColumn)) return null;
    }
    return sc;
  })();

  return {
    answer: parsed.answer ?? 'Unable to summarize the calculation results.',
    observedFindings: Array.isArray(parsed.observedFindings) ? parsed.observedFindings : [],
    assumptions: Array.isArray(parsed.assumptions) ? parsed.assumptions : [],
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
    calculationsUsed: ctx.calculations.slice(0, 6),
    followUpQuestions: Array.isArray(parsed.followUpQuestions)
      ? parsed.followUpQuestions.slice(0, 3)
      : [],
    suggestedChart: validChart,
  };
}
