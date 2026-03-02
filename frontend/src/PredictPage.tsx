import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type InputSource = "upload" | "demo";
type AppType = "Free" | "Paid";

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

  useMemo(() => {
    if (type === "Free" && price !== "0") setPrice("0");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const setNativeInputFiles = (nextFiles: File[]) => {
    const input = fileInputRef.current;
    if (!input) return;

    // Build a new FileList using DataTransfer and assign it to input.files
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
    setFiles(arr);

    const urls = arr.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
  };

  const removeFileAt = (index: number) => {
    // revoke preview url for that one
    const url = previews[index];
    if (url) URL.revokeObjectURL(url);

    // remove from state arrays
    const nextFiles = files.filter((_, i) => i !== index);
    const nextPreviews = previews.filter((_, i) => i !== index);

    setFiles(nextFiles);
    setPreviews(nextPreviews);

    // sync the native input's FileList too
    setNativeInputFiles(nextFiles);

    // if all removed, also clear input.value (nice for re-pick same file)
    if (nextFiles.length === 0 && fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      previews.forEach((u) => URL.revokeObjectURL(u));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    if (err) return alert(err);

    setRunning(true);
    setProgress(10);

    await new Promise((r) => setTimeout(r, 350));
    setProgress(35);
    await new Promise((r) => setTimeout(r, 350));
    setProgress(65);
    await new Promise((r) => setTimeout(r, 350));
    setProgress(90);
    await new Promise((r) => setTimeout(r, 200));
    setProgress(100);

    const runId = crypto.randomUUID().slice(0, 8);
    navigate(`/dashboard/results/${runId}`, { replace: true });
  };

  return (
    <div className="space-y-4">
      {/* Top: Source selector */}
      <Card>
        <CardHeader>
          <CardTitle>Predict App Success</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="text-sm font-medium">Choose Input Source</div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={source === "upload" ? "default" : "secondary"}
              onClick={() => setSource("upload")}
            >
              Upload Custom Data
            </Button>
            <Button
              type="button"
              variant={source === "demo" ? "default" : "secondary"}
              onClick={() => setSource("demo")}
            >
              Use Demo Data
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Required: Name, Category, Type, Content rating, Short description
            (≤80). Price: required if Paid; must be 0 if Free. Optional: Size,
            Installs.
          </p>
        </CardContent>
      </Card>

      {/* Card 1: UI Screenshots */}
      <Card>
        <CardHeader>
          <CardTitle>UI Screenshots</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2">
            <Label htmlFor="screens">Upload PNG/JPG</Label>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-[260px]">
                <Input
                  ref={fileInputRef}
                  id="screens"
                  type="file"
                  accept="image/png,image/jpeg"
                  multiple
                  disabled={source === "demo"}
                  onChange={(e) => onPickFiles(e.target.files)}
                  className="
                    cursor-pointer
                    text-sm text-muted-foreground

                    file:mr-4
                    file:inline-flex file:items-center file:justify-center
                    file:rounded-md file:border file:border-border
                    file:bg-primary file:px-4 file:py-2
                    file:text-sm file:font-medium file:text-primary-foreground
                    file:text-center file:leading-none

                    hover:file:brightness-110
                    focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2
                    disabled:cursor-not-allowed disabled:opacity-60
                  "
                />
              </div>

                <Button
                type="button"
                onClick={clearAllFiles}
                disabled={source === "demo" || files.length === 0}
                className="h-10 px-4 rounded-md border border-border bg-primary text-primary-foreground hover:brightness-110"

                >
                Remove all
                </Button>

            </div>

            {source === "demo" && (
              <div className="text-xs text-muted-foreground">
                Demo mode: upload disabled.
              </div>
            )}
          </div>

          {previews.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {previews.slice(0, 8).map((src, idx) => (
                <div
                  key={src}
                  className="relative aspect-square overflow-hidden rounded-md border"
                >
                  <img
                    src={src}
                    className="h-full w-full object-cover"
                    alt={`preview ${idx + 1}`}
                  />

                  <button
                    type="button"
                    onClick={() => removeFileAt(idx)}
                    className="
                      absolute right-1 top-1
                      inline-flex h-7 w-7 items-center justify-center
                      rounded-md border border-border
                      bg-background/60 text-foreground
                      backdrop-blur
                      hover:bg-background/80
                    "
                    aria-label="Remove image"
                    title="Remove"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Card 2: Metadata */}
      <Card>
        <CardHeader>
          <CardTitle>App Metadata</CardTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-2">
            <Label>Name</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My App"
            />
          </div>

          <div className="grid gap-2">
            <Label>Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue placeholder="Select category" />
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

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>Type</Label>
              <Select value={type} onValueChange={(v) => setType(v as AppType)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Free">Free</SelectItem>
                  <SelectItem value="Paid">Paid</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label>Price</Label>
              <Input
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                disabled={type === "Free"}
                placeholder="0"
              />
              {type === "Free" && (
                <div className="text-xs text-muted-foreground">
                  Price is forced to 0 for Free apps.
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-2">
            <Label>Content rating</Label>
            <Select value={contentRating} onValueChange={setContentRating}>
              <SelectTrigger>
                <SelectValue placeholder="Select rating" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Everyone">Everyone</SelectItem>
                <SelectItem value="Everyone 10+">Everyone 10+</SelectItem>
                <SelectItem value="Teen">Teen</SelectItem>
                <SelectItem value="Mature 17+">Mature 17+</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label>Short description (≤ 80 chars)</Label>
            <Textarea
              value={shortDesc}
              onChange={(e) => setShortDesc(e.target.value)}
              placeholder="One line summary..."
            />
            <div className="text-xs text-muted-foreground">
              {shortDesc.length}/80
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>Size (MB)</Label>
              <Input
                value={sizeMb}
                onChange={(e) => setSizeMb(e.target.value)}
                placeholder="e.g., 24"
              />
            </div>
            <div className="grid gap-2">
              <Label>Installs</Label>
              <Input
                value={installs}
                onChange={(e) => setInstalls(e.target.value)}
                placeholder="e.g., 10K+"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bottom: Predict button */}
      <div className="space-y-2">
        <Button disabled={running} onClick={runPrediction} className="w-full">
          {running ? "Running..." : "Run Prediction"}
        </Button>
        {running && <Progress value={progress} />}
      </div>
    </div>
  );
}
