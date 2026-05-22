import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart2,
  Trophy,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Loader2,
  AlertTriangle,
  BrainCircuit,
  Lightbulb,
  Tag,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:3000";

function authHeader(): Record<string, string> {
  const token = localStorage.getItem("access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

interface ShapFactor {
  feature:    string;
  shap_value: number;
  direction:  "positive" | "negative";
}

interface AppMetadata {
  name?:          string;
  category?:      string;
  type?:          string;
  price?:         string;
  contentRating?: string;
  shortDesc?:     string;
  sizeMb?:        string;
  installs?:      string;
}

interface GeminiInsights {
  summary:          string;
  recommendations:  string[];
  metadataInsights: string[];
}

interface ShapChartProps {
  shapUrls:       (string | null)[];
  shapTopFactors: ShapFactor[][];
  fileNames:      string[];
  currentIndex:   number;
  appMetadata?:   AppMetadata;
  qualityLabel?:  string;
  rating?:        number;
}

const LIGHT: React.CSSProperties = { colorScheme: "light", color: "#111827" };

export default function ShapChart({
  shapUrls,
  shapTopFactors,
  fileNames,
  currentIndex,
  appMetadata = {},
  qualityLabel = "Unknown",
  rating = 0,
}: ShapChartProps) {
  const currentUrl     = shapUrls[currentIndex]       ?? null;
  const currentFactors = shapTopFactors[currentIndex] ?? [];
  const currentName    = fileNames[currentIndex]      ?? `Screenshot ${currentIndex + 1}`;
  const hasAnyChart    = shapUrls.some((u) => u !== null);

  const negativeFactors = currentFactors.filter((f) => f.direction === "negative");

  // ✅ FIXED: Safe SHAP calculations
  const maxShapMagnitude = currentFactors.length > 0 
    ? Math.max(...currentFactors.map(f => Math.abs(f.shap_value)))
    : 0;
  const hasMeaningfulShap = maxShapMagnitude >= 0.01;
  const isLowRating = rating <= 3.0;
  const isHighRating = rating >= 4.0;

  const [insights, setInsights]       = useState<GeminiInsights | null>(null);
  const [insightsLoading, setLoading] = useState(false);
  const [insightsError, setError]     = useState(false);

  // ── Fetch Gemini insights ──────────────────────────────────────────────────
  const fetchInsights = useCallback(async () => {
    if (currentFactors.length === 0) return;
    setLoading(true);
    setError(false);
    setInsights(null);

    try {
      const res = await fetch(`${API_BASE}/predictions/xai-insights`, {
        method:  "POST",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({
          shapFactors:  currentFactors,
          appMetadata,
          qualityLabel,
          rating,
        }),
      });

      if (!res.ok) throw new Error("Failed");
      setInsights(await res.json());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [currentFactors.length, appMetadata, qualityLabel, rating]); // ✅ Fixed deps

  useEffect(() => {
    fetchInsights();
  }, [fetchInsights]);

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <Card className="border-blue-200 bg-white" style={LIGHT}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2 !text-gray-900">
          <BarChart2 className="h-4 w-4 text-blue-500" />
          SHAP Feature Importance
          <span className="text-xs font-normal !text-gray-500">
            - what drove this prediction
          </span>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* ── SHAP Chart Image ── */}
        <div
          className="bg-white rounded-lg border border-gray-200 p-4 shadow-lg"
          style={{
            height: "450px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {currentUrl ? (
            <img
              key={currentUrl}
              src={currentUrl}
              alt={`SHAP chart for ${currentName}`}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "contain",
              }}
            />
          ) : (
            <div className="text-center p-8">
              <BarChart2 className="h-16 w-16 mx-auto mb-4 text-gray-300" />
              <p className="text-lg font-medium !text-gray-500">SHAP Chart Not Available</p>
              <p className="text-sm !text-gray-400">{currentName}</p>
              {!hasAnyChart && (
                <p className="text-sm !text-orange-600 mt-3 bg-orange-50 px-4 py-2 rounded-full inline-flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" />
                  Computation timed out
                </p>
              )}
            </div>
          )}
        </div>

        {/* ── Top Factors List ── */}
        {currentFactors.length > 0 && (
          <div className="space-y-2">
            <div className="text-sm font-semibold !text-gray-700 flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
              Top {currentFactors.length} Contributing Factors
            </div>

            {currentFactors.map((factor, i) => (
              <div
                key={i}
                className={`flex items-center justify-between p-3 rounded-lg border ${
                  factor.direction === "positive"
                    ? "bg-green-50 border-green-200"
                    : "bg-red-50 border-red-200"
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold !text-gray-500 w-5">#{i + 1}</span>
                  <span className="text-sm font-medium !text-gray-800">{factor.feature}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                    factor.direction === "positive"
                      ? "bg-green-200 !text-green-800"
                      : "bg-red-200 !text-red-800"
                  }`}>
                    {factor.direction === "positive" ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {factor.direction === "positive" ? "Increases" : "Decreases"}
                  </span>
                  <span className={`text-sm font-mono font-bold ${
                    factor.direction === "positive" ? "!text-green-700" : "!text-red-700"
                  }`}>
                    {factor.shap_value > 0 ? "+" : ""}{factor.shap_value.toFixed(3)}
                  </span>
                </div>
              </div>
            ))}

            <div className="flex flex-wrap gap-4 pt-2 text-xs !text-gray-500">
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full bg-green-400" />
                <span>Positive SHAP = pushes rating higher</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-3 h-3 rounded-full bg-red-400" />
                <span>Negative SHAP = pushes rating lower</span>
              </div>
            </div>
          </div>
        )}

        {/* ── No factors fallback ── */}
        {currentFactors.length === 0 && currentUrl && (
          <p className="text-xs !text-gray-400 text-center py-2">
            Factor breakdown not available - see chart above for details
          </p>
        )}

        {/* ── Gemini AI Insights ── */}
        {currentFactors.length > 0 && (
          <div className="space-y-4 pt-2 border-t border-gray-200">
            {/* Section header */}
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold !text-gray-700 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-purple-500" />
                AI-Powered Insights
                <span className="text-xs font-normal !text-gray-500">
                  - powered by Groq
                </span>
              </div>
            </div>

            {/* Loading */}
            {insightsLoading && (
              <div className="flex items-center gap-3 p-4 bg-purple-50 border border-purple-200 rounded-lg">
                <Loader2 className="h-5 w-5 text-purple-400 animate-spin shrink-0" />
                <span className="text-sm !text-purple-700">
                  Analysing your SHAP factors and app metadata...
                </span>
              </div>
            )}

            {/* Error - ✅ FIXED typo */}
            {insightsError && !insightsLoading && (
              <div className="flex items-center gap-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm !text-red-700">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>AI insights failed to load.</span>
                <button
                  onClick={fetchInsights}
                  className="ml-auto flex items-center gap-1 underline font-medium hover:no-underline"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try again
                </button>
              </div>
            )}

            {/* Gemini response */}
            {insights && !insightsLoading && (
              <div className="space-y-4">
                {/* Summary */}
                <div className="p-4 bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 rounded-lg">
                  <div className="flex items-center gap-1.5 text-xs font-bold !text-purple-700 uppercase tracking-wide mb-2">
                    <BrainCircuit className="h-3.5 w-3.5" />
                    Expert Summary
                  </div>
                  <p className="text-sm !text-gray-800 leading-relaxed">{insights.summary}</p>
                </div>

                {/* Recommendations */}
                {insights.recommendations.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold !text-orange-700 uppercase tracking-wide">
                      <Lightbulb className="h-3.5 w-3.5" />
                      SHAP-Driven Recommendations
                    </div>
                    {insights.recommendations.map((rec, i) => (
                      <div
                        key={i}
                        className="flex gap-3 p-3 bg-orange-50 border border-orange-200 rounded-lg"
                      >
                        <span className="text-orange-500 font-bold text-sm shrink-0">{i + 1}.</span>
                        <p className="text-sm !text-gray-700 leading-relaxed">{rec}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* ✅ FIXED SMART All-Positive Logic */}
                {negativeFactors.length === 0 && (
                  <>
                    {/* Case 1: High rating + meaningful SHAP = Actually good */}
                    {isHighRating && hasMeaningfulShap && (
                      <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-center">
                        <div className="flex items-center justify-center gap-2 text-green-700 font-semibold text-sm">
                          <CheckCircle2 className="h-4 w-4" />
                          All top features positively contributing
                        </div>
                        <div className="text-xs text-green-600 mt-1">
                          Strong design signals detected ✓
                        </div>
                      </div>
                    )}

                    {/* Case 2: Low rating + tiny SHAP = Model uncertainty */}
                    {isLowRating && !hasMeaningfulShap && (
                      <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-center">
                        <div className="flex items-center justify-center gap-2 text-yellow-700 font-semibold text-sm">
                          <AlertTriangle className="h-4 w-4" />
                          No strong feature signals
                        </div>
                        <div className="text-xs text-yellow-600 mt-1">
                          Model driven by baseline expectation, not specific UI issues
                        </div>
                      </div>
                    )}

                    {/* Case 3: Medium rating + tiny SHAP = Neutral */}
                    {rating >= 3.0 && rating < 4.0 && !hasMeaningfulShap && (
                      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-center">
                        <div className="flex items-center justify-center gap-2 text-blue-700 font-semibold text-sm">
                          <TrendingUp className="h-4 w-4" />
                          Balanced feature contributions
                        </div>
                        <div className="text-xs text-blue-600 mt-1">
                          No dominant positive or negative signals
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Metadata Insights */}
                {insights.metadataInsights.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold !text-blue-700 uppercase tracking-wide">
                      <Tag className="h-3.5 w-3.5" />
                      Metadata-Based Insights
                    </div>
                    {insights.metadataInsights.map((insight, i) => (
                      <div
                        key={i}
                        className="flex gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg"
                      >
                        <Lightbulb className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
                        <p className="text-sm !text-gray-700 leading-relaxed">{insight}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}