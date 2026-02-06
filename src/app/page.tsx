"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  type FormEvent,
} from "react";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface Project {
  id: string;
  name: string;
  basePath: string;
  fileExtensions: string[];
  createdAt: string;
  updatedAt: string;
}

interface Source {
  projectName: string;
  filePath: string;
  similarity: number;
}

/* ------------------------------------------------------------------ */
/*  Helper: extract text content from UIMessage parts                  */
/* ------------------------------------------------------------------ */

function getMessageText(message: UIMessage): string {
  return message.parts
    .filter((p) => p.type === "text")
    .map((p) => (p as { type: "text"; text: string }).text)
    .join("");
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function ChatPage() {
  /* ---- project selector state ---- */
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);

  /* ---- sources keyed by assistant message id ---- */
  const [sourcesMap, setSourcesMap] = useState<Record<string, Source[]>>({});

  /* ---- input state (managed manually since v6 useChat doesn't provide it) ---- */
  const [input, setInput] = useState("");

  /* ---- ref to keep selectedProjectIds current for the transport body fn ---- */
  const selectedIdsRef = useRef(selectedProjectIds);
  selectedIdsRef.current = selectedProjectIds;

  /* ---- pending sources holder: custom fetch sets this, onFinish reads it ---- */
  const pendingSourcesRef = useRef<Source[] | null>(null);

  /* ---- scroll ref ---- */
  const messagesEndRef = useRef<HTMLDivElement>(null);

  /* ---- custom fetch that intercepts X-Sources header ---- */
  const customFetch: typeof globalThis.fetch = useCallback(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const response = await globalThis.fetch(input, init);

      const sourcesHeader = response.headers.get("X-Sources");
      if (sourcesHeader) {
        try {
          pendingSourcesRef.current = JSON.parse(sourcesHeader) as Source[];
        } catch {
          pendingSourcesRef.current = null;
        }
      } else {
        pendingSourcesRef.current = null;
      }

      return response;
    },
    [],
  );

  /* ---- transport with dynamic body ---- */
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        body: () => ({ projectIds: selectedIdsRef.current }),
        fetch: customFetch,
      }),
    [customFetch],
  );

  /* ---- useChat (AI SDK v6) ---- */
  const { messages, sendMessage, status, setMessages } = useChat({
    transport,
    onFinish({ message }) {
      if (pendingSourcesRef.current && message.role === "assistant") {
        setSourcesMap((prev) => ({
          ...prev,
          [message.id]: pendingSourcesRef.current!,
        }));
        pendingSourcesRef.current = null;
      }
    },
  });

  const isLoading = status === "submitted" || status === "streaming";

  /* ---- fetch projects on mount ---- */
  useEffect(() => {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((data: Project[]) => {
        setProjects(data);
        setSelectedProjectIds(data.map((p) => p.id));
      })
      .catch(console.error);
  }, []);

  /* ---- auto-scroll ---- */
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  /* ---- handlers ---- */
  function toggleProject(id: string) {
    setSelectedProjectIds((prev) =>
      prev.includes(id) ? prev.filter((pid) => pid !== id) : [...prev, id],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput("");
    await sendMessage({ text: trimmed });
  }

  /* ---- render ---- */
  return (
    <div className="mx-auto flex h-screen max-w-4xl flex-col p-4">
      {/* ---- Header / Project Selector ---- */}
      <header className="mb-4 shrink-0">
        <h1 className="mb-3 text-xl font-semibold tracking-tight">
          RAG POC — Codebase Query
        </h1>

        {projects.length > 0 && (
          <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-3">
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-zinc-400">
              Projects
            </p>
            <div className="flex flex-wrap gap-3">
              {projects.map((project) => (
                <label
                  key={project.id}
                  className="flex cursor-pointer items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={selectedProjectIds.includes(project.id)}
                    onChange={() => toggleProject(project.id)}
                    className="accent-blue-600"
                  />
                  <span>{project.name}</span>
                  <span className="text-xs text-zinc-500">
                    ({project.fileExtensions.join(", ")})
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* ---- Messages ---- */}
      <div className="flex-1 space-y-4 overflow-y-auto pr-2">
        {messages.length === 0 && (
          <p className="pt-20 text-center text-zinc-500">
            Ask a question about your codebase.
          </p>
        )}

        {messages.map((message) => {
          const isUser = message.role === "user";
          const text = getMessageText(message);
          const sources = sourcesMap[message.id];

          return (
            <div
              key={message.id}
              className={`flex ${isUser ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-relaxed ${
                  isUser
                    ? "bg-blue-600 text-white"
                    : "border border-zinc-800 bg-zinc-900 text-zinc-100"
                }`}
              >
                {/* message text — render code blocks with monospace */}
                <div className="whitespace-pre-wrap break-words [&_code]:rounded [&_code]:bg-zinc-800 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs">
                  {text}
                </div>

                {/* sources (assistant only) */}
                {!isUser && sources && sources.length > 0 && (
                  <SourcesList sources={sources} />
                )}
              </div>
            </div>
          );
        })}

        {/* streaming indicator */}
        {isLoading && (
          <div className="flex justify-start">
            <div className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm text-zinc-400">
              <span className="inline-block animate-pulse">Thinking...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* ---- Input ---- */}
      <form
        onSubmit={handleSubmit}
        className="mt-4 flex shrink-0 gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            selectedProjectIds.length === 0
              ? "Select at least one project..."
              : "Ask about your codebase..."
          }
          disabled={isLoading || selectedProjectIds.length === 0}
          className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-blue-600 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim() || selectedProjectIds.length === 0}
          className="rounded-lg bg-blue-600 px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Sources collapsible                                                */
/* ------------------------------------------------------------------ */

function SourcesList({ sources }: { sources: Source[] }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-3 border-t border-zinc-800 pt-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-300"
      >
        <span className="transition-transform" style={{ display: "inline-block", transform: open ? "rotate(90deg)" : "rotate(0deg)" }}>
          &#9654;
        </span>
        {sources.length} source{sources.length !== 1 ? "s" : ""}
      </button>

      {open && (
        <ul className="mt-2 space-y-1">
          {sources.map((source, i) => (
            <li
              key={i}
              className="flex items-center gap-2 text-xs text-zinc-400"
            >
              <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 font-medium text-zinc-300">
                {source.projectName}
              </span>
              <span className="truncate font-mono">{source.filePath}</span>
              <span className="shrink-0 text-zinc-500">
                {(source.similarity * 100).toFixed(1)}%
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
