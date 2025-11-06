'use client';

import { useMemo, useState } from 'react';
import { departments, type DepartmentDefinition, type DepartmentTool } from '../lib/departments';
import { AdjustmentsHorizontalIcon, BoltIcon, CheckCircleIcon, ClockIcon, SparklesIcon } from '@heroicons/react/24/outline';
import { AnimatePresence, motion } from 'framer-motion';
import clsx from 'clsx';

const DEFAULT_DEPARTMENT_ID = departments[0]?.id ?? 'revenue-ops';

type ChatRole = 'user' | 'assistant';

type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  timestamp: number;
};

type TaskStatus = 'monitoring' | 'needs_attention' | 'awaiting_review';

type Task = {
  id: string;
  departmentId: string;
  title: string;
  cadence: string;
  owner: string;
  lastRun: string;
  status: TaskStatus;
  description: string;
};

const statusCopy: Record<TaskStatus, { label: string; tone: string }> = {
  monitoring: { label: 'Monitoring', tone: 'text-emerald-400' },
  needs_attention: { label: 'Needs Attention', tone: 'text-amber-300' },
  awaiting_review: { label: 'Awaiting Review', tone: 'text-sky-300' }
};

const taskSeed: Task[] = [
  {
    id: 'task-01',
    departmentId: 'revenue-ops',
    title: 'Rev rec sync with finance',
    cadence: 'Weekly',
    owner: 'Ivy Hart',
    lastRun: '2024-05-03',
    status: 'awaiting_review',
    description: 'AI compiled reconciliation summary and flagged two anomalies requiring sign-off.'
  },
  {
    id: 'task-02',
    departmentId: 'engineering',
    title: 'Incident retro follow-up',
    cadence: 'Per SEV1',
    owner: 'Noah Patel',
    lastRun: '2024-05-06',
    status: 'needs_attention',
    description: 'Runbook was executed but action items still need DRIs confirmed.'
  },
  {
    id: 'task-03',
    departmentId: 'people-ops',
    title: 'Pulse survey sentiment rollup',
    cadence: 'Monthly',
    owner: 'Riley Chen',
    lastRun: '2024-05-02',
    status: 'monitoring',
    description: 'Assistant continues to ingest survey responses and surface trending topics.'
  },
  {
    id: 'task-04',
    departmentId: 'finance',
    title: 'Cloud spend variance report',
    cadence: 'Daily',
    owner: 'Dana Miller',
    lastRun: '2024-05-07',
    status: 'awaiting_review',
    description: 'Variance brief ready for review before notifying budget owners.'
  }
];

const iconsByToolType: Record<DepartmentTool['type'], JSX.Element> = {
  workflow: <BoltIcon className="h-5 w-5 text-brand-300" />,
  insight: <SparklesIcon className="h-5 w-5 text-sky-300" />,
  playbook: <AdjustmentsHorizontalIcon className="h-5 w-5 text-emerald-300" />
};

const helperResponse = (dept: DepartmentDefinition, content: string) => {
  const focus = dept.aiFocus.join(', ');
  return `Synthesized via ${dept.name} rails. Focus areas: ${focus}.\nActionable next steps drafted for review: ${content.slice(0, 180)}...`;
};

const INITIAL_CHAT_STATE: Record<string, ChatMessage[]> = departments.reduce(
  (bucket, dept) => {
    bucket[dept.id] = [
      {
        id: `${dept.id}-welcome`,
        role: 'assistant',
        content: `You are now in ${dept.name}. I am tuned for ${dept.aiFocus.join(', ')}. Ask anything or launch a tool.`,
        timestamp: Date.now()
      }
    ];
    return bucket;
  },
  {} as Record<string, ChatMessage[]>
);

export default function AssistantDashboard() {
  const [selectedDepartment, setSelectedDepartment] = useState<string>(DEFAULT_DEPARTMENT_ID);
  const [messagesByDepartment, setMessagesByDepartment] = useState<Record<string, ChatMessage[]>>(
    INITIAL_CHAT_STATE
  );
  const [draftMessage, setDraftMessage] = useState('');
  const [activeTasks, setActiveTasks] = useState<Task[]>(taskSeed);
  const [typingDepartment, setTypingDepartment] = useState<string | null>(null);
  const [toolDrafts, setToolDrafts] = useState<Record<string, Record<string, string>>>({});

  const department = useMemo(
    () => departments.find((entry) => entry.id === selectedDepartment) ?? departments[0],
    [selectedDepartment]
  );

  const filteredTasks = useMemo(() => {
    return activeTasks.filter((task) => task.departmentId === department?.id);
  }, [activeTasks, department]);

  const messages = messagesByDepartment[selectedDepartment] ?? [];

  const pushMessage = (deptId: string, message: ChatMessage) => {
    setMessagesByDepartment((prev) => ({
      ...prev,
      [deptId]: [...(prev[deptId] ?? []), message]
    }));
  };

  const handleSend = () => {
    if (!draftMessage.trim()) return;
    const trimmed = draftMessage.trim();
    setDraftMessage('');
    const now = Date.now();
    const userMessage: ChatMessage = {
      id: `${selectedDepartment}-user-${now}`,
      role: 'user',
      content: trimmed,
      timestamp: now
    };

    pushMessage(selectedDepartment, userMessage);

    setTypingDepartment(selectedDepartment);
    const deptRef = department;
    setTimeout(() => {
      setTypingDepartment((currentTyping) => (currentTyping === deptRef?.id ? null : currentTyping));
      if (!deptRef) return;
      const reply: ChatMessage = {
        id: `${deptRef.id}-assistant-${Date.now()}`,
        role: 'assistant',
        content: helperResponse(deptRef, trimmed),
        timestamp: Date.now()
      };
      setMessagesByDepartment((prev) => ({
        ...prev,
        [deptRef.id]: [...(prev[deptRef.id] ?? []), reply]
      }));
    }, 600 + Math.random() * 700);
  };

  const handleToolFieldChange = (toolId: string, fieldId: string, value: string) => {
    setToolDrafts((prev) => ({
      ...prev,
      [toolId]: {
        ...(prev[toolId] ?? {}),
        [fieldId]: value
      }
    }));
  };

  const runToolAction = (tool: DepartmentTool, actionId: string) => {
    const values = toolDrafts[tool.id] ?? {};
    const summary = Object.entries(values)
      .map(([field, value]) => `${field}: ${value}`)
      .join('\n');

    const now = Date.now();
    const userMessage: ChatMessage = {
      id: `${tool.id}-tool-${now}`,
      role: 'user',
      content: `🔧 ${tool.name} -> ${actionId}\n${summary || 'No parameters provided'}`,
      timestamp: now
    };

    pushMessage(selectedDepartment, userMessage);
    setTypingDepartment(selectedDepartment);

    const deptRef = department;
    setTimeout(() => {
      setTypingDepartment((currentTyping) => (currentTyping === deptRef?.id ? null : currentTyping));
      if (!deptRef) return;
      const reply: ChatMessage = {
        id: `${tool.id}-assistant-${Date.now()}`,
        role: 'assistant',
        content: `${tool.name} synchronized. ${deptRef.name} assistant prepared follow-up recommendations.`,
        timestamp: Date.now()
      };
      setMessagesByDepartment((prev) => ({
        ...prev,
        [deptRef.id]: [...(prev[deptRef.id] ?? []), reply]
      }));
    }, 500 + Math.random() * 600);
  };

  const mutateTaskStatus = (taskId: string, status: TaskStatus) => {
    setActiveTasks((prev) =>
      prev.map((task) => (task.id === taskId ? { ...task, status } : task))
    );
  };

  return (
    <div className="relative min-h-screen noise-bg">
      <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 opacity-90" />
      <div className="relative z-10 mx-auto flex min-h-screen max-w-[1440px] flex-col gap-6 px-6 py-8">
        <header className="glass flex flex-col gap-3 rounded-3xl border border-white/10 px-8 py-6 shadow-panel">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.25em] text-brand-300/90">Aegis Enterprise Assistant</p>
              <h1 className="text-3xl font-semibold text-white">Command center for department-aware AI copilots</h1>
            </div>
            <div className="hidden items-center gap-4 md:flex">
              <div className="rounded-full border border-white/10 px-4 py-2 text-sm text-slate-200/80">
                <span className="font-semibold text-white">Live Rails:</span> {department?.name}
              </div>
              <div className="flex items-center gap-2 rounded-full bg-brand-500/10 px-4 py-2 text-brand-200">
                <SparklesIcon className="h-4 w-4" />
                <span className="text-sm">Model tuned for enterprise context</span>
              </div>
            </div>
          </div>
          <p className="max-w-3xl text-sm text-slate-300/80">
            Blend guided tooling and open dialogue per business function. Each department surfaces bespoke automations while the assistant maintains institutional memory and monitors scheduled tasks that require human judgment.
          </p>
        </header>

        <main className="grid flex-1 gap-6 lg:grid-cols-[280px_1fr_320px] xl:grid-cols-[300px_1fr_360px]">
          <aside className="glass flex flex-col gap-3 rounded-3xl border border-white/10 p-4 shadow-panel">
            <div className="mb-2 flex items-center justify-between text-xs uppercase tracking-[0.3em] text-slate-400">
              <span>Departments</span>
              <span>{departments.length.toString().padStart(2, '0')}</span>
            </div>
            <div className="flex flex-col gap-3">
              {departments.map((dept) => (
                <button
                  key={dept.id}
                  onClick={() => setSelectedDepartment(dept.id)}
                  className={clsx(
                    'rounded-2xl border border-transparent p-4 text-left transition duration-150 ease-out',
                    'bg-white/0 hover:bg-white/5',
                    selectedDepartment === dept.id && 'bg-white/10 border-white/10 shadow-inner shadow-white/10'
                  )}
                >
                  <p className="text-sm font-semibold text-white">{dept.name}</p>
                  <p className="mt-1 text-xs text-slate-300/80">{dept.summary}</p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {dept.aiFocus.map((item) => (
                      <span
                        key={item}
                        className="rounded-full bg-brand-500/10 px-2 py-1 text-[10px] uppercase tracking-wide text-brand-200"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
            <div className="mt-auto rounded-2xl border border-white/5 bg-white/5 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-slate-200/90">
                Persona
              </p>
              <p className="mt-2 text-sm text-slate-200/80">{department?.persona}</p>
            </div>
          </aside>

          <section className="glass flex flex-col rounded-3xl border border-white/10 shadow-panel">
            <div className="flex items-center justify-between border-b border-white/5 p-5">
              <div>
                <h2 className="text-xl font-semibold text-white">{department?.name} Copilot</h2>
                <p className="text-xs text-slate-300/80">{department?.starterPrompt}</p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300/70">
                <span className="flex items-center gap-1 rounded-full bg-white/5 px-3 py-1">
                  <ClockIcon className="h-3.5 w-3.5" />
                  {messages.length} messages in context
                </span>
              </div>
            </div>
            <div className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {messages.map((message) => (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={clsx('max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-6', {
                      'ml-auto bg-brand-500/10 text-brand-100': message.role === 'user',
                      'bg-white/8 text-slate-100': message.role === 'assistant'
                    })}
                  >
                    <p className="whitespace-pre-wrap break-words">{message.content}</p>
                    <span className="mt-2 block text-[10px] uppercase tracking-[0.3em] text-slate-400/70">
                      {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </motion.div>
                ))}
                <AnimatePresence>
                  {typingDepartment === selectedDepartment ? (
                    <motion.div
                      key="typing"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 10 }}
                      className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs text-slate-200/80"
                    >
                      <SparklesIcon className="h-4 w-4 animate-pulse" />
                      Generating response...
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
              <div className="border-t border-white/5 bg-slate-900/60 p-5">
                <div className="rounded-2xl border border-white/10 bg-slate-900/80 shadow-inner shadow-black/40">
                  <textarea
                    value={draftMessage}
                    onChange={(event) => setDraftMessage(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        handleSend();
                      }
                    }}
                    rows={3}
                    className="w-full resize-none rounded-2xl bg-transparent px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
                    placeholder={`Ask ${department?.name} assistant or reference a tool output...`}
                  />
                  <div className="flex items-center justify-between border-t border-white/5 px-4 py-2">
                    <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-slate-400">
                      <SparklesIcon className="h-3.5 w-3.5" />
                      AI Copilot Ready
                    </div>
                    <button
                      onClick={handleSend}
                      className="rounded-full bg-brand-500 px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em] text-white transition hover:bg-brand-400"
                    >
                      Send
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <aside className="flex flex-col gap-4">
            <section className="glass rounded-3xl border border-white/10 p-5 shadow-panel">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-[0.35em] text-slate-200/90">
                  Tool Dock
                </h3>
                <span className="text-[10px] uppercase tracking-[0.35em] text-slate-400">
                  {department?.tools.length.toString().padStart(2, '0')}
                </span>
              </div>
              <div className="mt-4 flex flex-col gap-4">
                {department?.tools.map((tool) => (
                  <div key={tool.id} className="rounded-2xl border border-white/5 bg-slate-900/60 p-4">
                    <div className="flex items-start gap-3">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-brand-500/10">
                        {iconsByToolType[tool.type]}
                      </span>
                      <div className="flex-1">
                        <p className="text-sm font-semibold text-white">{tool.name}</p>
                        <p className="mt-1 text-xs text-slate-300/80">{tool.description}</p>
                      </div>
                    </div>
                    {tool.fields?.length ? (
                      <div className="mt-3 flex flex-col gap-3">
                        {tool.fields.map((field) => (
                          <div key={field.id} className="flex flex-col gap-1.5">
                            <label className="text-[11px] uppercase tracking-[0.35em] text-slate-400">
                              {field.label}
                            </label>
                            {field.type === 'textarea' ? (
                              <textarea
                                value={toolDrafts[tool.id]?.[field.id] ?? ''}
                                onChange={(event) =>
                                  handleToolFieldChange(tool.id, field.id, event.target.value)
                                }
                                rows={3}
                                placeholder={field.placeholder}
                                className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-brand-400/60 focus:outline-none"
                              />
                            ) : field.type === 'select' ? (
                              <select
                                value={toolDrafts[tool.id]?.[field.id] ?? ''}
                                onChange={(event) =>
                                  handleToolFieldChange(tool.id, field.id, event.target.value)
                                }
                                className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs text-slate-100 focus:border-brand-400/60 focus:outline-none"
                              >
                                <option value="" disabled>
                                  Select option
                                </option>
                                {field.options?.map((option) => (
                                  <option key={option} value={option} className="bg-slate-900">
                                    {option}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
                                value={toolDrafts[tool.id]?.[field.id] ?? ''}
                                onChange={(event) =>
                                  handleToolFieldChange(tool.id, field.id, event.target.value)
                                }
                                placeholder={field.placeholder}
                                className="rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-brand-400/60 focus:outline-none"
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {tool.actions?.length ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {tool.actions.map((action) => (
                          <button
                            key={action.id}
                            onClick={() => runToolAction(tool, action.id)}
                            className={clsx(
                              'rounded-full px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.3em] transition',
                              action.tone === 'critical' && 'bg-rose-500/80 text-white hover:bg-rose-400',
                              action.tone === 'success' && 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-400/30',
                              (!action.tone || action.tone === 'default') &&
                                'bg-brand-500/20 text-brand-100 hover:bg-brand-400/25'
                            )}
                          >
                            {action.label}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>

            <section className="glass rounded-3xl border border-white/10 p-5 shadow-panel">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-[0.35em] text-slate-200/90">
                  Recurring Signals
                </h3>
                <span className="text-[10px] uppercase tracking-[0.35em] text-slate-400">
                  {filteredTasks.length.toString().padStart(2, '0')}
                </span>
              </div>
              <div className="mt-4 space-y-3">
                {filteredTasks.map((task) => (
                  <div key={task.id} className="rounded-2xl border border-white/5 bg-slate-900/60 p-4">
                    <div className="flex items-baseline justify-between">
                      <p className="text-sm font-semibold text-white">{task.title}</p>
                      <span className={clsx('flex items-center gap-1 text-xs', statusCopy[task.status].tone)}>
                        <CheckCircleIcon className="h-4 w-4" />
                        {statusCopy[task.status].label}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-slate-300/80">{task.description}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.3em] text-slate-400">
                      <span className="rounded-full border border-white/10 px-2 py-1">{task.cadence}</span>
                      <span className="rounded-full border border-white/10 px-2 py-1">Owner: {task.owner}</span>
                      <span className="rounded-full border border-white/10 px-2 py-1">Last: {task.lastRun}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        onClick={() => mutateTaskStatus(task.id, 'awaiting_review')}
                        className="rounded-full border border-sky-400/30 px-3 py-1 text-[10px] uppercase tracking-[0.3em] text-sky-200 hover:bg-sky-400/10"
                      >
                        Needs Review
                      </button>
                      <button
                        onClick={() => mutateTaskStatus(task.id, 'needs_attention')}
                        className="rounded-full border border-amber-400/30 px-3 py-1 text-[10px] uppercase tracking-[0.3em] text-amber-200 hover:bg-amber-400/10"
                      >
                        Flag Attention
                      </button>
                      <button
                        onClick={() => mutateTaskStatus(task.id, 'monitoring')}
                        className="rounded-full border border-emerald-400/30 px-3 py-1 text-[10px] uppercase tracking-[0.3em] text-emerald-200 hover:bg-emerald-400/10"
                      >
                        Clear & Monitor
                      </button>
                    </div>
                  </div>
                ))}
                {!filteredTasks.length ? (
                  <div className="rounded-2xl border border-white/5 bg-slate-900/60 p-4 text-xs text-slate-400">
                    No background automations configured for this department yet. Activate a tool to begin tracking.
                  </div>
                ) : null}
              </div>
            </section>
          </aside>
        </main>
      </div>
    </div>
  );
}
