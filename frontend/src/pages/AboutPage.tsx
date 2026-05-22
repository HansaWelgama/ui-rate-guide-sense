import { Card, CardContent } from "@/components/ui/card";
import {
  BarChart3,
  Brain,
  ScanSearch,
  Layers,
  Sparkles,
  ShieldCheck,
  GraduationCap,
  Github,
} from "lucide-react";

const LIGHT: React.CSSProperties = { colorScheme: "light", color: "#111827" };

const features = [
  {
    icon: ScanSearch,
    color: "text-blue-500",
    bg: "bg-blue-50 border-blue-200",
    title: "YOLOv8 UI Detection",
    desc: "Detects and localizes UI elements such as buttons, icons, text blocks, and images within mobile app screenshots using a fine-tuned YOLOv8 object detection model.",
  },
  {
    icon: Brain,
    color: "text-purple-500",
    bg: "bg-purple-50 border-purple-200",
    title: "Ordinal Quality Transformer",
    desc: "Classifies UI quality into ordered categories (Bad, Medium, Good) using a Vision Transformer trained on ordinal regression — capturing design quality as a graded spectrum rather than discrete classes.",
  },
  {
    icon: Layers,
    color: "text-orange-500",
    bg: "bg-orange-50 border-orange-200",
    title: "Bimodal Fusion Pipeline",
    desc: "Combines structural features from YOLO detection with visual features from the ordinal transformer into a unified prediction pipeline for accurate, context-aware quality ratings.",
  },
  {
    icon: BarChart3,
    color: "text-green-500",
    bg: "bg-green-50 border-green-200",
    title: "SHAP Explainability",
    desc: "Uses SHAP (SHapley Additive exPlanations) values to identify which UI features most influenced the quality score, providing per-screenshot factor breakdowns.",
  },
  {
    icon: ScanSearch,
    color: "text-red-500",
    bg: "bg-red-50 border-red-200",
    title: "Grad-CAM Heatmaps",
    desc: "Generates Gradient-weighted Class Activation Maps to visually highlight the screen regions the model focused on when making its quality prediction.",
  },
  {
    icon: Sparkles,
    color: "text-indigo-500",
    bg: "bg-indigo-50 border-indigo-200",
    title: "AI-Powered Insights",
    desc: "Sends SHAP factors and app metadata to a large language model (Groq) to generate human-readable recommendations, improvement suggestions, and metadata-aware design insights.",
  },
];

const stack = [
  { label: "ML Service",   value: "Python · Flask · YOLOv8 · HuggingFace Transformers · SHAP · pytorch-grad-cam" },
  { label: "Backend",      value: "NestJS · TypeScript · TypeORM · MySQL · JWT Auth · AWS S3" },
  { label: "Frontend",     value: "React · TypeScript · Vite · TailwindCSS · shadcn/ui · React Router" },
  { label: "AI Insights",  value: "Groq API · Llama 3.3 70B Versatile" },
  { label: "Cloud",        value: "AWS S3 (eu-north-1) · Presigned URLs · Lambda-ready architecture" },
];

export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto p-4 space-y-8" style={LIGHT}>

      {/* ── Hero ── */}
      <div className="flex items-start gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <BarChart3 className="h-7 w-7" />
        </div>
        <div>
          <h1 className="text-2xl font-bold !text-white">UIRateGuideSense</h1>
          <p className="text-sm text-muted-foreground mt-1">
            AI-powered mobile UI quality assessment system
          </p>
        </div>
      </div>

      {/* ── What is it ── */}
      <Card className="bg-white border-gray-200">
        <CardContent className="pt-5 pb-5 space-y-3">
          <h2 className="text-base font-semibold !text-gray-900 flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-blue-500" />
            What is UIRateGuideSense?
          </h2>
            <p className="text-sm !text-gray-700 leading-relaxed text-justify">
            UIRateGuideSense is a final year research project that automates the
            assessment of mobile application UI quality using deep learning and
            explainable AI. Given one or more screenshots of a mobile app, the
            system predicts an overall quality rating (1–5), classifies it into
            a quality label (Bad, Medium, or Good), and provides detailed
            explainability through SHAP factor analysis and Grad-CAM heatmaps.
            </p>
            <p className="text-sm !text-gray-700 leading-relaxed text-justify">
            The system is designed to assist developers, UX researchers, and
            product teams in identifying UI design weaknesses early in the
            development lifecycle — without requiring manual expert review.
            </p>
        </CardContent>
      </Card>

      {/* ── How it works ── */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold !text-white flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-green-400" />
          How It Works
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className={`bg-white border ${f.bg.split(" ")[1]}`}>
                <CardContent className="pt-4 pb-4 flex gap-3">
                  <div className={`shrink-0 mt-0.5 ${f.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold !text-gray-900 mb-1">
                      {f.title}
                    </div>
                    <p className="text-xs !text-gray-600 leading-relaxed">{f.desc}</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
      {/* ── Footer note ── */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground pb-4">
        <Github className="h-3.5 w-3.5" />
        <span>
          Developed by <strong className="!text-white">Himan Welgama</strong> as
          a Final Year Project at IIT Sri Lanka, affiliated with the University
          of Westminster.
        </span>
      </div>

    </div>
  );
}