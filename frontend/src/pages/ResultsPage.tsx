import { useEffect, useRef, useState } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import {
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  FileDown,
  Loader2,
  Smartphone,
  Microscope,
  RefreshCw,
  LayoutGrid,
  Sparkles,
  ScanSearch,
} from "lucide-react";
import jsPDF from "jspdf";
import html2canvas from "html2canvas-pro";

import GradCamViewer from "@/components/xai/GradCamViewer";
import ShapChart     from "@/components/xai/ShapChart";

// Add these 2 helpers after your imports, before Types section
const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:3000";

function authHeader(): Record<string, string> {
  const token = localStorage.getItem("access_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ── Types ──────────────────────────────────────────────────────────────────────

interface ElementBreakdown {
  button: number; text: number; input: number; image: number;
  icon: number;   list: number; toolbar: number;
}

interface ShapFactor {
  feature:    string;
  shap_value: number;
  direction:  "positive" | "negative";
}

interface XaiInsights {
  summary: string;
  recommendations: string[];
  metadataInsights: string[];
}
interface MLResult {
  predictedRating:          number;
  quality_label:            string;
  confidence:               number;
  quality_probabilities:    { Bad: number; Medium: number; Good: number };
  n_elements:               number;
  feedback:                 string[];
  image_scores:             number[];
  image_labels:             string[];
  image_confidences:        number[];
  image_n_elements:         number[];
  image_element_breakdowns: ElementBreakdown[];
  annotated_image_urls:     (string | null)[];
  gradcam_urls:             (string | null)[];
  shap_urls:                (string | null)[];
  shap_top_factors:         ShapFactor[][];
  xaiInsights?: XaiInsights | null;
}

interface Screenshot {
  name:              string;
  score:             number | undefined;
  quality_label:     string | undefined;
  confidence:        number | undefined;
  n_elements:        number | undefined;
  annotated_url:     string | null;
  element_breakdown: ElementBreakdown | undefined;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

const LABEL_COLORS: Record<string, string> = {
  Good:   "!text-green-700",
  Medium: "!text-yellow-700",
  Bad:    "!text-red-700",
};
const LABEL_BG: Record<string, string> = {
  Good:   "bg-green-100 border-green-300",
  Medium: "bg-yellow-100 border-yellow-300",
  Bad:    "bg-red-100 border-red-300",
};

function parseFileNames(raw: any): string[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    return raw.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

const LIGHT: React.CSSProperties = { colorScheme: "light", color: "#111827" };

// ─────────────────────────────────────────────────────────────────────────────

export default function ResultsPage() {
  const { runId }  = useParams();
  const location   = useLocation();
  const navigate   = useNavigate();

  const [result, setResult]                       = useState<MLResult | null>(null);
  const [loading, setLoading]                     = useState(true);
  const [error, setError]                         = useState("");
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [pdfGenerating, setPdfGenerating]         = useState(false);
  const [imageLoaded, setImageLoaded]             = useState(false);
  const [pdfMode, setPdfMode]                     = useState(false);

  const pdfRef = useRef<HTMLDivElement>(null);

  const appMetadata         = location.state?.appMetadata || {};
  const fileNames: string[] = parseFileNames(location.state?.fileNames);
  const isFromHistory       = !!location.state?.fromHistory;

  // ── Load result ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (location.state?.mlResult) {
      setResult(location.state.mlResult);
      setLoading(false);
    } else {
      setError("No results found");
      setLoading(false);
    }
  }, [location.state]);

  useEffect(() => {
    setImageLoaded(false);
  }, [currentImageIndex]);

  // ── Auto-trigger PDF if navigated from History with triggerPdf flag ────────
  useEffect(() => {
    if (!loading && result && location.state?.triggerPdf) {
      const timer = setTimeout(() => downloadPdf(), 800);
      return () => clearTimeout(timer);
    }
  }, [loading, result]); // eslint-disable-line react-hooks/exhaustive-deps


  // ── PDF Export ─────────────────────────────────────────────────────────────
 const downloadPdf = async () => {
  const element = pdfRef.current;
  if (!element) return;

  setPdfGenerating(true);
  setPdfMode(true);

  await new Promise((resolve) => setTimeout(resolve, 3000));

  try {
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: "#ffffff",
      logging: false,
      onclone: async (_doc: Document, clonedElement: HTMLElement) => {
        const images = clonedElement.querySelectorAll("img");
        await Promise.all(
          Array.from(images).map(async (img) => {
            const src = img.getAttribute("src");
            if (src && src.startsWith("http")) {
              try {
                const proxyUrl = `http://localhost:3000/predictions/proxy-image?url=${encodeURIComponent(src)}`;
                const res = await fetch(proxyUrl);
                const blob = await res.blob();
                const base64 = await new Promise<string>((resolve) => {
                  const reader = new FileReader();
                  reader.onloadend = () => resolve(reader.result as string);
                  reader.readAsDataURL(blob);
                });
                if (base64) img.src = base64;
              } catch {
                // skip failed image proxy
              }
            }
          })
        );
      },
    });

    const imgData = canvas.toDataURL("image/png");
    const pdf = new jsPDF("p", "mm", "a4");
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    let heightLeft = imgHeight;
    let position = 0;

    pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;

    while (heightLeft > 0) {
      position = heightLeft - imgHeight;
      pdf.addPage();
      pdf.addImage(imgData, "PNG", 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
    }

    const appName = appMetadata.name ?? "ui-report";
    const dateStr = new Date().toISOString().split("T")[0];
    pdf.save(`${appName.toLowerCase().replace(/\s+/g, "-")}-${dateStr}.pdf`);
  } catch (err) {
    console.error("PDF generation failed:", err);
    alert("PDF export failed. Please try again.");
  } finally {
    setPdfMode(false);
    setPdfGenerating(false);
  }
};
// ── Fetch & Cache XAI Insights (ONLY calls Groq once!) ───────────────────────
const fetchAndCacheXaiInsights = async () => {
  if (!result) return;
  if (isFromHistory) return;                    // Skip on history pages
  if (result.xaiInsights) return;               // Skip if already cached
  if (!result.shap_top_factors?.length) return; // Skip if no SHAP data

  try {
    const res = await fetch(`${API_BASE}/predictions/xai-insights`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeader(),
      },
      body: JSON.stringify({
        predictedRating: result.predictedRating,
        qualityLabel: result.quality_label,
        shapTopFactors: result.shap_top_factors,
        appMetadata,
      }),
    });

    if (!res.ok) return;

    const insights = await res.json();

    // Cache in local state
    const updatedMlResult: MLResult = {
      ...result,
      xaiInsights: insights,
    };
    setResult(updatedMlResult);

    // Save back to backend so History pages get it too
    const metadataId = location.state?.metadataId;
    if (metadataId) {
      await fetch(`${API_BASE}/predictions/metadata/${metadataId}/result`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeader(),
        },
        body: JSON.stringify({
          rating: updatedMlResult.predictedRating,
          label: updatedMlResult.quality_label,
          confidence: updatedMlResult.confidence,
          screenshotCount: fileNames.length,
          mlResult: updatedMlResult,
          fileNames,
        }),
      });
    }
  } catch (err) {
    console.error('XAI insights fetch failed', err);
  }
};
  // ── Derived state ──────────────────────────────────────────────────────────
  const screenshots: Screenshot[] = fileNames.map((fileName, idx) => ({
    name:              fileName,
    score:             result?.image_scores?.[idx],
    quality_label:     result?.image_labels?.[idx],
    confidence:        result?.image_confidences?.[idx],
    n_elements:        result?.image_n_elements?.[idx],
    annotated_url:     result?.annotated_image_urls?.[idx] ?? null,
    element_breakdown: result?.image_element_breakdowns?.[idx],
  }));

  const hasMultipleImages = screenshots.length > 1;
  const currentScreenshot = screenshots[currentImageIndex] || ({} as Screenshot);

  const displayConfidence = currentScreenshot.confidence !== undefined
    ? Math.round(currentScreenshot.confidence * 100) + "%" : "0%";
  const displayScore    = currentScreenshot.score !== undefined
    ? currentScreenshot.score.toFixed(2) : "N/A";
  const displayLabel    = currentScreenshot.quality_label || "N/A";
  const displayElements = currentScreenshot.n_elements ?? 0;

  const overallLabelColor = LABEL_COLORS[result?.quality_label ?? ""] || "!text-gray-700";
  const overallLabelBg    = LABEL_BG[result?.quality_label    ?? ""] || "bg-gray-100 border-gray-300";

  const gradcamUrls:    (string | null)[] = result?.gradcam_urls     ?? [];
  const shapUrls:       (string | null)[] = result?.shap_urls        ?? [];
  const shapTopFactors: ShapFactor[][]    = result?.shap_top_factors ?? [];

  const hasXai = gradcamUrls.some((u) => u !== null) ||
                 shapUrls.some((u) => u !== null);

  // ── Loading ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4" style={LIGHT}>
        <div className="text-lg !text-gray-900">Loading results...</div>
        <Loader2 className="w-10 h-10 text-blue-500 animate-spin" />
      </div>
    );
  }

  // ── Error ──────────────────────────────────────────────────────────────────
  if (error || !result) {
    return (
      <div className="text-center py-20" style={LIGHT}>
        <h2 className="text-2xl font-bold !text-red-600 mb-4">No Results Found</h2>
        <p className="!text-gray-700">No prediction data available. Try a new prediction.</p>
        <div className="mt-6">
          <Button
            onClick={() => navigate("/dashboard")}
            variant="outline"
            className="gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            New Prediction
          </Button>
        </div>
      </div>
    );
  }

  // ── Tab section content ────────────────────────────────────────────────────
const OverviewContent = (
  <div className="space-y-4">
    <div className="text-lg !text-gray-900">
      <strong>{appMetadata.name || runId}</strong> scores{" "}
      <strong>{result.predictedRating?.toFixed(2) ?? "N/A"}/5</strong>
    </div>
    <p className="!text-gray-600">
      Quality:{" "}
      <strong className={overallLabelColor}>{result.quality_label}</strong>{" "}
      | Analyzed {screenshots.length} screenshot{screenshots.length !== 1 ? "s" : ""}
    </p>
    {appMetadata.name && (
      <div className="mt-4 p-4 bg-white border border-gray-200 rounded-lg shadow-sm">
        <h3 className="font-semibold !text-gray-800 mb-3">App Information</h3>
        <div className="grid grid-cols-2 gap-3 text-sm">
          {appMetadata.category && (
            <div>
              <span className="!text-gray-500">Category:</span>{" "}
              <span className="font-semibold !text-gray-900">{appMetadata.category}</span>
            </div>
          )}
          {appMetadata.type && (
            <div>
              <span className="!text-gray-500">Type:</span>{" "}
              <span className="font-semibold !text-gray-900">{appMetadata.type}</span>
            </div>
          )}
          {appMetadata.contentRating && (
            <div>
              <span className="!text-gray-500">Content Rating:</span>{" "}
              <span className="font-semibold !text-gray-900">{appMetadata.contentRating}</span>
            </div>
          )}
          {appMetadata.sizeMb && (
            <div>
              <span className="!text-gray-500">Size:</span>{" "}
              <span className="font-semibold !text-gray-900">{appMetadata.sizeMb} MB</span>
            </div>
          )}
          {appMetadata.installs && (
            <div>
              <span className="!text-gray-500">Installs:</span>{" "}
              <span className="font-semibold !text-gray-900">{appMetadata.installs}</span>
            </div>
          )}
          {appMetadata.price && appMetadata.type === "Paid" && (
            <div>
              <span className="!text-gray-500">Price:</span>{" "}
              <span className="font-semibold !text-gray-900">${appMetadata.price}</span>
            </div>
          )}
        </div>
        {appMetadata.shortDesc && (
          <div className="mt-3 pt-3 border-t border-gray-100">
            <span className="!text-gray-500 text-sm">Description:</span>{" "}
            <span className="text-sm !text-gray-900">{appMetadata.shortDesc}</span>
          </div>
        )}
      </div>
    )}
  </div>
);

  const YoloBreakdownContent = (
    <div className="space-y-4">
      <p className="text-sm !text-gray-500">UI element counts detected by YOLO per screenshot</p>
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="w-full text-sm border-collapse bg-white">
          <thead>
            <tr className="bg-gray-100 border-b border-gray-200">
              <th className="text-left p-3 font-semibold !text-gray-700">Screenshot</th>
              {["Button","Text","Input","Image","Icon","List","Toolbar","Total"].map((h) => (
                <th key={h} className="text-center p-3 font-semibold !text-gray-700">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {screenshots.map((s, idx) => (
              <tr
                key={idx}
                onClick={() => !pdfMode && setCurrentImageIndex(idx)}
                className={`border-t border-gray-100 transition-colors ${
                  !pdfMode ? "cursor-pointer" : ""
                } ${currentImageIndex === idx && !pdfMode ? "bg-blue-50" : "bg-white hover:bg-gray-50"}`}
              >
                <td className="p-3 font-medium !text-gray-800 max-w-[140px] truncate">{s.name}</td>
                {s.element_breakdown ? (
                  <>
                    <td className="p-3 text-center !text-gray-800">{s.element_breakdown.button}</td>
                    <td className="p-3 text-center !text-gray-800">{s.element_breakdown.text}</td>
                    <td className="p-3 text-center !text-gray-800">{s.element_breakdown.input}</td>
                    <td className="p-3 text-center !text-gray-800">{s.element_breakdown.image}</td>
                    <td className="p-3 text-center !text-gray-800">{s.element_breakdown.icon}</td>
                    <td className="p-3 text-center !text-gray-800">{s.element_breakdown.list}</td>
                    <td className="p-3 text-center !text-gray-800">{s.element_breakdown.toolbar}</td>
                    <td className="p-3 text-center font-bold !text-blue-700">{s.n_elements ?? 0}</td>
                  </>
                ) : (
                  <td colSpan={8} className="p-3 text-center !text-gray-400">No breakdown available</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const DistributionContent = (
    <div className="space-y-4">
      {([
        { label: "Bad Quality",    key: "Bad"    as const, barColor: "bg-red-500",    textColor: "!text-red-600"    },
        { label: "Medium Quality", key: "Medium" as const, barColor: "bg-yellow-500", textColor: "!text-yellow-600" },
        { label: "Good Quality",   key: "Good"   as const, barColor: "bg-green-500",  textColor: "!text-green-600"  },
      ]).map(({ label, key, barColor, textColor }) => {
        const pct = (result.quality_probabilities?.[key] || 0) * 100;
        return (
          <div key={key}>
            <div className="flex justify-between mb-2">
              <span className="font-medium !text-gray-800">{label}</span>
              <span className={`font-bold ${textColor}`}>{pct.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className={`${barColor} h-3 rounded-full transition-all duration-500`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );

  const XaiContent = (
    <>
      {!hasXai ? (
        <div className="text-center py-12">
          <ScanSearch className="h-12 w-12 mx-auto mb-4 text-gray-300" />
          <p className="text-lg font-medium !text-gray-500">XAI data not available</p>
          <p className="text-sm mt-2 !text-gray-400">
            Grad-CAM and SHAP may have failed silently - check Flask logs for details.
          </p>
        </div>
      ) : (
        <div style={LIGHT} className="space-y-6">
          {!pdfMode && screenshots.length > 1 && (
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <span className="text-sm font-medium !text-gray-700">
                Viewing XAI for:{" "}
                <strong className="!text-gray-900">{fileNames[currentImageIndex]}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentImageIndex((p) => Math.max(0, p - 1))}
                  disabled={currentImageIndex === 0}
                  className="p-1.5 rounded-full bg-white border !text-gray-700 hover:bg-gray-100 disabled:opacity-30"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-sm !text-gray-600">
                  {currentImageIndex + 1} / {screenshots.length}
                </span>
                <button
                  onClick={() => setCurrentImageIndex((p) => Math.min(screenshots.length - 1, p + 1))}
                  disabled={currentImageIndex === screenshots.length - 1}
                  className="p-1.5 rounded-full bg-white border !text-gray-700 hover:bg-gray-100 disabled:opacity-30"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
          <GradCamViewer
            gradcamUrls={gradcamUrls}
            annotatedUrls={result.annotated_image_urls ?? []}
            fileNames={fileNames}
            currentIndex={currentImageIndex}
            onIndexChange={setCurrentImageIndex}
          />
          <ShapChart
            shapUrls={shapUrls}
            shapTopFactors={shapTopFactors}
            fileNames={fileNames}
            currentIndex={currentImageIndex}
            appMetadata={appMetadata}
            qualityLabel={result.quality_label}
            rating={result.predictedRating}
          />
          {/* ── AI Insights (NEW) ── */}
{result.xaiInsights && (
  <div className="space-y-4 p-6 bg-gradient-to-br from-purple-50/50 to-pink-50/50 rounded-2xl border border-purple-200/50">
    <div className="flex items-center gap-3">
      <Sparkles className="h-6 w-6 text-purple-500" />
      <h3 className="text-xl font-bold !text-purple-900">🤖 AI Analysis</h3>
    </div>
    
    {/* Summary */}
    <div className="p-4 bg-white/80 backdrop-blur-sm rounded-xl border border-purple-100 shadow-sm">
      <h4 className="font-semibold !text-gray-800 mb-2">Key Takeaways</h4>
      <p className="text-sm !text-gray-700 leading-relaxed">
        {result.xaiInsights.summary}
      </p>
    </div>
    
    {/* Recommendations */}
    {result.xaiInsights.recommendations.length > 0 && (
      <div>
        <h4 className="font-semibold !text-gray-800 mb-3">Fix Priority</h4>
        <div className="space-y-2">
          {result.xaiInsights.recommendations.map((rec, i) => (
            <div key={i} className="flex items-start gap-3 p-3 bg-white/80 backdrop-blur-sm rounded-lg border border-purple-100 hover:shadow-md transition-all">
              <div className="flex-shrink-0 w-6 h-6 mt-0.5 bg-gradient-to-r from-purple-500 to-pink-500 rounded-full flex items-center justify-center">
                <span className="text-xs font-bold !text-white">{i + 1}</span>
              </div>
              <p className="text-sm !text-gray-700">{rec}</p>
            </div>
          ))}
        </div>
      </div>
    )}
    
    {/* Metadata Insights */}
    {result.xaiInsights.metadataInsights.length > 0 && (
      <div>
        <h4 className="font-semibold !text-gray-800 mb-3">App Context</h4>
        <div className="grid md:grid-cols-2 gap-3">
          {result.xaiInsights.metadataInsights.map((insight, i) => (
            <div key={i} className="p-3 bg-white/80 backdrop-blur-sm rounded-lg border border-purple-100">
              <p className="text-sm !text-gray-700">{insight}</p>
            </div>
          ))}
        </div>
      </div>
    )}
  </div>
)}
        </div>
      )}
    </>
  );

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="grid gap-6 max-w-6xl mx-auto p-4" style={LIGHT}>

      {/* ── Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl">
        <div>
          <h1 className="text-2xl font-bold !text-gray-900">
            Results: {appMetadata.name || runId}
          </h1>
          <p className="text-sm !text-gray-600 flex items-center gap-1.5 mt-1">
            Analyzed {screenshots.length} screenshot{screenshots.length !== 1 ? "s" : ""}
            {hasXai && (
              <span className="inline-flex items-center gap-1 ml-1 !text-purple-600 font-medium">
                <Sparkles className="h-3.5 w-3.5" />
                XAI Enabled
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isFromHistory && (
            <Button
              onClick={() => navigate("/dashboard/history")}
              className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 !text-white shadow-lg hover:shadow-xl transition-all duration-200 border-0"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to History
            </Button>
          )}
          <Button
            onClick={downloadPdf}
            disabled={pdfGenerating}
            className="gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 !text-white"
          >
            {pdfGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating...
              </>
            ) : (
              <>
                <FileDown className="h-4 w-4" />
                Export PDF
              </>
            )}
          </Button>
        </div>
      </div>

      {/* ── PDF capture area ── */}
      <div ref={pdfRef} className="grid gap-6 bg-white" style={LIGHT}>

        {/* ── Image Gallery ── */}
        {screenshots.length > 0 && (
          <Card className="bg-white border-gray-200">
            <CardHeader>
              <CardTitle className="!text-gray-900">UI Screenshots Analysis</CardTitle>
              <p className="text-sm !text-gray-500">
                YOLO-annotated screenshots with individual quality scores
              </p>
            </CardHeader>
            <CardContent className="space-y-4">

              {/* Image Viewer */}
              <div className="relative bg-gray-900 rounded-lg overflow-hidden">
                <div className="flex items-center justify-center w-full bg-gray-900" style={{ minHeight: "500px" }}>
                  {currentScreenshot.annotated_url ? (
                    <>
                      {!imageLoaded && (
                        <div className="absolute inset-0 flex items-center justify-center bg-gray-900 z-10">
                          <Loader2 className="w-10 h-10 text-blue-400 animate-spin" />
                        </div>
                      )}
                      <img
                        key={currentScreenshot.annotated_url}
                        src={currentScreenshot.annotated_url}
                        alt={`Annotated screenshot ${currentImageIndex + 1}`}
                        className="max-h-[700px] max-w-full object-contain"
                        onLoad={() => setImageLoaded(true)}
                        onError={(e) => {
                          setImageLoaded(true);
                          (e.target as HTMLImageElement).style.display = "none";
                        }}
                      />
                    </>
                  ) : (
                    <div className="text-center p-8">
                      <Smartphone className="w-16 h-16 mx-auto mb-4 text-gray-500" />
                      <p className="text-xl font-semibold !text-gray-300 mb-2">
                        {currentScreenshot.name}
                      </p>
                      <p className="text-sm !text-gray-500">
                        Screenshot {currentImageIndex + 1} of {screenshots.length}
                      </p>
                      <p className="text-xs !text-gray-600 mt-2">
                        {isFromHistory
                          ? "Image expired - scores below are still accurate"
                          : "Annotated image not available"}
                      </p>
                    </div>
                  )}
                </div>

                {hasMultipleImages && (
                  <>
                    <button
                      onClick={() => setCurrentImageIndex((p) => Math.max(0, p - 1))}
                      disabled={currentImageIndex === 0}
                      className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 !text-white p-3 rounded-full disabled:opacity-30 disabled:cursor-not-allowed transition-all z-20"
                    >
                      <ChevronLeft className="w-6 h-6" />
                    </button>
                    <button
                      onClick={() => setCurrentImageIndex((p) => Math.min(screenshots.length - 1, p + 1))}
                      disabled={currentImageIndex === screenshots.length - 1}
                      className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 !text-white p-3 rounded-full disabled:opacity-30 disabled:cursor-not-allowed transition-all z-20"
                    >
                      <ChevronRight className="w-6 h-6" />
                    </button>
                  </>
                )}

                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/70 !text-white px-4 py-2 rounded-full text-sm font-medium z-20">
                  {currentImageIndex + 1} / {screenshots.length}
                </div>
                <div className={`absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-bold border z-20 ${LABEL_BG[displayLabel] || "bg-gray-100 border-gray-300"} ${LABEL_COLORS[displayLabel] || "!text-gray-700"}`}>
                  {displayLabel}
                </div>
              </div>

              {/* Per-Image Score Cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card className="bg-gradient-to-br from-purple-50 to-pink-50 border-purple-200">
                  <CardContent className="pt-6">
                    <div className="text-sm !text-purple-700 font-medium mb-1">
                      Screenshot {currentImageIndex + 1} Score
                    </div>
                    <div className="text-3xl font-black !text-purple-900">{displayScore} / 5.0</div>
                  </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-blue-50 to-cyan-50 border-blue-200">
                  <CardContent className="pt-6">
                    <div className="text-sm !text-blue-700 font-medium mb-1">Quality Label</div>
                    <div className={`text-2xl font-bold ${LABEL_COLORS[displayLabel] || "!text-blue-900"}`}>
                      {displayLabel}
                    </div>
                  </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-orange-50 to-red-50 border-orange-200">
                  <CardContent className="pt-6">
                    <div className="text-sm !text-orange-700 font-medium mb-1">Confidence</div>
                    <div className="text-2xl font-bold !text-orange-900">{displayConfidence}</div>
                  </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-green-50 to-emerald-50 border-green-200">
                  <CardContent className="pt-6">
                    <div className="text-sm !text-green-700 font-medium mb-1">UI Elements</div>
                    <div className="text-2xl font-bold !text-green-900">{displayElements}</div>
                  </CardContent>
                </Card>
              </div>

              {/* Element Breakdown */}
              {currentScreenshot.element_breakdown && (
                <div className="p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center gap-2 text-sm font-semibold !text-gray-700 mb-3">
                    <Microscope className="h-4 w-4" />
                    Detected Element Breakdown
                  </div>
                  <div className="grid grid-cols-4 md:grid-cols-7 gap-2">
                    {Object.entries(currentScreenshot.element_breakdown).map(([cls, count]) => (
                      <div key={cls} className="text-center p-2 bg-white rounded-lg border border-gray-200 shadow-sm">
                        <div className="text-xl font-bold !text-gray-800">{count}</div>
                        <div className="text-xs !text-gray-500 capitalize mt-1">{cls}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Thumbnail Strip */}
              {screenshots.length > 1 && (
                <div className="grid grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                  {screenshots.map((screenshot, idx) => (
                    <button
                      key={idx}
                      onClick={() => setCurrentImageIndex(idx)}
                      className={`relative aspect-[9/16] rounded-lg overflow-hidden border-2 transition-all ${
                        currentImageIndex === idx
                          ? "border-blue-500 ring-2 ring-blue-300"
                          : "border-gray-300 hover:border-blue-400"
                      }`}
                    >
                      {screenshot.annotated_url ? (
                        <img
                          src={screenshot.annotated_url}
                          alt={`Thumbnail ${idx + 1}`}
                          className="w-full h-full object-cover"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-gray-200 to-gray-300 flex items-center justify-center">
                          <Smartphone className="w-6 h-6 text-gray-400" />
                        </div>
                      )}
                      {screenshot.score !== undefined && (
                        <div className="absolute bottom-0 left-0 right-0 bg-black/70 !text-white text-xs py-1 text-center font-medium">
                          {screenshot.score.toFixed(1)}
                        </div>
                      )}
                      <div className={`absolute top-1 right-1 w-2 h-2 rounded-full ${
                        screenshot.quality_label === "Good"   ? "bg-green-400" :
                        screenshot.quality_label === "Medium" ? "bg-yellow-400" : "bg-red-400"
                      }`} />
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* ── Overall Rating ── */}
        <Card className="bg-gradient-to-br from-green-50 to-emerald-50 border-emerald-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-3 !text-gray-900">
              Overall App Rating
              <span className={`text-sm font-semibold px-3 py-1 rounded-full border ${overallLabelBg} ${overallLabelColor}`}>
                {result.quality_label}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="text-center">
              <div className="text-4xl font-black !text-emerald-800">
                {result.predictedRating?.toFixed(2) ?? "N/A"}
                <span className="text-xl font-normal !text-emerald-600"> / 5.0</span>
              </div>
              <div className="text-sm !text-emerald-700 font-medium mt-1">Overall Rating</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold !text-blue-600">
                {result.confidence ? Math.round(result.confidence * 100) + "%" : "N/A"}
              </div>
              <div className="text-sm !text-blue-700 font-medium mt-1">Overall Confidence</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold !text-purple-600">{result.n_elements || 0}</div>
              <div className="text-sm !text-purple-700 font-medium mt-1">Avg UI Elements</div>
            </div>
          </CardContent>
        </Card>

        {/* ── Detailed Analysis ── */}
        <Card className="bg-white border-gray-200">
          <CardHeader>
            <CardTitle className="!text-gray-900">Detailed Analysis</CardTitle>
          </CardHeader>
          <CardContent>

            {pdfMode ? (
              // PDF MODE - all sections stacked vertically
              <div className="space-y-10">
                <div>
                  <h3 className="font-bold text-base !text-gray-900 border-b border-gray-200 pb-2 mb-4">
                    Overview
                  </h3>
                  {OverviewContent}
                </div>
                <div>
                  <h3 className="font-bold text-base !text-gray-900 border-b border-gray-200 pb-2 mb-4">
                    YOLO Breakdown
                  </h3>
                  {YoloBreakdownContent}
                </div>
                <div>
                  <h3 className="font-bold text-base !text-gray-900 border-b border-gray-200 pb-2 mb-4">
                    Rating Distribution
                  </h3>
                  {DistributionContent}
                </div>
                {hasXai && (
                  <div>
                    <h3 className="font-bold text-base !text-gray-900 border-b border-gray-200 pb-2 mb-4">
                      XAI Analysis
                    </h3>
                    {XaiContent}
                  </div>
                )}
              </div>
            ) : (
              // NORMAL MODE - tabbed UI
              <Tabs defaultValue="overview">
                <TabsList className="grid w-full grid-cols-4 bg-gray-100">
                  <TabsTrigger
                    value="overview"
                    className="!text-gray-700 data-[state=active]:bg-white data-[state=active]:!text-gray-900 data-[state=active]:shadow-sm"
                  >
                    Overview
                  </TabsTrigger>
                  <TabsTrigger
                    value="breakdown"
                    className="!text-gray-700 data-[state=active]:bg-white data-[state=active]:!text-gray-900 data-[state=active]:shadow-sm"
                  >
                    YOLO Breakdown
                  </TabsTrigger>
                  <TabsTrigger
                    value="probabilities"
                    className="!text-gray-700 data-[state=active]:bg-white data-[state=active]:!text-gray-900 data-[state=active]:shadow-sm"
                  >
                    Distribution
                  </TabsTrigger>
                  <TabsTrigger
                    value="xai"
                    className="relative !text-gray-700 data-[state=active]:bg-white data-[state=active]:!text-gray-900 data-[state=active]:shadow-sm"
                  >
                    <span className="flex items-center gap-1.5">
                      <ScanSearch className="h-3.5 w-3.5" />
                      XAI
                    </span>
                    {hasXai && (
                      <span className="absolute -top-1 -right-1 w-2 h-2 bg-purple-500 rounded-full" />
                    )}
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="overview"      className="mt-6">{OverviewContent}</TabsContent>
                <TabsContent value="breakdown"     className="mt-6">{YoloBreakdownContent}</TabsContent>
                <TabsContent value="probabilities" className="mt-6">{DistributionContent}</TabsContent>
                <TabsContent value="xai"           className="mt-6">{XaiContent}</TabsContent>
              </Tabs>
            )}

          </CardContent>
        </Card>

      </div>
    </div>
  );
}