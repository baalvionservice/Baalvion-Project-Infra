"use client";

import { useState } from "react";
import { CATEGORIES, channelMarket } from "@/lib/api/channel-market";
import { readChannelCsv, template } from "@/lib/channel-csv";

const BATCH = 50;

export function BulkUpload({ onDone }: { onDone: () => Promise<void> | void }) {
  const [busy, setBusy] = useState("");
  const [result, setResult] = useState("");
  const [failed, setFailed] = useState<string[]>([]);

  const download = () => {
    const url = URL.createObjectURL(new Blob([template()], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "hell-road-channels.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const upload = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setResult("");
    setFailed([]);
    let created = 0;
    const problems: string[] = [];
    try {
      const rows = readChannelCsv(await file.text());
      for (let at = 0; at < rows.length; at += BATCH) {
        setBusy(`Adding ${at + 1}–${Math.min(at + BATCH, rows.length)} of ${rows.length}…`);
        const sent = await channelMarket.createListings(rows.slice(at, at + BATCH));
        created += sent.created;
        // Row 1 of the sheet is the column names.
        problems.push(...sent.failed.map((f) => `Row ${at + f.index + 2}: ${f.message}`));
      }
      setResult(created === 1 ? "1 channel added. Now upload its screenshots." : `${created} channels added. Now upload screenshots for each one.`);
    } catch (e) {
      setResult(`${created ? `${created} channels added, then it stopped. ` : ""}${(e as Error).message}`);
    } finally {
      setFailed(problems);
      setBusy("");
      await onDone();
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-7">
      <h2 className="text-lg font-bold text-white">Add your channels from a spreadsheet</h2>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-gray-300">
        <li>Download the template and open it in Excel or Google Sheets.</li>
        <li>Fill one row for each channel. Use your real dashboard numbers.</li>
        <li>Save it as CSV (in Excel choose “CSV UTF-8”) and upload it here.</li>
      </ol>
      <p className="mt-2 text-xs text-gray-500">Category must be one of: {CATEGORIES.join(", ")}.</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={download} className="rounded-lg border border-white/20 px-5 py-2.5 font-semibold text-white hover:border-white/40">Download template</button>
        <label className={`cursor-pointer rounded-lg bg-red-600 px-5 py-2.5 font-semibold text-white hover:bg-red-700 focus-within:ring-2 focus-within:ring-white ${busy ? "opacity-60" : ""}`}>
          Upload spreadsheet
          <input type="file" accept=".csv,text/csv" disabled={!!busy} className="sr-only" onChange={(e) => upload(e.currentTarget)} />
        </label>
      </div>
      <div role="status" className="mt-3 text-sm">
        {busy && <p className="text-gray-400">{busy}</p>}
        {result && <p className="text-white">{result}</p>}
        {failed.length > 0 && (
          <div className="mt-2 max-h-48 overflow-auto rounded-lg border border-amber-500/30 p-3 text-amber-300">
            <p className="font-semibold">{failed.length === 1 ? "1 row was" : `${failed.length} rows were`} not added. Fix and upload the file again.</p>
            {failed.map((f) => <p key={f}>{f}</p>)}
          </div>
        )}
      </div>
    </div>
  );
}
