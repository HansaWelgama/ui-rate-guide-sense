import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  Trash2,
  ClipboardList,
  Play,
  X,
  Star,
  Target,
  Smartphone,
  Clock,
} from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:3000";

function authHeader(): Record<string, string> {
  const token = localStorage.getItem("access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const LABEL_STYLE: Record<string, string> = {
  Good:   "!text-green-700 bg-green-100 border-green-300",
  Medium: "!text-yellow-700 bg-yellow-100 border-yellow-300",
  Bad:    "!text-red-700 bg-red-100 border-red-300",
};

// Only applied to Cards - NOT to the outer page wrapper
const LIGHT: React.CSSProperties = { colorScheme: "light", color: "#111827" };

function timeAgo(ts: number): string {
  const d = Date.now() - ts;
  const m = Math.floor(d / 60000);
  const h = Math.floor(d / 3600000);
  const day = Math.floor(d / 86400000);
  if (m < 1)  return "just now";
  if (m < 60) return `${m}m ago`;
  if (h < 24) return `${h}h ago`;
  return `${day}d ago`;
}

interface HistoryRow {
  id:              string;
  appName:         string;
  category:        string;
  type:            string;
  price:           string;
  contentRating:   string;
  shortDesc:       string;
  sizeMb:          string;
  installs:        string;
  label:           string;
  rating:          number;
  confidence:      number;
  screenshotCount: number;
  s3Keys:          string | string[];
  mlResult:        any;
  fileNames:       string[];
  createdAt:       string;
}

export default function HistoryPage() {
  const navigate              = useNavigate();
  const [runs, setRuns]       = useState<HistoryRow[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API_BASE}/predictions/history`, {
      headers: { "Content-Type": "application/json", ...authHeader() },
    })
      .then((r) => r.json())
      .then((data: HistoryRow[]) => setRuns(Array.isArray(data) ? data : []))
      .catch(() => setRuns([]))
      .finally(() => setLoading(false));
  }, []);

  const handleDelete = async (id: string) => {
    await fetch(`${API_BASE}/predictions/metadata/${id}`, {
      method: "DELETE",
      headers: authHeader(),
    });
    setRuns((prev) => prev.filter((r) => r.id !== id));
  };

  const handleClearAll = async () => {
    await fetch(`${API_BASE}/predictions/history`, {
      method: "DELETE",
      headers: authHeader(),
    });
    setRuns([]);
    setConfirm(false);
  };

  const buildAppMetadata = (run: HistoryRow) => ({
    name:          run.appName,
    category:      run.category,
    type:          run.type,
    price:         run.price,
    contentRating: run.contentRating,
    shortDesc:     run.shortDesc,
    sizeMb:        run.sizeMb,
    installs:      run.installs,
  });

  const fetchFreshUrls = async (run: HistoryRow) => {
    try {
      const keysArray = Array.isArray(run.s3Keys)
        ? run.s3Keys
        : JSON.parse(run.s3Keys || "[]");
      const res = await fetch(`${API_BASE}/predictions/presigned-urls`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({ s3Keys: keysArray }),
      });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  };

  const handleView = async (run: HistoryRow) => {
    const fresh = await fetchFreshUrls(run);
    navigate(`/dashboard/results/${run.id}`, {
      state: {
        mlResult: {
          ...run.mlResult,
          ...(fresh && {
            annotated_image_urls: fresh.annotatedUrls,
            gradcam_urls:         fresh.gradcamUrls,
            shap_urls:            fresh.shapUrls,
          }),
        },
        appMetadata: buildAppMetadata(run),
        fileNames:   run.fileNames,
        s3Keys:      run.s3Keys,  // 🆕 FIX: Pass s3Keys for ResultsPage refresh
        fromHistory: true,
      },
    });
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <Loader2 className="w-10 h-10 text-blue-500 animate-spin" />
        <p className="text-sm text-muted-foreground">Loading history...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-4">

      {/* ── Header - stays in dark theme context so text is white ── */}
      <div className="flex items-center justify-between">
        <div>
          {/* ✅ white title - sits on dark dashboard background */}
          <h1 className="text-2xl font-bold !text-white">Prediction History</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {runs.length} saved run{runs.length !== 1 ? "s" : ""} - last 20 kept
          </p>
        </div>

        {runs.length > 0 && (
          confirm ? (
            <div className="flex items-center gap-2">
              <span className="text-sm !text-red-400 font-medium">Delete all?</span>
              <Button size="sm" variant="destructive" onClick={handleClearAll}>
                Yes, delete
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirm(false)}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="gap-2 !text-red-400 border-red-500/40 hover:!bg-red-950/30"
              onClick={() => setConfirm(true)}
            >
              <Trash2 className="h-4 w-4" />
              Clear All
            </Button>
          )
        )}
      </div>

      {/* ── Empty State ── */}
      {runs.length === 0 && (
        <Card className="bg-white border-gray-200" style={LIGHT}>
          <CardContent className="text-center py-16">
            <ClipboardList className="h-12 w-12 mx-auto mb-4 text-gray-300" />
            <p className="text-lg font-medium !text-gray-500">No predictions yet</p>
            <p className="text-sm !text-gray-400 mt-1">
              Run a prediction and it will appear here automatically.
            </p>
            <Button className="mt-6 gap-2" onClick={() => navigate("/dashboard")}>
              <Play className="h-4 w-4" />
              Start Prediction
            </Button>
          </CardContent>
        </Card>
      )}

      {/* ── Run List - each Card is forced light ── */}
      {runs.map((run) => (
        <Card
          key={run.id}
          className="hover:shadow-md transition-shadow border-gray-200 cursor-pointer bg-white"
          style={LIGHT}
          onClick={() => handleView(run)}
        >
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start justify-between gap-4">

              {/* App info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold !text-gray-900 truncate text-base">
                    {run.appName}
                  </span>
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
                      LABEL_STYLE[run.label] || "!text-gray-700 bg-gray-100 border-gray-300"
                    }`}
                  >
                    {run.label}
                  </span>
                  {run.category && (
                    <span className="text-xs !text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                      {run.category}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 mt-2 text-sm !text-gray-600 flex-wrap">
                  <span className="flex items-center gap-1">
                    <Star className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
                    <strong className="!text-gray-900">{run.rating?.toFixed(2)}</strong>
                    <span className="!text-gray-400">/ 5.0</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <Target className="h-3.5 w-3.5 text-blue-400" />
                    <span className="!text-gray-600">
                      {Math.round((run.confidence || 0) * 100)}% confidence
                    </span>
                  </span>
                  <span className="flex items-center gap-1">
                    <Smartphone className="h-3.5 w-3.5 text-gray-400" />
                    <span className="!text-gray-600">
                      {run.screenshotCount} screenshot{run.screenshotCount !== 1 ? "s" : ""}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 !text-gray-400 text-xs">
                    <Clock className="h-3 w-3" />
                    {timeAgo(new Date(run.createdAt).getTime())}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  className="!text-blue-600 border-blue-300 hover:!bg-blue-50 !bg-white"
                  onClick={(e) => { e.stopPropagation(); handleView(run); }}
                >
                  View
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="!text-red-500 border-red-200 hover:!bg-red-50 !bg-white px-2"
                  onClick={(e) => { e.stopPropagation(); handleDelete(run.id); }}
                  aria-label="Delete run"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

            </div>
          </CardContent>
        </Card>
      ))}

    </div>
  );
}