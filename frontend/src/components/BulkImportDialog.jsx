import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { api, API_BASE, getStoredAuth } from "@/lib/api";
import { toast } from "sonner";
import { Upload, FileDown, Loader2 } from "lucide-react";

export default function BulkImportDialog({ kind }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  async function submit(e) {
    e.preventDefault();
    if (!file) return;
    setLoading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const { data } = await api.post(`/${kind}s/import`, form, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setResult(data);
      toast.success(`Imported ${data.inserted} ${kind}${data.inserted === 1 ? "" : "s"}`);
    } catch (e2) {
      toast.error(e2.response?.data?.detail || "Import failed");
    } finally { setLoading(false); }
  }

  function downloadTemplate() {
    const auth = getStoredAuth();
    const url = `${API_BASE}/import-templates/${kind}.csv`;
    fetch(url, { headers: { Authorization: `Bearer ${auth?.access_token}` } })
      .then((r) => r.blob())
      .then((b) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = `${kind}_template.csv`;
        a.click();
      });
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} data-testid={`${kind}-import-button`}>
        <Upload className="w-4 h-4 mr-1.5" /> Import CSV
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display tracking-tight">Bulk import {kind}s</DialogTitle>
            <DialogDescription>Upload a CSV file matching the template. Each row creates one pending entry.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <Button type="button" variant="ghost" size="sm" onClick={downloadTemplate} className="text-xs">
              <FileDown className="w-3.5 h-3.5 mr-1.5" /> Download {kind} CSV template
            </Button>
            <div className="border-2 border-dashed border-border rounded-md p-6 text-center hover:bg-secondary/40 transition-colors">
              <input type="file" accept=".csv" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block mx-auto text-sm" data-testid={`${kind}-import-file`} />
              {file && <div className="mt-2 text-xs text-muted-foreground">{file.name}</div>}
            </div>
            {result && (
              <div className="text-xs space-y-1">
                <div className="text-[hsl(var(--brand-green))] font-medium">Inserted: {result.inserted}</div>
                {result.errors?.length > 0 && (
                  <div>
                    <div className="text-[hsl(var(--status-negative))] font-medium">{result.errors.length} row(s) failed</div>
                    <ul className="mt-1 space-y-0.5 max-h-32 overflow-auto scrollbar-thin">
                      {result.errors.slice(0, 8).map((err, i) => (
                        <li key={i} className="text-muted-foreground">Row {err.row}: {err.error}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="ghost" onClick={() => { setOpen(false); setFile(null); setResult(null); }}>Close</Button>
              <Button type="submit" disabled={!file || loading} data-testid={`${kind}-import-submit`}>
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Upload"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
