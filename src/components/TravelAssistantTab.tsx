import React, { useMemo, useState } from 'react';
import type { AppState, AssistantConversationThread, TravelTask } from '../types';
import {
  answerTravelQuestion,
  ASSISTANT_SAMPLE_QUESTIONS,
  AssistantActionProposal,
  AssistantAnswer,
  generateTravelInsights,
  TravelInsight
} from '../utils/travelAssistant';
import { uid } from '../utils/helpers';
import { sanitizeExternalUrl } from '../utils/security';
import type { DashNavTab } from '../utils/uiPrefs';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  Calculator,
  CheckCircle2,
  ExternalLink,
  FileSearch,
  Globe,
  HelpCircle,
  Info,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2
} from 'lucide-react';

interface TravelAssistantTabProps {
  state: AppState;
  onSelectDashTab: (tab: DashNavTab) => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onCreateTask: (task: TravelTask) => void;
  onExecuteAssistantAction?: (proposal: AssistantActionProposal) => void;
  onUpdateThreads?: (next: AssistantConversationThread[]) => void;
  onShowToast: (msg: string) => void;
}

export const TravelAssistantTab: React.FC<TravelAssistantTabProps> = ({
  state,
  onSelectDashTab,
  onOpenTrip,
  onCreateTask,
  onExecuteAssistantAction,
  onUpdateThreads,
  onShowToast
}) => {
  const [contextTripId, setContextTripId] = useState<string>('all');
  const [queryInput, setQueryInput] = useState('');
  const [history, setHistory] = useState<AssistantAnswer[]>([]);
  const [pendingAction, setPendingAction] = useState<AssistantActionProposal | null>(null);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);

  const showEvidence = state.settings.assistantShowEvidenceDetails !== false;
  const requireConfirm = state.settings.assistantConfirmActions !== false;
  const isProactive = state.settings.assistantSuggestionMode !== 'on_demand';
  const [showOnDemandInsights, setShowOnDemandInsights] = useState(false);
  const savedThreads = state.assistantThreads || [];

  const insights = useMemo(() => generateTravelInsights(state), [state]);
  const critical = insights.filter(i => i.severity === 'critical');
  const attention = insights.filter(i => i.severity === 'attention');
  const info = insights.filter(i => i.severity === 'info');

  const persistTurnToThread = (question: string, answer: AssistantAnswer) => {
    if (!onUpdateThreads) return;
    const now = Date.now();
    const userMsg = { id: uid('msg'), role: 'user' as const, text: question, timestamp: now };
    const assistantMsg = {
      id: uid('msg'),
      role: 'assistant' as const,
      text: answer.summary,
      summary: answer.summary,
      timestamp: now + 1
    };

    if (activeThreadId && savedThreads.some(t => t.id === activeThreadId)) {
      const next = savedThreads.map(t =>
        t.id === activeThreadId
          ? { ...t, messages: [...t.messages, userMsg, assistantMsg].slice(-30), updatedAt: now }
          : t
      );
      onUpdateThreads(next);
    } else {
      const scopeTrip =
        contextTripId !== 'all' ? state.trips.find(tr => tr.id === contextTripId) : null;
      const newThread: AssistantConversationThread = {
        id: uid('thr'),
        title: scopeTrip ? `${scopeTrip.name} — ${question.slice(0, 36)}` : question.slice(0, 48),
        scopeTripId: scopeTrip?.id || null,
        messages: [userMsg, assistantMsg],
        createdAt: now,
        updatedAt: now
      };
      setActiveThreadId(newThread.id);
      onUpdateThreads([newThread, ...savedThreads].slice(0, 20));
    }
  };

  const submitQuestion = (rawQuestion: string) => {
    const clean = rawQuestion.trim();
    if (!clean) return;
    const answer = answerTravelQuestion(
      clean,
      state,
      contextTripId === 'all' ? null : contextTripId
    );
    setHistory(prev => [answer, ...prev.slice(0, 9)]);
    persistTurnToThread(clean, answer);
    setQueryInput('');
  };

  const executeProposal = (proposal: AssistantActionProposal) => {
    if (proposal.kind === 'navigate_tab' && proposal.targetTab) {
      onSelectDashTab(proposal.targetTab);
      return;
    }
    if (proposal.kind === 'open_trip' && proposal.targetTripId) {
      onOpenTrip(proposal.targetTripId, proposal.targetTripTab || 'plan');
      return;
    }
    if (proposal.kind === 'create_task' && proposal.taskDraft) {
      const now = Date.now();
      onCreateTask({
        id: uid('task'),
        title: proposal.taskDraft.title,
        description: proposal.taskDraft.description,
        tripId: proposal.taskDraft.tripId || null,
        category: proposal.taskDraft.category,
        stage: 'before_departure',
        dueDate: proposal.taskDraft.dueDate || null,
        priority: proposal.taskDraft.priority,
        completed: false,
        createdAt: now,
        updatedAt: now
      });
      onShowToast(`Task created: "${proposal.taskDraft.title}"`);
      return;
    }
    if (onExecuteAssistantAction) {
      onExecuteAssistantAction(proposal);
    }
  };

  const handleProposalClick = (proposal: AssistantActionProposal) => {
    if (proposal.requiresConfirmation && requireConfirm) {
      setPendingAction(proposal);
    } else {
      executeProposal(proposal);
    }
  };

  const handleNavigateInsight = (ins: TravelInsight) => {
    if (ins.targetTripId) {
      onOpenTrip(ins.targetTripId, ins.category === 'budget' ? 'budget' : 'plan');
    } else {
      onSelectDashTab(ins.targetTab);
    }
  };

  const handleLoadThread = (thread: AssistantConversationThread) => {
    setActiveThreadId(thread.id);
    if (thread.scopeTripId) setContextTripId(thread.scopeTripId);
    const replayed: AssistantAnswer[] = thread.messages
      .filter(m => m.role === 'user')
      .slice(-5)
      .reverse()
      .map(m => answerTravelQuestion(m.text, state, thread.scopeTripId || null));
    setHistory(replayed);
    onShowToast(`Loaded thread "${thread.title}" (re-grounded on current records)`);
  };

  const handleDeleteThread = (id: string) => {
    if (!onUpdateThreads) return;
    onUpdateThreads(savedThreads.filter(t => t.id !== id));
    if (activeThreadId === id) setActiveThreadId(null);
    onShowToast('Removed saved assistant thread');
  };

  const renderSection = (title: string, items: TravelInsight[], tone: string) => {
    if (!items.length) return null;
    return (
      <section style={{ marginBottom: '22px' }}>
        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '10px',
            letterSpacing: '0.14em',
            textTransform: 'uppercase',
            color: tone,
            marginBottom: '10px',
            fontWeight: 600
          }}
        >
          {title} ({items.length})
        </div>
        <div style={{ display: 'grid', gap: '10px' }}>
          {items.map(item => (
            <div
              key={item.id}
              style={{
                background: 'var(--paper-raised)',
                border: '1px solid var(--paper-edge)',
                borderRadius: '10px',
                padding: '14px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '14px',
                flexWrap: 'wrap'
              }}
            >
              <div style={{ flex: '1 1 280px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  {item.severity === 'critical' ? (
                    <AlertTriangle size={15} style={{ color: 'var(--red)' }} />
                  ) : item.severity === 'attention' ? (
                    <AlertTriangle size={15} style={{ color: 'var(--brass-dark)' }} />
                  ) : (
                    <Info size={15} style={{ color: 'var(--ink-soft)' }} />
                  )}
                  <strong style={{ fontSize: '14px' }}>{item.title}</strong>
                  <span
                    style={{
                      fontSize: '10px',
                      fontFamily: 'var(--font-mono)',
                      textTransform: 'uppercase',
                      color: 'var(--ink-soft)'
                    }}
                  >
                    {item.category}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--ink-soft)', lineHeight: 1.5 }}>
                  {item.explanation}
                </p>
              </div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => handleNavigateInsight(item)}>
                Inspect <ArrowRight size={13} />
              </button>
            </div>
          ))}
        </div>
      </section>
    );
  };

  const describePendingAction = (act: AssistantActionProposal) => {
    if (act.taskDraft) {
      return {
        heading: act.taskDraft.title,
        body: act.taskDraft.description,
        meta: `Due: ${act.taskDraft.dueDate || 'Unscheduled'} · Priority: ${act.taskDraft.priority} · Category: ${act.taskDraft.category.replace(/_/g, ' ')}`,
        cta: 'Confirm & Create Task'
      };
    }
    if (act.researchDraft) {
      return {
        heading: act.researchDraft.title,
        body: act.researchDraft.notes,
        meta: `Domain: ${act.researchDraft.domain} · Destination: ${act.researchDraft.destinationLabel || 'General'}`,
        cta: 'Confirm & Save Research'
      };
    }
    if (act.itineraryDraft) {
      return {
        heading: act.itineraryDraft.name,
        body: act.itineraryDraft.notes || 'Adds this item as an unconfirmed itinerary Idea (never creates a reservation).',
        meta: `Section: ${act.itineraryDraft.sheet} · Status: Idea`,
        cta: 'Confirm & Add to Itinerary'
      };
    }
    if (act.packingDraft) {
      return {
        heading: `${act.packingDraft.name} (×${act.packingDraft.qty})`,
        body: 'Adds this item to your selected trip packing list.',
        meta: `Category: ${act.packingDraft.category}`,
        cta: 'Confirm & Add Packing Item'
      };
    }
    if (act.journalDraft) {
      return {
        heading: act.journalDraft.title,
        body: 'Creates a new Draft entry in Travel Journal & Memories.',
        meta: `Date: ${act.journalDraft.date} · Status: Draft`,
        cta: 'Confirm & Create Journal Draft'
      };
    }
    return {
      heading: act.label,
      body: 'Confirm executing this Travel Assistant proposal.',
      meta: 'No existing bookings or sensitive records will be modified.',
      cta: 'Confirm Action'
    };
  };

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            width: '100%',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div>
            <div className="workspace-kicker">
              6-Tier Evidence Classification · Cross-Workspace Personal Intelligence
            </div>
            <h1 className="detail-title">Travel Assistant</h1>
            <p className="detail-sub">
              Ask questions across your travel profile, research, trips, bookings, calendar, wallet (masked), finance, journal, and archive—with strict fact vs inference separation and confirmation-gated actions.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              aria-label="Trip scope for assistant"
              value={contextTripId}
              onChange={e => setContextTripId(e.target.value)}
              style={{
                padding: '8px 12px',
                fontSize: '12px',
                borderRadius: '6px',
                border: '1px solid rgba(255,255,255,0.28)',
                background: 'rgba(255,255,255,0.12)',
                color: '#fff'
              }}
            >
              <option value="all" style={{ color: '#111' }}>
                All Trips &amp; Next Upcoming
              </option>
              {state.trips
                .filter(t => !t.isArchived)
                .map(t => (
                  <option key={t.id} value={t.id} style={{ color: '#111' }}>
                    Focus: {t.name}
                  </option>
                ))}
            </select>
            {activeThreadId && (
              <button
                type="button"
                className="btn-ghost btn-sm"
                style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.35)' }}
                onClick={() => {
                  setActiveThreadId(null);
                  setHistory([]);
                }}
              >
                New Thread
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Query Box */}
      <section
        aria-label="Ask Travel Assistant"
        style={{
          background: 'var(--paper-raised)',
          border: '1px solid var(--paper-edge)',
          borderRadius: '10px',
          padding: '18px',
          marginBottom: '16px'
        }}
      >
        <form
          onSubmit={e => {
            e.preventDefault();
            submitQuestion(queryInput);
          }}
          style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}
        >
          <input
            type="text"
            placeholder="Ask across trips, preferences, research, wallet expiry, packing, or finance…"
            value={queryInput}
            onChange={e => setQueryInput(e.target.value)}
            style={{ flex: '1 1 280px', padding: '10px 12px', fontSize: '13.5px' }}
          />
          <button type="submit" className="btn-primary" disabled={!queryInput.trim()}>
            <Send size={14} /> Ask Assistant
          </button>
        </form>

        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '10px',
            textTransform: 'uppercase',
            letterSpacing: '0.1em',
            color: 'var(--ink-soft)',
            marginBottom: '8px'
          }}
        >
          Suggested Cross-Workspace Questions
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {ASSISTANT_SAMPLE_QUESTIONS.map(q => (
            <button
              key={q}
              type="button"
              className="btn-ghost btn-sm"
              style={{ fontSize: '11.5px', textAlign: 'left' }}
              onClick={() => submitQuestion(q)}
            >
              <HelpCircle size={12} /> {q}
            </button>
          ))}
        </div>
      </section>

      {/* Saved Conversation Threads (Persisted without replacing authoritative records) */}
      {savedThreads.length > 0 && (
        <section
          aria-label="Saved Assistant Threads"
          style={{
            background: 'var(--paper)',
            border: '1px solid var(--line)',
            borderRadius: '10px',
            padding: '12px 14px',
            marginBottom: '18px'
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '8px',
              gap: '8px',
              flexWrap: 'wrap'
            }}
          >
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '10px',
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
                color: 'var(--ink-soft)'
              }}
            >
              <MessageSquare size={11} style={{ display: 'inline', marginRight: '5px' }} />
              Saved Threads ({savedThreads.length}) · Conversations never replace authoritative trip records
            </span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {savedThreads.slice(0, 8).map(th => (
              <div
                key={th.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  border: `1px solid ${activeThreadId === th.id ? 'var(--brass)' : 'var(--line)'}`,
                  borderRadius: '6px',
                  background: activeThreadId === th.id ? 'var(--paper-warm)' : 'var(--paper-raised)'
                }}
              >
                <button
                  type="button"
                  onClick={() => handleLoadThread(th)}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: '5px 8px',
                    fontSize: '11.5px',
                    cursor: 'pointer',
                    color: 'var(--ink)'
                  }}
                >
                  <Bookmark size={11} style={{ display: 'inline', marginRight: '4px' }} />
                  {th.title} ({Math.ceil(th.messages.length / 2)})
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteThread(th.id)}
                  title="Delete thread"
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: '5px 6px',
                    cursor: 'pointer',
                    color: 'var(--ink-soft)'
                  }}
                >
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Answers Stream with 6-Tier Evidence Classification */}
      {history.length > 0 && (
        <section style={{ marginBottom: '24px', display: 'grid', gap: '14px' }} aria-label="Assistant responses">
          {history.map((ans, idx) => (
            <article
              key={`${ans.question}-${idx}`}
              style={{
                background: 'var(--paper-raised)',
                border: '1px solid var(--paper-edge)',
                borderRadius: '10px',
                padding: '18px'
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10.5px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.1em',
                  color: 'var(--brass-dark)',
                  marginBottom: '4px'
                }}
              >
                Query · {ans.question}
              </div>
              <h2 style={{ margin: '0 0 12px', fontFamily: 'var(--font-display)', fontSize: '20px', lineHeight: 1.3 }}>
                {ans.summary}
              </h2>

              {showEvidence && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
                    gap: '12px',
                    marginBottom: '12px'
                  }}
                >
                  {/* Tier 1: Recorded Facts */}
                  <div style={{ padding: '12px', background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: '8px' }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10px',
                        textTransform: 'uppercase',
                        color: 'var(--navy)',
                        fontWeight: 600,
                        marginBottom: '8px'
                      }}
                    >
                      <ShieldCheck size={13} /> 1. Recorded Facts ({ans.facts.length})
                    </div>
                    {ans.facts.length === 0 ? (
                      <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>No matching records saved yet.</div>
                    ) : (
                      <div style={{ display: 'grid', gap: '8px' }}>
                        {ans.facts.map((f, fi) => (
                          <div
                            key={fi}
                            style={{
                              fontSize: '12.5px',
                              borderTop: fi > 0 ? '1px solid var(--line)' : 'none',
                              paddingTop: fi > 0 ? '6px' : 0
                            }}
                          >
                            <strong style={{ display: 'block' }}>{f.label}</strong>
                            <span style={{ color: 'var(--ink-soft)' }}>{f.detail}</span>
                            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-soft)', marginTop: '2px' }}>
                              Source: {f.sourceType}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Tier 2: Sourced External Info (when present) */}
                  {(ans.sourcedExternalInfo || []).length > 0 && (
                    <div style={{ padding: '12px', background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: '8px' }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '10px',
                          textTransform: 'uppercase',
                          color: 'var(--navy)',
                          fontWeight: 600,
                          marginBottom: '8px'
                        }}
                      >
                        <Globe size={13} /> 2. Sourced References ({ans.sourcedExternalInfo.length})
                      </div>
                      <div style={{ display: 'grid', gap: '8px' }}>
                        {ans.sourcedExternalInfo.map((src, si) => (
                          <div
                            key={si}
                            style={{
                              fontSize: '12px',
                              borderTop: si > 0 ? '1px solid var(--line)' : 'none',
                              paddingTop: si > 0 ? '6px' : 0
                            }}
                          >
                            <strong>{src.sourceTitle}</strong> ({src.evidenceQuality.replace(/_/g, ' ')})
                            <div style={{ color: 'var(--ink-soft)' }}>{src.detail}</div>
                            {(() => {
                              const safeHref = sanitizeExternalUrl(src.sourceUrl);
                              if (!safeHref) return null;
                              return (
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ fontSize: '11px', color: 'var(--brass-dark)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                                >
                                  Open link <ExternalLink size={10} />
                                </a>
                              );
                            })()}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Tier 3 & 4: Inferred Guidance & Estimates */}
                  <div style={{ padding: '12px', background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: '8px' }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10px',
                        textTransform: 'uppercase',
                        color: 'var(--brass-dark)',
                        fontWeight: 600,
                        marginBottom: '8px'
                      }}
                    >
                      <FileSearch size={13} /> 3–4. Inferred Guidance &amp; Estimates
                    </div>
                    {ans.inferences.map((inf, ii) => (
                      <div key={ii} style={{ fontSize: '12.5px', marginBottom: '8px' }}>
                        <strong>{inf.label}</strong>
                        <div style={{ color: 'var(--ink-soft)' }}>{inf.detail}</div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-soft)' }}>
                          Basis: {inf.basis}
                        </div>
                      </div>
                    ))}
                    {(ans.estimates || []).map((est, ei) => (
                      <div key={`est-${ei}`} style={{ fontSize: '12.5px', marginBottom: '8px', paddingTop: '6px', borderTop: '1px solid var(--line)' }}>
                        <strong style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Calculator size={11} /> [Estimate] {est.label}
                        </strong>
                        <div style={{ color: 'var(--ink-soft)' }}>{est.detail}</div>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-soft)' }}>
                          Basis: {est.basis}
                        </div>
                      </div>
                    ))}
                    {ans.inferences.length === 0 && (ans.estimates || []).length === 0 && (
                      <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                        Answer derived solely from direct recorded facts.
                      </div>
                    )}
                  </div>

                  {/* Tier 5: Missing Information */}
                  {ans.missingInformation.length > 0 && (
                    <div style={{ padding: '12px', background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: '8px' }}>
                      <div
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '10px',
                          textTransform: 'uppercase',
                          color: 'var(--red)',
                          fontWeight: 600,
                          marginBottom: '8px'
                        }}
                      >
                        5. Missing Information ({ans.missingInformation.length})
                      </div>
                      {ans.missingInformation.map((m, mi) => (
                        <div key={mi} style={{ fontSize: '12px', color: 'var(--ink-soft)', marginBottom: '4px' }}>
                          • {m}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tier 6: Uncertainty Requiring Confirmation */}
              <div
                style={{
                  fontSize: '11.5px',
                  color: 'var(--ink-soft)',
                  marginBottom: '12px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '6px'
                }}
              >
                <Info size={13} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  <strong>6. Uncertainty &amp; Verification:</strong> {ans.uncertaintyNote}
                </span>
              </div>

              {ans.proposedActions.length > 0 && (
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    paddingTop: '10px',
                    borderTop: '1px solid var(--line)'
                  }}
                >
                  {ans.proposedActions.map(act => (
                    <button
                      key={act.id}
                      type="button"
                      className={act.requiresConfirmation ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
                      onClick={() => handleProposalClick(act)}
                    >
                      {act.requiresConfirmation ? <Plus size={12} /> : <ArrowRight size={12} />}
                      {act.label}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      {/* Guardrail Disclosure */}
      <div
        style={{
          marginBottom: '18px',
          padding: '10px 14px',
          borderRadius: '8px',
          background: 'var(--paper-raised)',
          border: '1px solid var(--paper-edge)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontSize: '12px',
          color: 'var(--ink-soft)'
        }}
      >
        <Sparkles size={16} style={{ color: 'var(--brass-dark)', flexShrink: 0 }} />
        <span>
          Zero-cost local intelligence: passport/ID numbers are automatically redacted, inferred preferences are never silently promoted, and every workspace creation requires your explicit confirmation.
        </span>
      </div>

      {/* Live Portfolio Alerts */}
      {!isProactive && !showOnDemandInsights ? (
        <div
          style={{
            background: 'var(--paper-raised)',
            border: '1px solid var(--paper-edge)',
            borderRadius: '10px',
            padding: '18px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap'
          }}
        >
          <div>
            <strong style={{ fontSize: '14px' }}>On-Demand Guidance Mode Active</strong>
            <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)', marginTop: '2px' }}>
              Proactive alerts are paused ({insights.length} ready for inspection). Ask a question above or reveal alerts on demand.
            </div>
          </div>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setShowOnDemandInsights(true)}>
            Reveal Portfolio Alerts ({insights.length})
          </button>
        </div>
      ) : insights.length === 0 ? (
        <div
          style={{
            background: 'var(--paper-raised)',
            border: '1px solid var(--paper-edge)',
            borderRadius: '10px',
            padding: '36px',
            textAlign: 'center',
            color: 'var(--ink-soft)'
          }}
        >
          <CheckCircle2 size={28} style={{ color: 'var(--green)', marginBottom: '8px' }} />
          <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)' }}>
            All clear across your saved records
          </div>
          <p style={{ fontSize: '12.5px', marginTop: '4px' }}>
            No expiring documents, connection conflicts, overdue tasks, pending inbox reviews, or budget overruns detected.
          </p>
        </div>
      ) : (
        <>
          {renderSection('Priority Action Needed', critical, 'var(--red)')}
          {renderSection('Upcoming Readiness & Deadlines', attention, 'var(--brass-dark)')}
          {renderSection('Helpful Gaps & Recommendations', info, 'var(--ink-soft)')}
        </>
      )}

      {/* Confirmation Modal for All Mutating Assistant Actions */}
      {pendingAction && (
        <div className="modal-backdrop open" onClick={() => setPendingAction(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            {(() => {
              const info = describePendingAction(pendingAction);
              return (
                <>
                  <h3 style={{ marginTop: 0, fontFamily: 'var(--font-display)' }}>Confirm Assistant Action</h3>
                  <p style={{ fontSize: '13px', color: 'var(--ink-soft)', lineHeight: 1.5 }}>
                    Review the draft record below before saving. No existing reservations, financial records, or sensitive wallet numbers will be altered.
                  </p>
                  <div
                    style={{
                      padding: '12px',
                      background: 'var(--paper)',
                      border: '1px solid var(--paper-edge)',
                      borderRadius: '8px',
                      fontSize: '13px',
                      display: 'grid',
                      gap: '4px',
                      marginBottom: '14px'
                    }}
                  >
                    <strong>{info.heading}</strong>
                    <span style={{ color: 'var(--ink-soft)' }}>{info.body}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                      {info.meta}
                    </span>
                  </div>
                  <div className="modal-actions">
                    <button type="button" className="btn-ghost" onClick={() => setPendingAction(null)}>
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => {
                        const act = pendingAction;
                        setPendingAction(null);
                        executeProposal(act);
                      }}
                    >
                      {info.cta}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
