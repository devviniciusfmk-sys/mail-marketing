"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import {
  Card,
  FormField,
  Select,
  Button,
  Spinner,
  useToast,
  Badge,
} from "@/components/ui";

type Step = "upload" | "configure" | "result";

interface ImportResult {
  total: number;
  added: number;
  updated: number;
  skipped: number;
  errors: string[];
}

interface Props {
  lists: { id: string; name: string }[];
}

export function CsvImportWizard({ lists }: Props) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string[][]>([]);
  const [selectedListIds, setSelectedListIds] = useState<string[]>([]);
  const [importStatus, setImportStatus] = useState<string>("enabled");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [fileError, setFileError] = useState("");

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    setFileError("");
    if (!f) return;
    if (!f.name.endsWith(".csv") && f.type !== "text/csv") {
      setFileError("Please select a .csv file.");
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      setFileError("File must be smaller than 10 MB.");
      return;
    }
    setFile(f);
    // Parse first 6 rows for preview
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const lines = text.split(/\r?\n/).filter(Boolean).slice(0, 6);
      const rows = lines.map((l) => l.split(",").map((c) => c.trim().replace(/^"|"$/g, "")));
      setPreview(rows);
    };
    reader.readAsText(f);
  }

  function handleNext() {
    if (!file) {
      setFileError("Please select a CSV file.");
      return;
    }
    setStep("configure");
  }

  async function handleImport() {
    if (!file) return;
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (selectedListIds.length > 0) {
        formData.append("listIds", selectedListIds.join(","));
      }
      formData.append("status", importStatus);

      const res = await fetch("/api/contacts/import", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();

      if (!res.ok) {
        toast.error("Import failed.", json.error ?? "An unknown error occurred.");
        return;
      }

      setResult(json.data ?? json);
      setStep("result");
    } catch {
      toast.error("Import failed.", "Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setStep("upload");
    setFile(null);
    setPreview([]);
    setSelectedListIds([]);
    setImportStatus("enabled");
    setResult(null);
    setFileError("");
    if (fileRef.current) fileRef.current.value = "";
  }

  // ── STEP 1: Upload ─────────────────────────────────────────────────────────
  if (step === "upload") {
    return (
      <div style={{ maxWidth: 600 }}>
        <StepIndicator current={1} />
        <Card title="Select CSV file">
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
            <p style={{ fontSize: "var(--text-sm)", color: "var(--color-text-secondary)" }}>
              Your CSV should have at minimum an <code>email</code> column. You can also include{" "}
              <code>name</code> and any extra columns — they will be stored as contact attributes.
            </p>

            <div
              style={{
                border: "2px dashed var(--color-border)",
                borderRadius: "var(--radius-lg)",
                padding: "var(--space-8)",
                textAlign: "center",
                background: "var(--color-surface-raised)",
                cursor: "pointer",
              }}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files[0];
                if (f) {
                  const synth = { target: { files: e.dataTransfer.files } } as unknown as React.ChangeEvent<HTMLInputElement>;
                  handleFileChange(synth);
                }
              }}
            >
              <div style={{ fontSize: 32, marginBottom: "var(--space-2)" }}>📂</div>
              <p style={{ fontWeight: 500, marginBottom: "var(--space-1)" }}>
                {file ? file.name : "Click to browse or drag & drop"}
              </p>
              <p style={{ fontSize: "var(--text-xs)", color: "var(--color-text-muted)" }}>
                CSV · max 10 MB
              </p>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,text/csv"
                style={{ display: "none" }}
                onChange={handleFileChange}
              />
            </div>

            {fileError && (
              <p style={{ color: "var(--color-danger-fg)", fontSize: "var(--text-sm)" }}>{fileError}</p>
            )}

            {preview.length > 0 && (
              <div>
                <p style={{ fontSize: "var(--text-xs)", fontWeight: 600, marginBottom: "var(--space-2)", color: "var(--color-text-secondary)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  Preview (first {preview.length} rows)
                </p>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", fontSize: "var(--text-xs)", borderCollapse: "collapse" }}>
                    <tbody>
                      {preview.map((row, i) => (
                        <tr key={i} style={{ background: i === 0 ? "var(--color-surface-raised)" : undefined }}>
                          {row.map((cell, j) => (
                            <td
                              key={j}
                              style={{
                                padding: "4px 8px",
                                border: "1px solid var(--color-border)",
                                fontWeight: i === 0 ? 600 : 400,
                                maxWidth: 160,
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "flex-end" }}>
              <Link href="/contacts" className="ui-btn ui-btn--secondary">Cancel</Link>
              <Button variant="primary" onClick={handleNext} disabled={!file}>
                Next: Configure →
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  // ── STEP 2: Configure ──────────────────────────────────────────────────────
  if (step === "configure") {
    return (
      <div style={{ maxWidth: 600 }}>
        <StepIndicator current={2} />
        <Card title="Configure import">
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
            <div style={{ padding: "var(--space-3)", background: "var(--color-surface-raised)", borderRadius: "var(--radius-md)", fontSize: "var(--text-sm)" }}>
              <strong>File:</strong> {file?.name} ({file ? formatBytes(file.size) : ""})
            </div>

            <FormField
              label="Default contact status"
              htmlFor="importStatus"
              hint="Status assigned to newly created contacts. Existing contacts are updated but their status is not changed."
            >
              <Select
                id="importStatus"
                value={importStatus}
                onChange={(e) => setImportStatus(e.target.value)}
              >
                <option value="enabled">Enabled</option>
                <option value="unconfirmed">Unconfirmed</option>
              </Select>
            </FormField>

            {lists.length > 0 && (
              <FormField
                label="Add to lists (optional)"
                htmlFor="listIds"
                hint="Hold Ctrl / Cmd to select multiple. Leave empty to import without list assignment."
              >
                <Select
                  id="listIds"
                  multiple
                  size={Math.min(6, lists.length)}
                  value={selectedListIds}
                  onChange={(e) =>
                    setSelectedListIds(
                      Array.from(e.target.selectedOptions, (o) => o.value)
                    )
                  }
                >
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>{l.name}</option>
                  ))}
                </Select>
              </FormField>
            )}

            {lists.length === 0 && (
              <p style={{ fontSize: "var(--text-sm)", color: "var(--color-text-muted)" }}>
                No lists exist yet. Contacts will be imported without list assignment.{" "}
                <Link href="/lists" style={{ color: "var(--color-link)" }}>Create a list</Link>
              </p>
            )}

            <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "flex-end" }}>
              <Button variant="secondary" onClick={() => setStep("upload")}>← Back</Button>
              <Button variant="primary" onClick={handleImport} disabled={loading}>
                {loading ? <><Spinner size="sm" inverse /> Importing…</> : "Run import"}
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  // ── STEP 3: Result ─────────────────────────────────────────────────────────
  return (
    <div style={{ maxWidth: 600 }}>
      <StepIndicator current={3} />
      <Card title="Import complete">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
          {result && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "var(--space-3)" }}>
                <StatBox label="Total rows" value={result.total} />
                <StatBox label="Added" value={result.added} tone="success" />
                <StatBox label="Updated" value={result.updated} tone="info" />
                <StatBox label="Skipped" value={result.skipped} tone={result.skipped > 0 ? "warning" : "neutral"} />
              </div>

              {result.errors.length > 0 && (
                <div>
                  <p style={{ fontWeight: 600, fontSize: "var(--text-sm)", marginBottom: "var(--space-2)", color: "var(--color-danger-fg)" }}>
                    Errors ({result.errors.length}{result.errors.length === 50 ? "+" : ""}):
                  </p>
                  <ul style={{ fontSize: "var(--text-xs)", color: "var(--color-danger-fg)", paddingLeft: "var(--space-4)", maxHeight: 200, overflowY: "auto" }}>
                    {result.errors.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          <div style={{ display: "flex", gap: "var(--space-3)", justifyContent: "flex-end" }}>
            <Button variant="secondary" onClick={handleReset}>Import another file</Button>
            <Link href="/contacts" className="ui-btn ui-btn--primary">View contacts</Link>
          </div>
        </div>
      </Card>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StepIndicator({ current }: { current: 1 | 2 | 3 }) {
  const steps = ["Upload", "Configure", "Result"];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-4)" }}>
      {steps.map((label, i) => {
        const num = i + 1;
        const active = num === current;
        const done = num < current;
        return (
          <div key={label} style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
            <div
              style={{
                width: 24,
                height: 24,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "var(--text-xs)",
                fontWeight: 700,
                background: active ? "var(--color-action)" : done ? "var(--color-success)" : "var(--color-border)",
                color: active || done ? "var(--color-action-fg)" : "var(--color-text-secondary)",
              }}
            >
              {done ? "✓" : num}
            </div>
            <span
              style={{
                fontSize: "var(--text-sm)",
                fontWeight: active ? 600 : 400,
                color: active ? "var(--color-text-primary)" : "var(--color-text-secondary)",
              }}
            >
              {label}
            </span>
            {i < steps.length - 1 && (
              <div style={{ width: 24, height: 1, background: "var(--color-border)" }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function StatBox({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div
      style={{
        padding: "var(--space-4)",
        border: "1px solid var(--color-border)",
        borderRadius: "var(--radius-lg)",
        textAlign: "center",
        background: "var(--color-surface)",
      }}
    >
      <div style={{ fontSize: "var(--text-2xl)", fontWeight: 700, color: "var(--color-text-primary)" }}>
        {value.toLocaleString()}
      </div>
      <div style={{ marginTop: "var(--space-1)" }}>
        <Badge tone={(tone as import("@/components/ui").BadgeTone) ?? "neutral"} dot={false}>
          {label}
        </Badge>
      </div>
    </div>
  );
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
