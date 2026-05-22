import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { predictUIQuality, saveAppMetadata } from "@/lib/api";
import { uploadAllScreenshots } from "@/lib/uploadScreenshot";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  ImagePlus,
  Trash2,
  X,
  LayoutDashboard,
  Cpu,
  Loader2,
  Play,
  FolderOpen,
  PlusCircle,
} from "lucide-react";

// ── Constants ──────────────────────────────────────────────────────────────────
const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:3000";
const MAX_FILES = 10;

function authHeader(): Record<string, string> {
  const token = localStorage.getItem("access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const CATEGORIES = [
  "Education", "Productivity", "Business", "Social", "Communication",
  "Tools", "Finance", "Health & Fitness", "Shopping", "Entertainment",
  "Travel", "Food & Drink", "News & Magazines", "Lifestyle", "Photography",
  "Music & Audio", "Sports", "Maps & Navigation", "Books & Reference", "Medical",
];

type AppType = "Free" | "Paid";

// ─────────────────────────────────────────────────────────────────────────────

export default function PredictPage() {
  const navigate = useNavigate();

  const [files, setFiles]     = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);

  // Hidden file input - triggered programmatically by the styled button
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewsRef  = useRef<string[]>([]);

  const [name, setName]                   = useState("");
  const [category, setCategory]           = useState("");
  const [type, setType]                   = useState<AppType>("Free");
  const [price, setPrice]                 = useState("0");
  const [contentRating, setContentRating] = useState("");
  const [shortDesc, setShortDesc]         = useState("");
  const [sizeMb, setSizeMb]               = useState("");
  const [installs, setInstalls]           = useState("");

  const [running, setRunning]     = useState(false);
  const [progress, setProgress]   = useState(0);
  const [statusMsg, setStatusMsg] = useState("");

  useEffect(() => {
    if (type === "Free") setPrice("0");
  }, [type]);

  // Revoke all object URLs on unmount
  useEffect(() => {
    return () => {
      previewsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // ── File helpers ─────────────────────────────────────────────────────────────

  const applyFiles = (nextFiles: File[], nextPreviews: string[]) => {
    setFiles(nextFiles);
    setPreviews(nextPreviews);
    previewsRef.current = nextPreviews;
  };

  /**
   * ADDITIVE merge: newly picked files are appended to the current selection.
   * Already-selected files with the same name+size are deduplicated.
   * Total capped at MAX_FILES (10).
   */
  const onPickFiles = (picked: FileList | null) => {
    if (!picked || picked.length === 0) return;

    const incoming = Array.from(picked);

    // Deduplicate by name+size against existing selection
    const existing = files;
    const existingKeys = new Set(existing.map((f) => `${f.name}__${f.size}`));
    const newOnly = incoming.filter(
      (f) => !existingKeys.has(`${f.name}__${f.size}`)
    );

    const merged = [...existing, ...newOnly].slice(0, MAX_FILES);

    // Build new object URLs only for newly added files
    const existingPreviews = previews.slice(0, existing.length);
    const newPreviews = newOnly
      .slice(0, MAX_FILES - existing.length)
      .map((f) => URL.createObjectURL(f));

    const mergedPreviews = [...existingPreviews, ...newPreviews].slice(
      0,
      MAX_FILES
    );

    applyFiles(merged, mergedPreviews);

    // Reset native input so the same file can be picked again later
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeFileAt = (index: number) => {
    // Revoke only the URL being removed
    const url = previews[index];
    if (url) URL.revokeObjectURL(url);

    const nextFiles    = files.filter((_, i) => i !== index);
    const nextPreviews = previews.filter((_, i) => i !== index);
    applyFiles(nextFiles, nextPreviews);
  };

  const clearAllFiles = () => {
    previewsRef.current.forEach((u) => URL.revokeObjectURL(u));
    applyFiles([], []);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // ── Validation ────────────────────────────────────────────────────────────────

  const validate = (): string | null => {
    if (files.length === 0)    return "Please select at least 1 UI screenshot.";
    if (!name.trim())          return "Name is required.";
    if (!category.trim())      return "Category is required.";
    if (!contentRating.trim()) return "Content rating is required.";
    if (!shortDesc.trim())     return "Short description is required.";
    if (shortDesc.length > 80) return "Short description must be ≤ 80 characters.";
    if (type === "Paid") {
      const p = Number(price);
      if (!price.trim() || Number.isNaN(p) || p <= 0)
        return "Price must be > 0 when Type = Paid.";
    } else {
      if (Number(price) !== 0) return "Price must be 0 when Type = Free.";
    }
    return null;
  };

  const resetRunState = () => {
    setRunning(false);
    setProgress(0);
    setStatusMsg("");
  };
const normalizeFileName = (name: string) =>
  name.replace(/\.(jpg|jpeg|png)$/i, '');
  // ── Main prediction flow ──────────────────────────────────────────────────────

  const runPrediction = async () => {
    const err = validate();
    if (err) { alert(err); return; }

    setRunning(true);
    setProgress(10);
    setStatusMsg("Validating input...");

    try {
      setProgress(20);
      setStatusMsg("Uploading images to S3...");

      const { s3Keys, failures } = await uploadAllScreenshots(files);

      if (failures.length > 0) {
        const msg = failures
          .map((f) => `• ${f.fileName}: ${f.errors.join(", ")}`)
          .join("\n");
        alert(`Some screenshots failed:\n\n${msg}`);
        resetRunState();
        return;
      }

      setProgress(40);
      setStatusMsg("Images uploaded. Saving metadata to DB...");

      const { metadataId } = await saveAppMetadata({
        appName: name,
        category,
        type,
        price,
        contentRating,
        shortDesc,
        sizeMb,
        installs,
        s3Keys,
      });

      setProgress(55);
      setStatusMsg("Running ML prediction...");

      const result = await predictUIQuality(s3Keys, {
        name,
        category,
        type,
        price,
        contentRating,
        shortDesc,
        sizeMb,
        installs,
      });

      setProgress(75);
      setStatusMsg("Saving result to database...");

      await fetch(`${API_BASE}/predictions/metadata/${metadataId}/result`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeader(),
        },
        body: JSON.stringify({
          rating:          result.predictedRating,
          label:           result.quality_label,
          confidence:      result.confidence,
          screenshotCount: files.length,
          mlResult:        result,
          fileNames: files.map(f => normalizeFileName(f.name)),  // ✅ Removes extension
        }),
      });

      setProgress(90);
      setStatusMsg("Prediction complete!");

      await new Promise((r) => setTimeout(r, 400));
      setProgress(100);
      setStatusMsg("Complete!");

      const runId = `${name.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}`;

      navigate(`/dashboard/results/${runId}`, {
        state: {
          mlResult:    result,
          appMetadata: {
            name, category, type, price,
            contentRating, shortDesc, sizeMb, installs,
          },
          fileNames: files.map(f => normalizeFileName(f.name)),
          s3Keys,
          metadataId,
          uploadTime: new Date().toISOString(),
        },
        replace: true,
      });

    }  catch (error: any) {
  console.error("Error:", error);
  // Replace alert() with better UX
  setStatusMsg(`Error: ${error.message}`);
  setProgress(0);
  alert(error.message); // Keep for now, replace with toast later
  resetRunState();
    }
  };

  const canAddMore = files.length < MAX_FILES;

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 max-w-4xl mx-auto p-4">

      {/* ── Screenshots ── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <ImagePlus className="h-5 w-5 text-primary" />
            UI Screenshots
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">

          {/* Hidden native file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg"
            multiple
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => onPickFiles(e.target.files)}
          />

          <div className="flex flex-wrap items-center gap-3">
            {/* Primary pick button - shown as "Select Screenshots" when empty,
                "Add More" when files already exist */}
            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              disabled={!canAddMore}
              className="gap-2 border-dashed hover:border-primary hover:bg-primary/5 hover:text-primary transition-colors"
            >
              {files.length === 0 ? (
                <>
                  <FolderOpen className="h-4 w-4" />
                  Select Screenshots
                </>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" />
                  Add More
                  {!canAddMore && (
                    <span className="ml-1 text-xs text-muted-foreground">
                      (max {MAX_FILES})
                    </span>
                  )}
                </>
              )}
            </Button>

            {files.length > 0 && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={clearAllFiles}
                className="gap-2"
              >
                <Trash2 className="h-4 w-4" />
                Clear All
                <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-xs tabular-nums">
                  {files.length}
                </span>
              </Button>
            )}

            <span className="ml-auto text-xs text-muted-foreground tabular-nums">
              {files.length} / {MAX_FILES} selected
            </span>
          </div>

          <Label className="text-xs text-muted-foreground">
            Accepted: PNG, JPG · Up to {MAX_FILES} images · Remove individual
            screenshots below, then add new ones - your existing selection is
            preserved.
          </Label>

          {/* Preview grid */}
          {previews.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              {previews.map((src, idx) => (
                <div
                  key={src}
                  className="relative group aspect-[9/16] overflow-hidden rounded-lg border bg-muted"
                >
                  <img
                    src={src}
                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    alt={`Screenshot ${idx + 1}`}
                  />
                  {/* Remove button */}
                  <button
                    type="button"
                    onClick={() => removeFileAt(idx)}
                    className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-red-600"
                    title="Remove"
                    aria-label={`Remove screenshot ${idx + 1}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                  {/* File name tooltip on hover */}
                  <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 truncate">
                    {files[idx]?.name}
                  </div>
                  {/* Index badge */}
                  <div className="absolute top-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/50 text-xs text-white font-medium">
                    {idx + 1}
                  </div>
                </div>
              ))}

              {/* "Add more" tile - shown inline when under the limit */}
              {canAddMore && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-[9/16] flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-muted-foreground/30 text-muted-foreground hover:border-primary hover:text-primary transition-colors"
                  aria-label="Add more screenshots"
                >
                  <PlusCircle className="h-6 w-6" />
                  <span className="text-xs">Add more</span>
                </button>
              )}
            </div>
          ) : (
            /* Empty state drop zone */
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-muted-foreground/30 py-12 text-muted-foreground hover:border-primary hover:text-primary transition-colors"
            >
              <FolderOpen className="h-10 w-10" />
              <div className="text-sm font-medium">
                Click to select screenshots
              </div>
              <div className="text-xs">PNG or JPG, up to 10 images</div>
            </button>
          )}
        </CardContent>
      </Card>

      {/* ── App Metadata ── */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <LayoutDashboard className="h-5 w-5 text-primary" />
            App Metadata
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">

          <div className="grid gap-2">
            <Label htmlFor="app-name">
              Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="app-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., My Awesome Todo App"
            />
          </div>

          <div className="grid gap-2">
            <Label>
              Category <span className="text-destructive">*</span>
            </Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Choose category..." />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label>
              Type <span className="text-destructive">*</span>
            </Label>
            <Select value={type} onValueChange={(v) => setType(v as AppType)}>
              <SelectTrigger>
                <SelectValue placeholder="App type..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Free">Free</SelectItem>
                <SelectItem value="Paid">Paid</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="price">
              Price {type === "Paid" && <span className="text-destructive">*</span>}
            </Label>
            <Input
              id="price"
              type="number"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              disabled={type === "Free"}
              placeholder="0.00"
              className={type === "Free" ? "bg-muted text-muted-foreground" : ""}
            />
            {type === "Free" && (
              <p className="text-xs text-muted-foreground">
                Auto-set to $0.00 for Free apps.
              </p>
            )}
          </div>

          <div className="grid gap-2 md:col-span-2">
            <Label>
              Content Rating <span className="text-destructive">*</span>
            </Label>
            <Select value={contentRating} onValueChange={setContentRating}>
              <SelectTrigger>
                <SelectValue placeholder="Select age rating..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Everyone">Everyone</SelectItem>
                <SelectItem value="Everyone 10+">Everyone 10+</SelectItem>
                <SelectItem value="Teen">Teen</SelectItem>
                <SelectItem value="Mature 17+">Mature 17+</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2 md:col-span-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="short-desc">
                Short Description <span className="text-destructive">*</span>
                <span className="ml-1 font-normal text-muted-foreground">
                  (max 80 chars)
                </span>
              </Label>
              <span
                className={`text-xs tabular-nums ${
                  shortDesc.length > 80
                    ? "text-destructive font-semibold"
                    : "text-muted-foreground"
                }`}
              >
                {shortDesc.length} / 80
              </span>
            </div>
            <Textarea
              id="short-desc"
              value={shortDesc}
              onChange={(e) => setShortDesc(e.target.value)}
              placeholder="Fast, beautiful todo app that syncs across devices..."
              rows={3}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="size-mb">Size (MB)</Label>
            <Input
              id="size-mb"
              type="number"
              value={sizeMb}
              onChange={(e) => setSizeMb(e.target.value)}
              placeholder="e.g., 45"
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="installs">Installs</Label>
            <Input
              id="installs"
              value={installs}
              onChange={(e) => setInstalls(e.target.value)}
              placeholder="e.g., 100K+, 1M+"
            />
          </div>

        </CardContent>
      </Card>

      {/* ── Submit ── */}
      <div className="space-y-4 pb-8">
        <Button
          onClick={runPrediction}
          disabled={running || !name || !category}
          className="w-full h-14 text-base font-semibold gap-3"
          size="lg"
        >
          {running ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              Analyzing {name || "your app"}...
            </>
          ) : (
            <>
              <Play className="h-5 w-5" />
              Run ML Prediction
            </>
          )}
        </Button>

        {running && (
          <div className="space-y-3 rounded-lg border bg-muted/40 p-4">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                {statusMsg}
              </div>
              <span className="tabular-nums font-medium text-primary">
                {progress}%
              </span>
            </div>
            <Progress value={progress} className="h-2" />
          </div>
        )}
      </div>

    </div>
  );
}