import { useEffect, useState } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default function ResultsPage() {
  const { runId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  useEffect(() => {
    console.log("📦 Location state:", location.state);

    if (location.state?.mlResult) {
      setResult(location.state.mlResult);
      setLoading(false);
    } else {
      console.error("❌ No ML result in state");
      setError("No results found");
      setLoading(false);
    }
  }, [location.state]);

  const downloadPdf = () => {
    alert("PDF export coming in v2! 📊");
  };

  const appMetadata = location.state?.appMetadata || {};
  const fileNames = location.state?.fileNames || [];
  const imagePreviewUrls = location.state?.imagePreviewUrls || []; // ✅ GET IMAGE URLS

  // Build screenshots array from ML data + IMAGE URLS
  const screenshots = fileNames.map((fileName: string, idx: number) => ({
    name: fileName,
    score: result?.image_scores?.[idx],
    quality_label: result?.image_labels?.[idx],
    confidence: result?.image_confidences?.[idx],
    n_elements: result?.image_n_elements?.[idx],
    url: imagePreviewUrls[idx] || null, // ✅ USE PREVIEW URL
  }));

  const hasMultipleImages = screenshots.length > 1;

  const nextImage = () => {
    setCurrentImageIndex((prev) =>
      prev < screenshots.length - 1 ? prev + 1 : prev
    );
  };

  const previousImage = () => {
    setCurrentImageIndex((prev) => (prev > 0 ? prev - 1 : prev));
  };

  const currentScreenshot = screenshots[currentImageIndex] || {};

  // Extract per-image details from current screenshot
  const displayConfidence =
    currentScreenshot.confidence !== undefined
      ? Math.round(currentScreenshot.confidence * 100) + "%"
      : "0%";

  const displayScore =
    currentScreenshot.score !== undefined
      ? currentScreenshot.score.toFixed(2)
      : "N/A";

  const displayLabel = currentScreenshot.quality_label || "N/A";

  const displayElements =
    currentScreenshot.n_elements !== undefined ? currentScreenshot.n_elements : 0;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <div className="text-lg">Loading results...</div>
        <div className="w-16 h-16 border-4 border-blue-200 border-t-blue-500 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="text-center py-20">
        <h2 className="text-2xl font-bold text-red-600 mb-4">No Results Found</h2>
        <p>No prediction data available. Try new prediction.</p>
        <div className="mt-4">
          <Button
            onClick={() => navigate("/dashboard")}
            variant="outline"
          >
            🔁 New Prediction
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 max-w-6xl mx-auto p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Results: {appMetadata.name || runId}
          </h1>
          <p className="text-sm text-gray-600">
            Analyzing {screenshots.length} screenshot
            {screenshots.length !== 1 ? "s" : ""}
          </p>
        </div>
        <Button
          onClick={downloadPdf}
          className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700"
        >
          📄 Export PDF
        </Button>
      </div>

      {/* Image Gallery with Individual Scores */}
      {screenshots.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>UI Screenshots Analysis</CardTitle>
            <p className="text-sm text-muted-foreground">
              Individual quality scores for each uploaded image
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Image Viewer */}
            <div className="relative bg-gray-100 rounded-lg overflow-hidden">
              <div className="aspect-video flex items-center justify-center">
                {currentScreenshot.url ? (
                  <img
                    src={currentScreenshot.url}
                    alt={`Screenshot ${currentImageIndex + 1}`}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="text-gray-400 text-center p-8">
                    <div className="text-6xl mb-4">📱</div>
                    <p className="text-xl font-semibold text-gray-700 mb-2">
                      {currentScreenshot.name}
                    </p>
                    <p className="text-sm text-gray-500">
                      Screenshot {currentImageIndex + 1} of {screenshots.length}
                    </p>
                    <p className="text-xs text-gray-400 mt-4">
                      Image preview not available
                    </p>
                  </div>
                )}
              </div>

              {/* Navigation Arrows */}
              {hasMultipleImages && (
                <>
                  <button
                    onClick={previousImage}
                    disabled={currentImageIndex === 0}
                    className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-3 rounded-full disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </button>
                  <button
                    onClick={nextImage}
                    disabled={currentImageIndex === screenshots.length - 1}
                    className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-white p-3 rounded-full disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                  >
                    <ChevronRight className="w-6 h-6" />
                  </button>
                </>
              )}

              {/* Image Counter */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/70 text-white px-4 py-2 rounded-full text-sm font-medium">
                {currentImageIndex + 1} / {screenshots.length}
              </div>
            </div>

            {/* Current Image Details */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="bg-gradient-to-br from-purple-50 to-pink-50 border-purple-200">
                <CardContent className="pt-6">
                  <div className="text-sm text-purple-700 font-medium mb-1">
                    Screenshot {currentImageIndex + 1} Quality Score
                  </div>
                  <div className="text-3xl font-black text-purple-900">
                    {displayScore} / 5.0
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gradient-to-br from-blue-50 to-cyan-50 border-blue-200">
                <CardContent className="pt-6">
                  <div className="text-sm text-blue-700 font-medium mb-1">
                    Quality Label
                  </div>
                  <div className="text-2xl font-bold text-blue-900">
                    {displayLabel}
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gradient-to-br from-orange-50 to-red-50 border-orange-200">
                <CardContent className="pt-6">
                  <div className="text-sm text-orange-700 font-medium mb-1">
                    Confidence
                  </div>
                  <div className="text-2xl font-bold text-orange-900">
                    {displayConfidence}
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gradient-to-br from-green-50 to-emerald-50 border-green-200">
                <CardContent className="pt-6">
                  <div className="text-sm text-green-700 font-medium mb-1">
                    UI Elements
                  </div>
                  <div className="text-2xl font-bold text-green-900">
                    {displayElements}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Thumbnail Navigation */}
            {screenshots.length > 1 && (
              <div className="grid grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
                {screenshots.map((screenshot: any, idx: number) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentImageIndex(idx)}
                    className={`relative aspect-video rounded-lg overflow-hidden border-2 transition-all ${
                      currentImageIndex === idx
                        ? "border-blue-500 ring-2 ring-blue-300"
                        : "border-gray-300 hover:border-blue-400"
                    }`}
                  >
                    {screenshot.url ? (
                      <img
                        src={screenshot.url}
                        alt={`Thumbnail ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-gray-200 to-gray-300 flex items-center justify-center">
                        <span className="text-2xl">📱</span>
                      </div>
                    )}
                    {screenshot.score && (
                      <div className="absolute bottom-0 left-0 right-0 bg-black/70 text-white text-xs py-1 text-center">
                        {screenshot.score.toFixed(1)}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Overall Rating Card */}
      <Card className="bg-gradient-to-br from-green-50 to-emerald-50 border-emerald-200">
        <CardHeader>
          <CardTitle>Overall App Rating</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="text-center">
            <div className="text-4xl font-black text-emerald-800">
              {result.predictedRating?.toFixed(2) ?? "N/A"}
            </div>
            <div className="text-sm text-emerald-700 font-medium">
              Overall Rating
            </div>
          </div>

          <div className="text-center">
            <div className="text-3xl font-bold text-blue-600">
              {result.confidence
                ? Math.round(result.confidence * 100) + "%"
                : "N/A"}
            </div>
            <div className="text-sm text-blue-700 font-medium">
              Overall Confidence
            </div>
          </div>

          <div className="text-center">
            <div className="text-3xl font-bold text-purple-600">
              {result.n_elements || 0}
            </div>
            <div className="text-sm text-purple-700 font-medium">
              Avg UI Elements
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Detailed Analysis Tabs */}
      <Card>
        <CardHeader>
          <CardTitle>Detailed Analysis</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="overview">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="probabilities">Quality Distribution</TabsTrigger>
              <TabsTrigger value="tips">Recommendations</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="mt-6 space-y-4">
              <div className="text-lg">
                <strong>"{appMetadata.name || runId}"</strong> scores{" "}
                <strong>{result.predictedRating?.toFixed(2) ?? "N/A"}/5</strong>
              </div>
              <p className="text-muted-foreground">
                Quality: <strong>{result.quality_label}</strong> | Analyzed{" "}
                {screenshots.length} screenshot
                {screenshots.length !== 1 ? "s" : ""}
              </p>

              {/* App Metadata */}
              {appMetadata.name && (
                <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                  <h3 className="font-semibold mb-3">App Information</h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <span className="text-gray-600">Category:</span>{" "}
                      <span className="font-medium">{appMetadata.category}</span>
                    </div>
                    <div>
                      <span className="text-gray-600">Type:</span>{" "}
                      <span className="font-medium">{appMetadata.type}</span>
                    </div>
                    <div>
                      <span className="text-gray-600">Content Rating:</span>{" "}
                      <span className="font-medium">
                        {appMetadata.contentRating}
                      </span>
                    </div>
                    {appMetadata.sizeMb && (
                      <div>
                        <span className="text-gray-600">Size:</span>{" "}
                        <span className="font-medium">{appMetadata.sizeMb} MB</span>
                      </div>
                    )}
                  </div>
                  {appMetadata.shortDesc && (
                    <div className="mt-3">
                      <span className="text-gray-600">Description:</span>{" "}
                      <span className="text-sm">{appMetadata.shortDesc}</span>
                    </div>
                  )}
                </div>
              )}
            </TabsContent>

            <TabsContent value="probabilities" className="mt-6 space-y-4">
              <div>
                <div className="flex justify-between mb-2">
                  <span className="font-medium">Bad Quality</span>
                  <span className="font-bold text-red-600">
                    {(
                      (result.quality_probabilities?.Bad || 0) * 100
                    ).toFixed(1)}
                    %
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-red-500 h-3 rounded-full transition-all"
                    style={{
                      width: `${
                        (result.quality_probabilities?.Bad || 0) * 100
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-2">
                  <span className="font-medium">Medium Quality</span>
                  <span className="font-bold text-yellow-600">
                    {(
                      (result.quality_probabilities?.Medium || 0) * 100
                    ).toFixed(1)}
                    %
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-yellow-500 h-3 rounded-full transition-all"
                    style={{
                      width: `${
                        (result.quality_probabilities?.Medium || 0) * 100
                      }%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-2">
                  <span className="font-medium">Good Quality</span>
                  <span className="font-bold text-green-600">
                    {(
                      (result.quality_probabilities?.Good || 0) * 100
                    ).toFixed(1)}
                    %
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-green-500 h-3 rounded-full transition-all"
                    style={{
                      width: `${
                        (result.quality_probabilities?.Good || 0) * 100
                      }%`,
                    }}
                  />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="tips" className="mt-6 space-y-3">
              {(result.feedback || []).length > 0 ? (
                (result.feedback || []).map((tip: string, i: number) => (
                  <div
                    key={i}
                    className="p-4 border-l-4 border-blue-500 bg-blue-50 rounded-r-lg"
                  >
                    <div className="font-medium">💡 {tip}</div>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground">
                  No specific recommendations available.
                </p>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
