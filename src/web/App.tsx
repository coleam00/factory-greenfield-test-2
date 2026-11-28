import { useEffect, useState, type FormEvent } from "react";
import { formatCents } from "./money";

type Transaction = { id: number; date: string; description: string; amountCents: number };
type ImportResult = { fileName: string; added: number; alreadyPresent: number };

function importMessage({ fileName, added, alreadyPresent }: ImportResult): string {
  if (added === 0) return `No new transactions: all ${alreadyPresent} in ${fileName} were already imported.`;
  const message = `Imported ${added} new transactions from ${fileName}.`;
  return alreadyPresent > 0 ? `${message} ${alreadyPresent} were already imported.` : message;
}

// The first screen: import a bank CSV, then see every stored transaction.
export function App() {
  const [file, setFile] = useState<File | null>(null);
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadTransactions(): Promise<void> {
    const res = await fetch("/api/transactions");
    if (!res.ok) throw new Error(`Could not load transactions (HTTP ${res.status}).`);
    setTransactions(((await res.json()) as { transactions: Transaction[] }).transactions);
  }

  useEffect(() => {
    loadTransactions().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  async function onImport(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      let res: Response;
      try {
        res = await fetch("/api/imports", { method: "POST", body });
      } catch {
        setError("Could not reach the app server.");
        return;
      }
      const json = (await res.json()) as ImportResult | { error: string };
      if ("error" in json) {
        setError(json.error);
        return;
      }
      setMessage(importMessage(json));
      await loadTransactions();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 800, margin: "2rem auto", padding: "0 1rem" }}>
      <h1>Ledger Lens</h1>
      <form onSubmit={onImport} style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
        <label htmlFor="csv">Bank CSV</label>
        <input id="csv" type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button type="submit" disabled={busy || !file}>
          {busy ? "Importing…" : "Import"}
        </button>
      </form>
      <p style={{ fontSize: "0.875rem", color: "#555" }}>
        Columns Date, Description, Amount. Dates as YYYY-MM-DD or MM/DD/YYYY; amounts like -5.00, negative for money out.
      </p>
      {message && <p role="status">{message}</p>}
      {error && (
        <p role="alert" style={{ color: "#b00020" }}>
          {error}
        </p>
      )}
      {transactions === null ? null : transactions.length === 0 ? (
        <p>No transactions yet. Import a CSV to start.</p>
      ) : (
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: "1rem" }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>Date</th>
              <th style={{ textAlign: "left" }}>Description</th>
              <th style={{ textAlign: "right" }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id} style={{ borderTop: "1px solid #ddd" }}>
                <td style={{ whiteSpace: "nowrap", paddingRight: "0.5rem" }}>{t.date}</td>
                <td style={{ overflowWrap: "anywhere" }}>{t.description}</td>
                <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", paddingLeft: "0.5rem" }}>
                  {formatCents(t.amountCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
