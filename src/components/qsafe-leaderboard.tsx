"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import type { QsafeChain, QsafeTier } from "@/lib/qsafe";
import { buildChainXShareUrl } from "@/lib/qsafe-share";

interface QsafeResponse {
  ok: boolean;
  chains: QsafeChain[];
  meta: { total: number; count: number; fetchedAt: string };
  error?: string;
}

const TIER_LABELS: Record<QsafeTier | "all", string> = {
  all: "All chains",
  "quantum-ready": "Quantum-ready",
  hardening: "Hardening",
  "at-risk": "At risk",
  critical: "Critical",
};

const TIER_STYLE: Record<QsafeTier, { bg: string; text: string }> = {
  "quantum-ready": { bg: "bg-emerald-400/10", text: "text-emerald-300" },
  hardening: { bg: "bg-amber-400/10", text: "text-amber-300" },
  "at-risk": { bg: "bg-red-400/10", text: "text-red-300" },
  critical: { bg: "bg-red-500/20", text: "text-red-400" },
};

type SortKey = "rank" | "name" | "pqScore" | "tier" | "signature" | "proofSystem" | "quantumRisk";

export default function QsafeLeaderboard() {
  const [data, setData] = useState<QsafeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState<QsafeTier | "all">("all");
  const [sortKey, setSortKey] = useState<SortKey>("rank");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [selected, setSelected] = useState<QsafeChain | null>(null);

  useEffect(() => {
    fetch("/api/qsafe")
      .then((res) => res.json())
      .then((d: QsafeResponse) => {
        if (!d.ok) throw new Error(d.error ?? "Failed to load QSAFE data.");
        setData(d);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load QSAFE data."))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    let list = data?.chains ?? [];
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.symbol.toLowerCase().includes(q) ||
          c.signature.toLowerCase().includes(q) ||
          c.proofSystem.toLowerCase().includes(q)
      );
    }
    if (tier !== "all") {
      list = list.filter((c) => c.tier === tier);
    }
    list = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "rank" || sortKey === "pqScore") {
        cmp = a[sortKey] - b[sortKey];
      } else {
        cmp = a[sortKey].localeCompare(b[sortKey]);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [data, query, tier, sortKey, sortDir]);

  const stats = useMemo(() => {
    const all = data?.chains ?? [];
    const ready = all.filter((c) => c.tier === "quantum-ready").length;
    const exposed = all.filter((c) => c.tier === "at-risk" || c.tier === "critical").length;
    const avg = all.length ? Math.round(all.reduce((sum, c) => sum + c.pqScore, 0) / all.length) : 0;
    return { total: all.length, ready, exposed, avg };
  }, [data]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "rank" || key === "name" ? "asc" : "desc");
    }
  }

  if (loading) {
    return <p className="text-sm text-[var(--text-muted)]">Loading QSAFE rankings…</p>;
  }
  if (error) {
    return <p className="text-sm text-red-300">{error}</p>;
  }

  return (
    <div className="space-y-8">
      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatBox label="Chains" value={stats.total} />
        <StatBox label="Quantum-ready" value={stats.ready} valueClass="text-emerald-300" />
        <StatBox label="Exposed" value={stats.exposed} valueClass="text-red-300" />
        <StatBox label="Avg PQ" value={stats.avg} />
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search chain / ticker / signature / proof"
          className="min-w-0 flex-1 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-5 py-3 text-sm text-[var(--text)] placeholder:text-slate-500 focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-glow)]"
        />
        <div className="flex flex-wrap gap-2">
          {(Object.keys(TIER_LABELS) as Array<QsafeTier | "all">).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTier(t)}
              className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
                tier === t
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                  : "border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--text)] hover:opacity-85"
              }`}
            >
              {TIER_LABELS[t]}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
        <table className="w-full min-w-[900px] text-left text-[13px]">
          <thead className="border-b border-[var(--border)] bg-[var(--bg)] text-xs uppercase tracking-[0.15em] text-[var(--text-muted)]">
            <tr>
              <SortHeader label="#" sortKey="rank" current={sortKey} dir={sortDir} onClick={toggleSort} />
              <SortHeader label="Chain" sortKey="name" current={sortKey} dir={sortDir} onClick={toggleSort} />
              <SortHeader label="PQ Score" sortKey="pqScore" current={sortKey} dir={sortDir} onClick={toggleSort} />
              <SortHeader label="Tier" sortKey="tier" current={sortKey} dir={sortDir} onClick={toggleSort} />
              <SortHeader label="Signature" sortKey="signature" current={sortKey} dir={sortDir} onClick={toggleSort} />
              <SortHeader label="Proof system" sortKey="proofSystem" current={sortKey} dir={sortDir} onClick={toggleSort} />
              <SortHeader label="Risk" sortKey="quantumRisk" current={sortKey} dir={sortDir} onClick={toggleSort} />
              <th className="px-5 py-4 font-medium whitespace-nowrap">Δ 7d</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr
                key={c.id}
                onClick={() => setSelected(c)}
                className="cursor-pointer border-b border-[var(--border)] transition hover:bg-[var(--bg)]"
              >
                <td className="px-5 py-4 font-mono text-[var(--text-muted)] whitespace-nowrap">#{c.rank}</td>
                <td className="px-5 py-4 font-medium">
                  <span className="flex items-center gap-3">
                    <ChainLogo chain={c} />
                    <span>
                      <span className="block whitespace-nowrap">{c.name}</span>
                      <span className="text-xs text-[var(--text-muted)]">{c.symbol}</span>
                    </span>
                  </span>
                </td>
                <td className="px-5 py-4 whitespace-nowrap">
                  <span className="font-mono font-bold" style={{ color: c.color }}>
                    {c.pqScore}
                  </span>
                </td>
                <td className="px-5 py-4 whitespace-nowrap">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${TIER_STYLE[c.tier].bg} ${TIER_STYLE[c.tier].text}`}>
                    {c.tier.replace("-", " ")}
                  </span>
                </td>
                <td className="px-5 py-4 text-[var(--text-muted)] whitespace-nowrap">{c.signature}</td>
                <td className="px-5 py-4 text-[var(--text-muted)] whitespace-nowrap">{c.proofSystem}</td>
                <td className="px-5 py-4 text-[var(--text-muted)] whitespace-nowrap">{c.quantumRisk}</td>
                <td className="px-5 py-4 font-mono whitespace-nowrap">
                  <span className={c.delta >= 0 ? "text-emerald-300" : "text-red-300"}>
                    {c.delta >= 0 ? "+" : ""}
                    {c.delta.toFixed(1)}
                  </span>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
                  No chains match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Detail panel */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between">
              <div>
                <h3 className="text-xl font-semibold">{selected.name}</h3>
                <p className="text-sm text-[var(--text-muted)]">{selected.symbol} · Rank #{selected.rank}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--bg)]"
              >
                ✕
              </button>
            </div>
            <div className="mb-4 flex items-center gap-4">
              <span className="font-mono text-4xl font-bold" style={{ color: selected.color }}>
                {selected.pqScore}
              </span>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${TIER_STYLE[selected.tier].bg} ${TIER_STYLE[selected.tier].text}`}>
                {selected.tier.replace("-", " ")}
              </span>
            </div>
            <div className="space-y-4 text-sm text-[var(--text-muted)]">
              <p>
                <strong className="block text-[var(--text)]">Signature</strong>
                {selected.signature}
              </p>
              <p>
                <strong className="block text-[var(--text)]">Proof system</strong>
                {selected.proofSystem}
              </p>
              <p>
                <strong className="block text-[var(--text)]">Quantum risk</strong>
                {selected.quantumRisk}
              </p>
              <p>
                <strong className="block text-[var(--text)]">Why</strong>
                {selected.why}
              </p>
              <p>
                <strong className="block text-[var(--text)]">Roadmap</strong>
                {selected.roadmap}
              </p>
              {selected.sourceUrl && (
                <p>
                  <strong className="block text-[var(--text)]">Source</strong>
                  <a
                    href={selected.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--accent)] hover:underline"
                  >
                    {selected.sourceUrl}
                  </a>
                </p>
              )}
              <a
                href={buildChainXShareUrl(
                  selected,
                  typeof window !== "undefined" ? window.location.href : "https://pq.openscan.ai/blockchains"
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-ink)] transition hover:opacity-85"
              >
                Post this chain on X
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ChainLogo({ chain }: { chain: QsafeChain }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-xs font-bold"
        style={{ backgroundColor: `${chain.color}22`, color: chain.color }}
      >
        {chain.symbol.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <Image
      src={chain.logo}
      alt={`${chain.name} logo`}
      width={28}
      height={28}
      unoptimized
      className="h-7 w-7 shrink-0 rounded-full border border-[var(--border)] bg-[var(--bg)] object-contain"
      onError={() => setFailed(true)}
    />
  );
}

function StatBox({ label, value, valueClass = "" }: { label: string; value: number; valueClass?: string }) {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-center">
      <span className={`block font-mono text-3xl font-bold ${valueClass}`}>{value}</span>
      <span className="text-xs uppercase tracking-[0.15em] text-[var(--text-muted)]">{label}</span>
    </div>
  );
}

function SortHeader({
  label,
  sortKey,
  current,
  dir,
  onClick,
}: {
  label: string;
  sortKey: SortKey;
  current: SortKey;
  dir: "asc" | "desc";
  onClick: (key: SortKey) => void;
}) {
  return (
    <th className="cursor-pointer px-5 py-4 font-medium whitespace-nowrap hover:text-[var(--text)]" onClick={() => onClick(sortKey)}>
      <span className="flex items-center gap-1">
        {label}
        {current === sortKey && <span className="font-mono text-[10px]">{dir === "asc" ? "▲" : "▼"}</span>}
      </span>
    </th>
  );
}
