import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Loader2,
  MessageSquarePlus,
  Plus,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type {
  AskNexoraAnswer,
  AskNexoraMessage,
  ConversationRecord,
  CustomChartConfig,
  DashboardRecord,
  DatasetSummary,
  NexoraRoute,
  RawDataset,
  SuggestedChartPayload,
} from '../types/nexora';
import { buildAskContext, profileDataset } from '../utils/nexoraEngine';

interface AskNexoraViewProps {
  datasets: DatasetSummary[];
  dashboards: DashboardRecord[];
  conversations: ConversationRecord[];
  initialDatasetId: string | null;
  loadFullDataset: (idOrDbId: string | number) => Promise<RawDataset | null>;
  onCreateConversation: (
    title: string,
    datasetDbId: number | null,
    dashboardDbId: number | null,
  ) => Promise<ConversationRecord | null>;
  onDeleteConversation: (id: number) => Promise<void>;
  onAddSuggestedChartToDashboard: (
    datasetId: string,
    chart: CustomChartConfig,
  ) => Promise<void>;
  onNavigate: (route: NexoraRoute) => void;
  onToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const DEFAULT_QUESTIONS = [
  'Which category generated the highest total value?',
  'What is the main trend over time?',
  'Suggest a chart that reveals something important in this data.',
  'Are there unusual values or missing data I should check?',
];

export function AskNexoraView({
  datasets,
  dashboards,
  conversations,
  initialDatasetId,
  loadFullDataset,
  onCreateConversation,
  onDeleteConversation,
  onAddSuggestedChartToDashboard,
  onNavigate,
  onToast,
}: AskNexoraViewProps) {
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>(
    initialDatasetId ?? datasets[0]?.id ?? '',
  );
  const [activeConvId, setActiveConvId] = useState<number | null>(
    conversations[0]?.id ?? null,
  );
  const [fullDataset, setFullDataset] = useState<RawDataset | null>(null);
  const [messages, setMessages] = useState<AskNexoraMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialDatasetId && datasets.some((d) => d.id === initialDatasetId)) {
      setSelectedDatasetId(initialDatasetId);
    } else if (!datasets.some((d) => d.id === selectedDatasetId) && datasets[0]) {
      setSelectedDatasetId(datasets[0].id);
    }
  }, [initialDatasetId, datasets, selectedDatasetId]);

  useEffect(() => {
    let active = true;
    const target = datasets.find((d) => d.id === selectedDatasetId);
    if (!target) {
      setFullDataset(null);
      return;
    }
    void loadFullDataset(target.dbId).then((loaded) => {
      if (active) setFullDataset(loaded);
    });
    return () => {
      active = false;
    };
  }, [selectedDatasetId, datasets, loadFullDataset]);

  useEffect(() => {
    let active = true;
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    setLoadingHistory(true);
    authFetch(`/api/conversations/${activeConvId}/messages`)
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data.messages)) {
          setMessages(data.messages);
        }
      })
      .catch(() => {
        if (active) setMessages([]);
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [activeConvId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, loading]);

  const activeProfile = useMemo(
    () => (fullDataset ? profileDataset(fullDataset) : null),
    [fullDataset],
  );

  const matchingDashboard = useMemo(
    () => dashboards.find((d) => d.datasetId === selectedDatasetId) ?? null,
    [dashboards, selectedDatasetId],
  );

  const handleNewChat = async () => {
    const ds = datasets.find((d) => d.id === selectedDatasetId);
    const created = await onCreateConversation(
      ds ? `${ds.name} Analysis` : 'New Analysis',
      ds?.dbId ?? null,
      matchingDashboard?.dbId ?? null,
    );
    if (created) {
      setActiveConvId(created.id);
      setMessages([]);
    }
  };

  const askQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || !fullDataset || !activeProfile || loading) return;

    let convId = activeConvId;
    if (!convId) {
      const ds = datasets.find((d) => d.id === fullDataset.id);
      const created = await onCreateConversation(
        q.slice(0, 60),
        ds?.dbId ?? null,
        matchingDashboard?.dbId ?? null,
      );
      if (created) {
        convId = created.id;
        setActiveConvId(created.id);
      }
    }

    const userMsg: AskNexoraMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const history = messages
      .filter((m): m is AskNexoraMessage & { role: 'user' | 'assistant' } =>
        m.role === 'user' || m.role === 'assistant',
      )
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const context = buildAskContext(
        fullDataset,
        activeProfile,
        fullDataset.rows,
        q,
        'Full saved dataset',
        history,
      );

      const response = await authFetch('/api/ask-nexora', {
        method: 'POST',
        body: JSON.stringify({
          ...context,
          conversationId: convId,
        }),
      });

      const payload = (await response.json()) as AskNexoraAnswer & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || 'Could not retrieve an AI analysis.');
      }

      const botMsg: AskNexoraMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: payload.answer,
        structured: payload,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Unable to reach AI Analyst.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          text: errText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleAddChart = async (sc: SuggestedChartPayload) => {
    if (!fullDataset) return;
    await onAddSuggestedChartToDashboard(fullDataset.id, {
      id: `ai-${Date.now()}`,
      title: sc.title,
      chartType: sc.chartType,
      xColumn: sc.xColumn,
      yColumn: sc.yColumn,
      agg: sc.agg,
      reason: sc.reason,
    });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askQuestion(input);
  };

  if (datasets.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl py-20 px-6 text-center max-w-xl mx-auto">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Upload a dataset to chat with AI Analyst
        </h2>
        <p className="mt-2 text-sm text-slate-500">
          AI Analyst runs real calculations on your saved dataset and can add suggested charts directly to your dashboard.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('datasets')}
          className="mt-6 inline-flex items-center gap-2 h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 text-sm font-medium text-white cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          Go to Datasets
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[calc(100vh-9.5rem)]">
      {/* Saved Conversations Sidebar */}
      <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
        <div className="p-3.5 border-b border-slate-100 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">Saved Chats</span>
          <button
            type="button"
            onClick={() => void handleNewChat()}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-medium cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            New
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-[260px] lg:max-h-none">
          {conversations.length === 0 ? (
            <p className="text-xs text-slate-400 p-3 text-center">
              Start a question to save your first analysis thread.
            </p>
          ) : (
            conversations.map((c) => {
              const active = c.id === activeConvId;
              return (
                <div
                  key={c.id}
                  className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs cursor-pointer ${
                    active ? 'bg-blue-50 text-blue-700 font-medium' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                  onClick={() => {
                    setActiveConvId(c.id);
                    if (c.datasetId) {
                      const ds = datasets.find((d) => d.dbId === c.datasetId);
                      if (ds) setSelectedDatasetId(ds.id);
                    }
                  }}
                >
                  <span className="truncate">{c.title}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onDeleteConversation(c.id).then(() => {
                        if (activeConvId === c.id) setActiveConvId(null);
                        onToast('Conversation deleted.', 'info');
                      });
                    }}
                    className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Main Chat Window */}
      <div className="lg:col-span-9 flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="text-slate-500">Dataset:</span>
            <select
              value={selectedDatasetId}
              onChange={(e) => setSelectedDatasetId(e.target.value)}
              className="h-8 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name} ({ds.rowCount.toLocaleString()} rows)
                </option>
              ))}
            </select>
          </div>
          {activeProfile && (
            <span className="text-xs text-slate-500">
              {activeProfile.domain} · Context-aware multi-turn analyst
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {loadingHistory ? (
            <div className="py-12 text-center text-xs text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-600" />
              Loading saved conversation…
            </div>
          ) : messages.length === 0 && fullDataset ? (
            <div className="py-10 text-center space-y-4">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Ask about {fullDataset.name}
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                I remember previous turns, explain results in plain language, and can suggest new charts you can add straight to your dashboard.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {DEFAULT_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void askQuestion(q)}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:border-blue-300 text-xs text-slate-700 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="bg-blue-600 max-w-xl rounded-2xl rounded-br-sm px-4 py-3 text-sm text-white">
                    {msg.text}
                  </div>
                </div>
              );
            }

            if (msg.role === 'error') {
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="max-w-xl rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{msg.text}</span>
                  </div>
                </div>
              );
            }

            const s = msg.structured;
            return (
              <div key={msg.id} className="flex justify-start">
                <div className="w-full max-w-2xl rounded-2xl rounded-bl-sm bg-slate-50 border border-slate-200 p-5 space-y-4">
                  <p className="text-sm text-slate-900 leading-relaxed">{msg.text}</p>

                  {s?.suggestedChart && (
                    <div className="rounded-xl bg-white border border-blue-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <BarChart3 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        <div className="text-xs min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            Suggested chart: {s.suggestedChart.title}
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            {s.suggestedChart.chartType} · {s.suggestedChart.yColumn} ({s.suggestedChart.agg}) by {s.suggestedChart.xColumn}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleAddChart(s.suggestedChart!)}
                        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add to dashboard
                      </button>
                    </div>
                  )}

                  {s && s.observedFindings.length > 0 && (
                    <div className="pt-3 border-t border-slate-200">
                      <div className="text-xs font-semibold text-emerald-700 mb-1.5">
                        Observed Findings
                      </div>
                      <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                        {s.observedFindings.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {s && s.assumptions.length > 0 && (
                    <div className="pt-3 border-t border-slate-200">
                      <div className="text-xs font-semibold text-amber-700 mb-1.5">
                        Caveats &amp; Limitations
                      </div>
                      <ul className="space-y-1 text-xs text-slate-600 list-disc pl-4">
                        {s.assumptions.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {s && s.recommendations.length > 0 && (
                    <div className="pt-3 border-t border-slate-200">
                      <div className="text-xs font-semibold text-blue-700 mb-1.5">
                        Recommended Checks
                      </div>
                      <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
                        {s.recommendations.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {s && s.followUpQuestions.length > 0 && (
                    <div className="pt-3 border-t border-slate-200 flex flex-wrap gap-2">
                      {s.followUpQuestions.map((fq) => (
                        <button
                          key={fq}
                          type="button"
                          disabled={loading}
                          onClick={() => void askQuestion(fq)}
                          className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-[11px] text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          {fq}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              Analysing your data and preparing a response…
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form onSubmit={handleSubmit} className="p-4 border-t border-slate-100 flex items-center gap-2.5">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading || !fullDataset}
            placeholder={
              fullDataset
                ? `Ask a follow-up question about ${fullDataset.name}…`
                : 'Loading dataset…'
            }
            className="flex-1 h-10 px-3.5 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading || !fullDataset}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-sm font-medium text-white disabled:opacity-45 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Ask
          </button>
        </form>
      </div>
    </div>
  );
}
