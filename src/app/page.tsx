"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import TreeCanvas from "@/components/TreeCanvas";
import type { AVLNode, AVLLogEntry, TraversalType } from "@/lib/avl";
import {
  deleteValue,
  insertValue,
  searchValue,
  traverseTree,
  ZOOM_LIMITS,
} from "@/lib/avl";

const TRAVERSAL_LABELS: Record<TraversalType, string> = {
  inorder: "Inorder",
  preorder: "Preorder",
  postorder: "Postorder",
  level: "Level Order",
};

const formatTimestamp = (timestamp: number) => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const clampScale = (value: number) =>
  Math.min(ZOOM_LIMITS.max, Math.max(ZOOM_LIMITS.min, value));

const DEFAULT_SCALE = 0.9;
const DEFAULT_OFFSET = { x: 40, y: 40 };

export default function Home() {

  const [root, setRoot] = useState<AVLNode | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [logs, setLogs] = useState<AVLLogEntry[]>([]);
  const [scale, setScale] = useState(DEFAULT_SCALE);
  const [offset, setOffset] = useState(() => ({ ...DEFAULT_OFFSET }));
  const [highlightedKeys, setHighlightedKeys] = useState<Set<number>>(
    () => new Set(),
  );
  const highlightSourceRef = useRef<"operation" | "traversal" | null>(null);
  const highlightTimeout = useRef<number | null>(null);

  const [traversalType, setTraversalType] = useState<TraversalType>("inorder");
  const [traversalSequence, setTraversalSequence] = useState<number[]>([]);
  const [traversalIndex, setTraversalIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(650);

  const sortedLogs = useMemo(
    () => [...logs].sort((a, b) => b.timestamp - a.timestamp),
    [logs],
  );

  const updateLogs = useCallback((entries: AVLLogEntry[]) => {
    setLogs((prev) => [...entries, ...prev].slice(0, 200));
  }, []);

  const haltPlayback = useCallback(() => {
    setIsPlaying(false);
    setTraversalIndex(-1);
  }, []);

  const applyHighlightSource = useCallback((value: "operation" | "traversal" | null) => {
    highlightSourceRef.current = value;
  }, []);

  const flashHighlight = useCallback(
    (keys: number[], duration = 1600) => {
      if (keys.length === 0) return;
      if (highlightTimeout.current) {
        window.clearTimeout(highlightTimeout.current);
      }
      applyHighlightSource("operation");
      setHighlightedKeys(new Set(keys));
      highlightTimeout.current = window.setTimeout(() => {
        if (highlightSourceRef.current === "operation") {
          setHighlightedKeys(new Set());
          applyHighlightSource(null);
        }
      }, duration);
    },
    [applyHighlightSource],
  );

  const handleResetView = useCallback(() => {
    setScale(DEFAULT_SCALE);
    setOffset({ ...DEFAULT_OFFSET });
  }, []);

  const handleInsert = useCallback(() => {
    const trimmed = inputValue.trim();
    if (trimmed === "") return;
    const value = Number(trimmed);
    if (!Number.isFinite(value) || !Number.isInteger(value)) return;
    haltPlayback();
    const { root: newRoot, logs: newLogs, visited } = insertValue(root, value);
    setRoot(newRoot);
    updateLogs(newLogs);
    flashHighlight(visited);
  }, [flashHighlight, haltPlayback, inputValue, root, updateLogs]);

  const handleDelete = useCallback(() => {
    const trimmed = inputValue.trim();
    if (trimmed === "") return;
    const value = Number(trimmed);
    if (!Number.isFinite(value) || !Number.isInteger(value)) return;
    haltPlayback();
    const { root: newRoot, logs: newLogs, visited } = deleteValue(root, value);
    setRoot(newRoot);
    updateLogs(newLogs);
    flashHighlight(visited);
  }, [flashHighlight, haltPlayback, inputValue, root, updateLogs]);

  const handleSearch = useCallback(() => {
    const trimmed = inputValue.trim();
    if (trimmed === "") return;
    const value = Number(trimmed);
    if (!Number.isFinite(value) || !Number.isInteger(value)) return;
    haltPlayback();
    const { found, logs: newLogs, visited } = searchValue(root, value);
    updateLogs(newLogs);
    flashHighlight(visited, found ? 2000 : 1400);
  }, [flashHighlight, haltPlayback, inputValue, root, updateLogs]);

  const handlePopulate = useCallback(() => {
    haltPlayback();
    const preset = [30, 15, 60, 7, 22, 45, 75, 17, 27, 50];
    let current = root;
    const aggregateLogs: AVLLogEntry[] = [];
    const visited: number[] = [];
    preset.forEach((value) => {
      const result = insertValue(current, value);
      current = result.root;
      aggregateLogs.push(...result.logs);
      visited.push(...result.visited);
    });
    setRoot(current);
    updateLogs(aggregateLogs);
    flashHighlight([...new Set(visited)], 1000);
  }, [flashHighlight, haltPlayback, root, updateLogs]);

  const handleClear = useCallback(() => {
    setRoot(null);
    setLogs([]);
    setHighlightedKeys(new Set());
    applyHighlightSource(null);
    setTraversalSequence([]);
    setTraversalIndex(-1);
    setIsPlaying(false);
    setScale(DEFAULT_SCALE);
    setOffset({ ...DEFAULT_OFFSET });
    if (highlightTimeout.current) {
      window.clearTimeout(highlightTimeout.current);
      highlightTimeout.current = null;
    }
  }, [applyHighlightSource]);

  const beginTraversal = useCallback(
    (type: TraversalType) => {
      const { sequence, logs: traversalLogs } = traverseTree(root, type);
      updateLogs(traversalLogs);
      setTraversalType(type);
      setTraversalSequence(sequence);
      setTraversalIndex(sequence.length > 0 ? 0 : -1);
      if (sequence.length > 0) {
        applyHighlightSource("traversal");
        setHighlightedKeys(new Set([sequence[0]]));
      } else {
        setHighlightedKeys(new Set());
        applyHighlightSource(null);
      }
      setIsPlaying(false);
    },
    [applyHighlightSource, root, updateLogs],
  );

  useEffect(() => {
    if (!isPlaying || traversalSequence.length === 0) return;
    const timeout = window.setTimeout(() => {
      setTraversalIndex((current) => {
        const next = current + 1;
        if (next >= traversalSequence.length) {
          setIsPlaying(false);
          return traversalSequence.length - 1;
        }
        applyHighlightSource("traversal");
        setHighlightedKeys(
          new Set(traversalSequence.slice(0, next + 1)),
        );
        return next;
      });
    }, playSpeed);

    return () => window.clearTimeout(timeout);
  }, [applyHighlightSource, isPlaying, playSpeed, traversalSequence]);

  const togglePlay = useCallback(() => {
    if (traversalSequence.length === 0) return;
    setIsPlaying((playing) => {
      const next = !playing;
      if (next) {
        setTraversalIndex((current) => {
          const bounded = traversalSequence.length
            ? Math.min(
                traversalSequence.length - 1,
                current < 0 ? 0 : current,
              )
            : -1;
          if (bounded >= 0) {
            applyHighlightSource("traversal");
            setHighlightedKeys(
              new Set(traversalSequence.slice(0, bounded + 1)),
            );
          }
          return bounded;
        });
      }
      return next;
    });
  }, [applyHighlightSource, traversalSequence]);

  const stepTraversal = useCallback(
    (direction: 1 | -1) => {
      if (traversalSequence.length === 0) return;
      setIsPlaying(false);
      setTraversalIndex((current) => {
        const tentative = current + direction;
        const bounded = Math.min(
          traversalSequence.length - 1,
          Math.max(0, tentative),
        );
        applyHighlightSource("traversal");
        setHighlightedKeys(
          new Set(traversalSequence.slice(0, bounded + 1)),
        );
        return bounded;
      });
    },
    [applyHighlightSource, traversalSequence],
  );

  const resetTraversal = useCallback(() => {
    setIsPlaying(false);
    setTraversalIndex(traversalSequence.length > 0 ? 0 : -1);
    if (traversalSequence.length > 0) {
      applyHighlightSource("traversal");
      setHighlightedKeys(new Set([traversalSequence[0]]));
    } else {
      setHighlightedKeys(new Set());
      applyHighlightSource(null);
    }
  }, [applyHighlightSource, traversalSequence]);

  useEffect(
    () => () => {
      if (highlightTimeout.current) {
        window.clearTimeout(highlightTimeout.current);
      }
    },
    [],
  );

  return (
    <main className="min-h-screen bg-slate-950 py-10 text-slate-100">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-gradient-to-r from-cyan-500/10 via-slate-900 to-slate-950 p-8 shadow-2xl backdrop-blur">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                Enhanced AVL Tree Visualizer
              </h1>
              <p className="max-w-2xl text-base text-slate-300 sm:text-lg">
                Explore balanced binary search trees with interactive zoom,
                responsive design, step-aware logging, and algorithmic playback.
              </p>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-cyan-500/50 px-4 py-2 text-sm text-cyan-300">
              <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
              Live algorithm insights
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 text-sm text-slate-300">
              <span>Zoom</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="rounded-full bg-slate-800 px-3 py-2 text-sm font-semibold transition hover:bg-slate-700"
                  onClick={() => setScale((value) => clampScale(value * 0.9))}
                >
                  −
                </button>
                <div className="min-w-[60px] text-center font-mono text-xs uppercase tracking-wide text-cyan-300">
                  {(scale * 100).toFixed(0)}%
                </div>
                <button
                  type="button"
                  className="rounded-full bg-slate-800 px-3 py-2 text-sm font-semibold transition hover:bg-slate-700"
                  onClick={() => setScale((value) => clampScale(value * 1.1))}
                >
                  +
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="rounded-full border border-cyan-500/60 px-4 py-2 text-sm font-semibold text-cyan-300 transition hover:bg-cyan-500/10"
                onClick={handleResetView}
              >
                Reset View
              </button>
              <button
                type="button"
                className="rounded-full border border-slate-600 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:bg-slate-800"
                onClick={handlePopulate}
              >
                Populate Sample
              </button>
              <button
                type="button"
                className="rounded-full border border-rose-500/60 px-4 py-2 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/10"
                onClick={handleClear}
              >
                Clear Tree
              </button>
            </div>
          </div>
        </header>

        <section className="grid gap-6 xl:grid-cols-3">
          <div className="flex flex-col gap-6 xl:col-span-2">
            <TreeCanvas
              root={root}
              scale={scale}
              offset={offset}
              onChangeScale={(value) => setScale(clampScale(value))}
              onChangeOffset={setOffset}
              highlightedKeys={highlightedKeys}
            />
            <div className="rounded-3xl border border-white/5 bg-slate-900/80 p-6 shadow-xl">
              <h2 className="text-lg font-semibold text-slate-100">
                Traversal Playback
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Generate traversals and watch the algorithm step through the
                tree with play, pause, and manual stepping controls.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {(Object.keys(TRAVERSAL_LABELS) as TraversalType[]).map(
                  (type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => beginTraversal(type)}
                      className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                        traversalType === type
                          ? "bg-cyan-500/80 text-slate-900 shadow-lg"
                          : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                      }`}
                    >
                      {TRAVERSAL_LABELS[type]}
                    </button>
                  ),
                )}
              </div>
              <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-slate-700/70 bg-slate-950/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-800 text-lg font-bold text-slate-100 shadow-inner transition hover:bg-slate-700"
                    onClick={() => togglePlay()}
                    aria-label={isPlaying ? "Pause" : "Play"}
                  >
                    {isPlaying ? "❚❚" : "▶"}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-sm font-bold text-slate-100 transition hover:bg-slate-700"
                      onClick={() => stepTraversal(-1)}
                    >
                      ⟲
                    </button>
                    <button
                      type="button"
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-800 text-sm font-bold text-slate-100 transition hover:bg-slate-700"
                      onClick={() => stepTraversal(1)}
                    >
                      ⟳
                    </button>
                  </div>
                  <button
                    type="button"
                    className="rounded-full border border-slate-600 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-300 transition hover:bg-slate-800"
                    onClick={resetTraversal}
                  >
                    Reset
                  </button>
                </div>
                <div className="flex flex-1 items-center gap-3">
                  <label
                    htmlFor="speed"
                    className="whitespace-nowrap text-xs font-semibold uppercase text-slate-400"
                  >
                    Speed
                  </label>
                  <input
                    id="speed"
                    type="range"
                    min={250}
                    max={1200}
                    step={50}
                    value={playSpeed}
                    onChange={(event) => setPlaySpeed(Number(event.target.value))}
                    className="flex-1 accent-cyan-500"
                  />
                  <span className="w-16 text-right text-xs font-mono text-cyan-300">
                    {(playSpeed / 1000).toFixed(2)}s
                  </span>
                </div>
              </div>
              <div className="mt-4 min-h-[48px] rounded-2xl border border-slate-800 bg-slate-900/60 p-4 font-mono text-sm text-cyan-200">
                {traversalSequence.length === 0 ? (
                  <span>No traversal sequence generated yet.</span>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {traversalSequence.map((value, idx) => {
                      const active = idx <= traversalIndex;
                      return (
                        <span
                          key={`${value}-${idx}`}
                          className={`rounded-full px-3 py-1 transition ${
                            active
                              ? "bg-cyan-500/70 text-slate-900"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {value}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-6">
            <div className="rounded-3xl border border-white/5 bg-slate-900/80 p-6 shadow-xl">
              <h2 className="text-lg font-semibold text-slate-100">
                Operations Center
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Execute AVL operations with mobile-friendly controls. Every step
                emits context-aware logs.
              </p>
              <div className="mt-5 flex flex-col gap-4">
                <label className="flex flex-col gap-1 text-sm font-medium text-slate-200">
                  Target Value
                  <input
                    inputMode="numeric"
                    pattern="-?[0-9]*"
                    value={inputValue}
                    onChange={(event) => setInputValue(event.target.value)}
                    placeholder="Enter an integer"
                    className="rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-slate-100 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/40"
                  />
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    className="rounded-2xl bg-cyan-500/90 px-4 py-3 text-base font-semibold text-slate-950 shadow-lg transition hover:bg-cyan-400"
                    onClick={handleInsert}
                  >
                    Insert
                  </button>
                  <button
                    type="button"
                    className="rounded-2xl bg-amber-400/90 px-4 py-3 text-base font-semibold text-slate-950 shadow-lg transition hover:bg-amber-300"
                    onClick={handleSearch}
                  >
                    Search
                  </button>
                  <button
                    type="button"
                    className="rounded-2xl bg-rose-500/90 px-4 py-3 text-base font-semibold text-slate-100 shadow-lg transition hover:bg-rose-400"
                    onClick={handleDelete}
                  >
                    Delete
                  </button>
                </div>
              </div>
              <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950/80 p-4 text-sm text-slate-300">
                <p className="font-semibold text-slate-200">Touch tips</p>
                <ul className="mt-2 space-y-1 text-slate-400">
                  <li>• Drag the canvas to pan across the tree.</li>
                  <li>• Pinch or use zoom buttons to resize the layout.</li>
                  <li>• Double-tap operations for quick repetitive actions.</li>
                </ul>
              </div>
            </div>

            <div className="flex h-full flex-col rounded-3xl border border-white/5 bg-slate-900/80 p-6 shadow-xl">
              <h2 className="text-lg font-semibold text-slate-100">
                Algorithm Logs
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Detailed, non-repetitive narration of inserts, deletes, searches
                and rotations in real time.
              </p>
              <div className="mt-4 flex-1 overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/60">
                <div className="thin-scrollbar h-full overflow-y-auto p-4">
                  {sortedLogs.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-sm text-slate-500">
                      No operations logged yet. Try inserting a few values.
                    </div>
                  ) : (
                    <ul className="space-y-3">
                      {sortedLogs.map((entry) => (
                        <li
                          key={entry.id}
                          className="rounded-2xl border border-slate-800/80 bg-slate-900/80 p-4 shadow-inner"
                        >
                          <div className="flex items-center justify-between text-xs uppercase tracking-wide text-slate-400">
                            <span>{entry.type}</span>
                            <time className="font-mono text-cyan-300">
                              {formatTimestamp(entry.timestamp)}
                            </time>
                          </div>
                          <p className="mt-2 text-sm font-semibold text-slate-100">
                            {entry.header}
                          </p>
                          <p className="mt-1 text-sm leading-relaxed text-slate-300">
                            {entry.description}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
