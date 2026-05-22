import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Flame, BoxSelect, Thermometer } from "lucide-react";

interface GradCamViewerProps {
  gradcamUrls:   (string | null)[];
  annotatedUrls: (string | null)[];
  fileNames:     string[];
  currentIndex:  number;
  onIndexChange: (idx: number) => void;
}

type ViewMode = "gradcam" | "annotated";

const LIGHT: React.CSSProperties = { colorScheme: "light", color: "#111827" };

export default function GradCamViewer({
  gradcamUrls,
  annotatedUrls,
  fileNames,
  currentIndex,
  onIndexChange,
}: GradCamViewerProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("gradcam");

  const currentGradCam   = gradcamUrls[currentIndex]   ?? null;
  const currentAnnotated = annotatedUrls[currentIndex] ?? null;
  const currentUrl       = viewMode === "gradcam" ? currentGradCam : currentAnnotated;
  const currentName      = fileNames[currentIndex] ?? `Screenshot ${currentIndex + 1}`;

  const hasGradCam   = gradcamUrls.some((u) => u !== null);
  const hasAnnotated = annotatedUrls.some((u) => u !== null);

  return (
    <Card className="border-purple-200 bg-white" style={LIGHT}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base flex items-center gap-2 !text-gray-900">
            <Flame className="h-4 w-4 text-orange-500" />
            Grad-CAM Heatmap
            <span className="text-xs font-normal !text-gray-500">
              - red regions most influenced the prediction
            </span>
          </CardTitle>

          {/* ── View Mode Toggle ── */}
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={viewMode === "gradcam" ? "default" : "outline"}
              onClick={() => setViewMode("gradcam")}
              disabled={!hasGradCam}
              className={`text-xs gap-1.5 ${
                viewMode === "gradcam"
                  ? "!bg-purple-600 hover:!bg-purple-700 !text-white !border-0"
                  : "!bg-white hover:!bg-gray-100 !text-gray-700 hover:!text-gray-900 !border-gray-300"
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              Heatmap
            </Button>
            <Button
              size="sm"
              variant={viewMode === "annotated" ? "default" : "outline"}
              onClick={() => setViewMode("annotated")}
              disabled={!hasAnnotated}
              className={`text-xs gap-1.5 ${
                viewMode === "annotated"
                  ? "!bg-blue-600 hover:!bg-blue-700 !text-white !border-0"
                  : "!bg-white hover:!bg-gray-100 !text-gray-700 hover:!text-gray-900 !border-gray-300"
              }`}
            >
              <BoxSelect className="h-3.5 w-3.5" />
              YOLO Boxes
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">

        {/* ── Main Image ── */}
        <div
          className={`relative rounded-lg overflow-hidden flex items-center justify-center min-h-[350px] max-h-[600px] ${
            currentUrl
              ? "bg-gray-900"
              : "bg-gray-100 border border-gray-200"
          }`}
        >
          {currentUrl ? (
            <img
              key={currentUrl}
              src={currentUrl}
              alt={
                viewMode === "gradcam"
                  ? `Grad-CAM heatmap ${currentIndex + 1}`
                  : `YOLO annotated ${currentIndex + 1}`
              }
              className="max-h-[600px] max-w-full object-contain"
            />
          ) : (
            <div className="text-center p-8">
              <div className="flex justify-center mb-3">
                {viewMode === "gradcam" ? (
                  <Flame className="h-12 w-12 text-gray-300" />
                ) : (
                  <BoxSelect className="h-12 w-12 text-gray-300" />
                )}
              </div>
              <p className="text-sm font-medium !text-gray-500">
                {viewMode === "gradcam"
                  ? "Grad-CAM not available for this image"
                  : "YOLO annotation not available for this image"}
              </p>
              <p className="text-xs !text-gray-400 mt-1">{currentName}</p>
            </div>
          )}

          {/* Badges - only when image exists */}
          {currentUrl && (
            <>
              <div className="absolute top-3 left-3 bg-black/70 !text-white text-xs px-3 py-1 rounded-full">
                {currentName.length > 20
                  ? currentName.slice(0, 20) + "..."
                  : currentName}
              </div>
              <div
                className={`absolute top-3 right-3 text-xs px-3 py-1 rounded-full font-semibold !text-white ${
                  viewMode === "gradcam" ? "bg-purple-600" : "bg-blue-600"
                }`}
              >
                {viewMode === "gradcam" ? "Grad-CAM" : "YOLO"}
              </div>
            </>
          )}
        </div>

        {/* ── Legend ── */}
        {viewMode === "gradcam" && currentUrl && (
          <div className="flex flex-wrap items-center gap-4 p-3 bg-gray-50 rounded-lg text-xs">
            <span className="flex items-center gap-1.5 font-semibold !text-gray-700">
              <Thermometer className="h-3.5 w-3.5" />
              Heatmap Legend:
            </span>
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded bg-red-500" />
              <span className="!text-gray-600">High influence</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded bg-yellow-400" />
              <span className="!text-gray-600">Medium influence</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-4 h-4 rounded bg-blue-500" />
              <span className="!text-gray-600">Low influence</span>
            </div>
            <div className="ml-auto !text-gray-500 italic">
              Top half = layout features · Bottom half = pixel features
            </div>
          </div>
        )}

        {/* ── Thumbnail Strip ── */}
        {gradcamUrls.length > 1 && (
          <div className="grid grid-cols-5 md:grid-cols-8 gap-2">
            {gradcamUrls.map((url, idx) => {
              const thumbUrl = viewMode === "gradcam" ? url : annotatedUrls[idx];
              return (
                <button
                  key={idx}
                  onClick={() => onIndexChange(idx)}
                  className={`relative aspect-[9/16] rounded-lg overflow-hidden border-2 transition-all ${
                    currentIndex === idx
                      ? "border-purple-500 ring-2 ring-purple-300"
                      : "border-gray-300 hover:border-purple-400"
                  }`}
                >
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={`Thumb ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gray-200 flex items-center justify-center !text-gray-500 text-xs font-medium">
                      N/A
                    </div>
                  )}
                  <div className="absolute bottom-0 left-0 right-0 bg-black/60 !text-white text-xs py-0.5 text-center">
                    {idx + 1}
                  </div>
                </button>
              );
            })}
          </div>
        )}

      </CardContent>
    </Card>
  );
}