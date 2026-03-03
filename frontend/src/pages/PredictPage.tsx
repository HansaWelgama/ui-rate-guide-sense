import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { predictUIQuality } from "@/lib/api";
import { uploadAllScreenshots } from "@/lib/uploadScreenshot";


import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const CATEGORIES = [
  "Education",
  "Productivity",
  "Business",
  "Social",
  "Communication",
  "Tools",
  "Finance",
  "Health & Fitness",
  "Shopping",
  "Entertainment",
  "Travel",
  "Food & Drink",
  "News & Magazines",
  "Lifestyle",
  "Photography",
  "Music & Audio",
  "Sports",
  "Maps & Navigation",
  "Books & Reference",
  "Medical",
];

type InputSource = "upload" | "demo";
type AppType = "Free" | "Paid";

export default function PredictPage() {
  const navigate = useNavigate();

  const [source, setSource] = useState<InputSource>("upload");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState<AppType>("Free");
  const [price, setPrice] = useState("0");
  const [contentRating, setContentRating] = useState("");
  const [shortDesc, setShortDesc] = useState("");
  const [sizeMb, setSizeMb] = useState("");
  const [installs, setInstalls] = useState("");

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState("");

  // Auto-clear price if switching to Free
  useMemo(() => {
    if (type === "Free" && price !== "0") setPrice("0");
  }, [type]);

  const setNativeInputFiles = (nextFiles: File[]) => {
    const input = fileInputRef.current;
    if (!input) return;

    const dt = new DataTransfer();
    nextFiles.forEach((f) => dt.items.add(f));
    input.files = dt.files;
  };

  const clearAllFiles = () => {
    previews.forEach((u) => URL.revokeObjectURL(u));
    setFiles([]);
    setPreviews([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const onPickFiles = (picked: FileList | null) => {
    if (!picked) return;

    previews.forEach((u) => URL.revokeObjectURL(u));
    const arr = Array.from(picked);
    
    // Limit to 10 images
    const limited = arr.slice(0, 10);
    setFiles(limited);
    const urls = limited.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
  };

  const removeFileAt = (index: number) => {
    const url = previews[index];
    if (url) URL.revokeObjectURL(url);

    const nextFiles = files.filter((_, i) => i !== index);
    const nextPreviews = previews.filter((_, i) => i !== index);

    setFiles(nextFiles);
    setPreviews(nextPreviews);
    setNativeInputFiles(nextFiles);

    if (nextFiles.length === 0 && fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  useEffect(() => {
    return () => {
      previews.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const validate = (): string | null => {
    if (source === "upload" && files.length === 0)
      return "Please upload at least 1 UI screenshot.";

    if (!name.trim()) return "Name is required.";
    if (!category.trim()) return "Category is required.";
    if (!contentRating.trim()) return "Content rating is required.";
    if (!shortDesc.trim()) return "Short description is required.";
    if (shortDesc.length > 80)
      return "Short description must be <= 80 characters.";

    if (type === "Paid") {
      const p = Number(price);
      if (!price.trim() || Number.isNaN(p) || p <= 0)
        return "Price must be > 0 when Type = Paid.";
    } else {
      if (price !== "0") return "Price must be 0 when Type = Free.";
    }

    return null;
  };

  const runPrediction = async () => {
    const err = validate();
    if (err) {
      alert(err);
      return;
    }

    setRunning(true);
    setProgress(10);
    setStatusMsg("Validating input...");

    try {
      setProgress(20);
      setStatusMsg("Verifying screenshots...");

      // ── STEP 1: Upload & verify via Lambda → S3 ──────────────────
      const { s3Keys, failures } = await uploadAllScreenshots(files);

      if (failures.length > 0) {
        const msg = failures
          .map((f) => `• ${f.fileName}: ${f.errors.join(", ")}`)
          .join("\n");
        alert(`Some screenshots failed verification:\n\n${msg}`);
        setRunning(false);
        setProgress(0);
        setStatusMsg("");
        return;
      }

      setProgress(40);
      setStatusMsg(`✅ ${s3Keys.length} screenshot(s) verified & stored. Running ML...`);

      // ── STEP 2: Call ML prediction API ───────────────────────────
      const result = await predictUIQuality(s3Keys);


      setProgress(70);
      setStatusMsg("Analyzing UI quality...");

      console.log("✅ ML prediction result:", result);

      await new Promise((r) => setTimeout(r, 500));
      setProgress(100);
      setStatusMsg("Complete!");

      // Generate unique run ID
      const runId = `${name.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`;

      // ✅ CREATE IMAGE PREVIEWS for ResultsPage
      const imagePreviewUrls = files.map((file) => URL.createObjectURL(file));

      // Navigate to results page with ML data + app metadata + IMAGE URLS
      navigate(`/dashboard/results/${runId}`, {
        state: {
          mlResult: result,
          appMetadata: {
            name,
            category,
            type,
            price,
            contentRating,
            shortDesc,
            sizeMb,
            installs,
          },
          fileNames: files.map((f) => f.name),
          imagePreviewUrls,
          s3Keys,
          uploadTime: new Date().toISOString(),
        },
        replace: true,
      });
    } catch (error: any) {
      console.error("❌ Prediction error:", error);
      alert(error.message || "Prediction failed. Please check console (F12) for details.");
      setRunning(false);
      setProgress(0);
      setStatusMsg("");
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto p-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">🚀 Predict UI Quality</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-lg font-medium">Input Source</div>
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant={source === "upload" ? "default" : "outline"}
              onClick={() => setSource("upload")}
              className="flex-1 min-w-[200px]"
            >
              📁 Upload Screenshots
            </Button>
            <Button
              type="button"
              variant={source === "demo" ? "default" : "outline"}
              onClick={() => setSource("demo")}
              className="flex-1 min-w-[200px]"
            >
              🎮 Demo Mode (Coming Soon)
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>📱 UI Screenshots</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2">
            <Label htmlFor="screens">Upload PNG/JPG (1-10 images)</Label>
            <div className="flex flex-wrap items-end gap-3">
              <Input
                ref={fileInputRef}
                id="screens"
                type="file"
                accept="image/png,image/jpeg,image/jpg"
                multiple
                disabled={source === "demo"}
                onChange={(e) => onPickFiles(e.target.files)}
                className="flex-1 min-w-[300px]"
              />
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={clearAllFiles}
                disabled={source === "demo" || files.length === 0}
              >
                🗑️ Clear All ({files.length})
              </Button>
            </div>
            {source === "demo" && (
              <div className="text-sm text-orange-600 p-2 bg-orange-50 border rounded">
                Demo mode: Upload disabled (uses sample data)
              </div>
            )}
          </div>

          {previews.length > 0 && (
            <div>
              <div className="text-sm font-medium mb-2">
                Preview ({previews.length}/10):
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {previews.map((src, idx) => (
                  <div
                    key={src}
                    className="relative group aspect-video overflow-hidden rounded-lg border-2 border-dashed hover:border-blue-400"
                  >
                    <img
                      src={src}
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      alt={`Preview ${idx + 1}`}
                    />
                    <button
                      type="button"
                      onClick={() => removeFileAt(idx)}
                      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-8 h-8 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all hover:bg-red-600 shadow-lg"
                      title="Remove"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>📊 App Metadata</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          <div className="grid gap-3">
            <Label>Name *</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., My Awesome Todo App"
              className="text-lg"
            />
          </div>

          <div className="grid gap-3">
            <Label>Category *</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Choose category..." />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3">
            <Label>Type *</Label>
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

          <div className="grid gap-3">
            <Label>Price {type === "Paid" ? "*" : ""}</Label>
            <Input
              type="number"
              step="0.01"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              disabled={type === "Free"}
              placeholder="0.00"
              className={type === "Free" ? "bg-muted" : ""}
            />
            {type === "Free" && (
              <div className="text-xs text-muted-foreground">
                Auto-set to $0 for Free apps
              </div>
            )}
          </div>

          <div className="grid gap-3 md:col-span-2">
            <Label>Content Rating *</Label>
            <Select value={contentRating} onValueChange={setContentRating}>
              <SelectTrigger>
                <SelectValue placeholder="Age rating..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Everyone">Everyone</SelectItem>
                <SelectItem value="Everyone 10+">Everyone 10+</SelectItem>
                <SelectItem value="Teen">Teen</SelectItem>
                <SelectItem value="Mature 17+">Mature 17+</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3 md:col-span-2">
            <Label>Short Description * (≤80 chars)</Label>
            <Textarea
              value={shortDesc}
              onChange={(e) => setShortDesc(e.target.value)}
              placeholder="Fast, beautiful todo app that syncs across devices..."
              rows={3}
            />
            <div
              className={`text-sm ${
                shortDesc.length > 80 ? "text-red-600" : "text-muted-foreground"
              }`}
            >
              {shortDesc.length}/80 characters
            </div>
          </div>

          <div className="grid gap-3">
            <Label>Size (MB)</Label>
            <Input
              type="number"
              value={sizeMb}
              onChange={(e) => setSizeMb(e.target.value)}
              placeholder="e.g., 45"
            />
          </div>

          <div className="grid gap-3">
            <Label>Installs</Label>
            <Input
              value={installs}
              onChange={(e) => setInstalls(e.target.value)}
              placeholder="e.g., 100K+, 1M+"
            />
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Button
          onClick={runPrediction}
          disabled={running || !name || !category}
          className="w-full h-14 text-xl font-bold shadow-xl hover:shadow-2xl transform hover:-translate-y-0.5 transition-all duration-200 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700"
          size="lg"
        >
          {running ? (
            <>
              <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin mr-3" />
              Analyzing {name || "your app"}...
            </>
          ) : (
            "🚀 Run ML Prediction"
          )}
        </Button>

        {running && (
          <div className="space-y-2">
            <Progress value={progress} className="h-3" />
            <div className="text-center text-sm text-muted-foreground">
              {statusMsg}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
