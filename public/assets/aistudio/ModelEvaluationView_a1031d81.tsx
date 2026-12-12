import React, { useState } from "react";
import { 
  MODEL_BENCHMARKS, 
  classifyTextSnippet,
  NLTK_STOPWORDS
} from "../../utils/nlpPipeline";
import { 
  Brain, 
  Cpu, 
  Binary, 
  CheckCircle2, 
  Sliders, 
  Sparkles, 
  Send, 
  RotateCcw,
  Check, 
  Copy, 
  Layers,
  Scale,
  Activity
} from "lucide-react";

export const ModelEvaluationView: React.FC = () => {
  const [selectedModel, setSelectedModel] = useState<"logistic_regression" | "naive_bayes">("logistic_regression");
  
  // Interactive test text state
  const [customText, setCustomText] = useState(
    "The magnetic snap on this Anker charger is rock solid and kickstand is super durable, but it gets slightly warm during quick top-ups."
  );
  
  const benchmark = MODEL_BENCHMARKS[selectedModel];
  const classificationResult = classifyTextSnippet(customText);

  const samplePresets = [
    {
      label: "MagSafe & Durability (Positive)",
      text: "The magnetic grip is rock solid and kickstand feels durable. Fast charging without any loose wobble!"
    },
    {
      label: "Thermal Friction (Negative)",
      text: "Noticeable overheating during outdoor charging. Case is bulky and stopped working after two weeks."
    },
    {
      label: "Clear Case (High Clarity)",
      text: "Crystal clear optical quality that does not yellow. Perfect fit with tactile clicky buttons."
    }
  ];

  return (
    <div className="space-y-6">
      {/* Top Model Switcher & KPI Cards */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-xs">
              <Brain className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  Scikit-Learn Classifier Benchmarks
                </h3>
                <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                  sklearn.metrics
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                Trained on Kaggle verified customer reviews using TF-IDF (1, 2) n-grams.
              </p>
            </div>
          </div>

          {/* Model Toggle Switcher */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setSelectedModel("logistic_regression")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition flex items-center gap-1.5 ${
                selectedModel === "logistic_regression"
                  ? "bg-white text-indigo-700 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              <span>Logistic Regression</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedModel("naive_bayes")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition flex items-center gap-1.5 ${
                selectedModel === "naive_bayes"
                  ? "bg-white text-indigo-700 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <Binary className="h-3.5 w-3.5" />
              <span>Multinomial Naive Bayes</span>
            </button>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Accuracy Score
            </span>
            <div className="mt-1 text-2xl font-black text-slate-900">
              {benchmark.accuracy}%
            </div>
            <span className="text-[11px] font-semibold text-emerald-600">
              Stratified 80/20 Split
            </span>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Macro F1-Score
            </span>
            <div className="mt-1 text-2xl font-black text-slate-900">
              {benchmark.macroF1}
            </div>
            <span className="text-[11px] font-semibold text-indigo-600">
              Balanced Precision/Recall
            </span>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Precision
            </span>
            <div className="mt-1 text-2xl font-black text-slate-900">
              {benchmark.precision}
            </div>
            <span className="text-[11px] font-semibold text-slate-500">
              Low False Positive Rate
            </span>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Recall
            </span>
            <div className="mt-1 text-2xl font-black text-slate-900">
              {benchmark.recall}
            </div>
            <span className="text-[11px] font-semibold text-slate-500">
              High Sensitivity Catch
            </span>
          </div>
        </div>

        {/* Confusion Matrix & Classification Report Grid */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Confusion Matrix */}
          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Confusion Matrix Display
                </h4>
                <div className="text-sm font-black text-slate-900">
                  ConfusionMatrixDisplay (X_test, y_test)
                </div>
              </div>
              <span className="text-[10px] font-mono text-slate-400">
                10,400 Test Samples
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              {/* True Positive */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  True Positive (TP)
                </div>
                <div className="mt-1 text-xl font-black text-emerald-950 font-mono">
                  {benchmark.confusionMatrix.truePositive.toLocaleString()}
                </div>
                <div className="text-[10px] text-emerald-700 font-medium">
                  Correctly identified Positive
                </div>
              </div>

              {/* False Positive */}
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-800">
                  False Positive (FP)
                </div>
                <div className="mt-1 text-xl font-black text-rose-950 font-mono">
                  {benchmark.confusionMatrix.falsePositive.toLocaleString()}
                </div>
                <div className="text-[10px] text-rose-700 font-medium">
                  Incorrectly flagged Positive
                </div>
              </div>

              {/* False Negative */}
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-800">
                  False Negative (FN)
                </div>
                <div className="mt-1 text-xl font-black text-rose-950 font-mono">
                  {benchmark.confusionMatrix.falseNegative.toLocaleString()}
                </div>
                <div className="text-[10px] text-rose-700 font-medium">
                  Missed Negative Reviews
                </div>
              </div>

              {/* True Negative */}
              <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-800">
                  True Negative (TN)
                </div>
                <div className="mt-1 text-xl font-black text-sky-950 font-mono">
                  {benchmark.confusionMatrix.trueNegative.toLocaleString()}
                </div>
                <div className="text-[10px] text-sky-700 font-medium">
                  Correctly identified Negative
                </div>
              </div>
            </div>
          </div>

          {/* Classification Report Table */}
          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Detailed Classification Report
                </h4>
                <div className="text-sm font-black text-slate-900">
                  classification_report(y_test, y_pred)
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="pb-2 font-bold">Class</th>
                    <th className="pb-2 font-bold text-center">Precision</th>
                    <th className="pb-2 font-bold text-center">Recall</th>
                    <th className="pb-2 font-bold text-center">F1-Score</th>
                    <th className="pb-2 font-bold text-right">Support</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2.5 font-bold text-emerald-700 flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      <span>Positive (1)</span>
                    </td>
                    <td className="py-2.5 text-center font-mono text-slate-700">
                      {benchmark.classificationReport.positive.precision}
                    </td>
                    <td className="py-2.5 text-center font-mono text-slate-700">
                      {benchmark.classificationReport.positive.recall}
                    </td>
                    <td className="py-2.5 text-center font-mono font-bold text-slate-900">
                      {benchmark.classificationReport.positive.f1}
                    </td>
                    <td className="py-2.5 text-right font-mono text-slate-500">
                      {benchmark.classificationReport.positive.support.toLocaleString()}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2.5 font-bold text-slate-600 flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-slate-400" />
                      <span>Neutral (3★)</span>
                    </td>
                    <td className="py-2.5 text-center font-mono text-slate-700">
                      {benchmark.classificationReport.neutral.precision}
                    </td>
                    <td className="py-2.5 text-center font-mono text-slate-700">
                      {benchmark.classificationReport.neutral.recall}
                    </td>
                    <td className="py-2.5 text-center font-mono font-bold text-slate-900">
                      {benchmark.classificationReport.neutral.f1}
                    </td>
                    <td className="py-2.5 text-right font-mono text-slate-500">
                      {benchmark.classificationReport.neutral.support.toLocaleString()}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2.5 font-bold text-rose-700 flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-rose-500" />
                      <span>Negative (0)</span>
                    </td>
                    <td className="py-2.5 text-center font-mono text-slate-700">
                      {benchmark.classificationReport.negative.precision}
                    </td>
                    <td className="py-2.5 text-center font-mono text-slate-700">
                      {benchmark.classificationReport.negative.recall}
                    </td>
                    <td className="py-2.5 text-center font-mono font-bold text-slate-900">
                      {benchmark.classificationReport.negative.f1}
                    </td>
                    <td className="py-2.5 text-right font-mono text-slate-500">
                      {benchmark.classificationReport.negative.support.toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* TF-IDF Top Feature Importance Weights */}
        <div className="mt-6 pt-5 border-t border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Top TF-IDF Learned Features & Coefficients
            </h4>
            <span className="text-[11px] text-slate-400">
              TfidfVectorizer(max_features=5000)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Top Positive */}
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-3.5">
              <div className="text-xs font-bold text-emerald-900 mb-2">
                Top Positive Coefficients (+β)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {benchmark.topPositiveFeatures.map((feat) => (
                  <span
                    key={feat.token}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1 text-xs font-bold text-emerald-800"
                  >
                    <span>{feat.token}</span>
                    <span className="font-mono text-[10px] text-emerald-600">
                      +{feat.weight}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            {/* Top Negative */}
            <div className="rounded-xl border border-rose-100 bg-rose-50/40 p-3.5">
              <div className="text-xs font-bold text-rose-900 mb-2">
                Top Negative Coefficients (-β)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {benchmark.topNegativeFeatures.map((feat) => (
                  <span
                    key={feat.token}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1 text-xs font-bold text-rose-800"
                  >
                    <span>{feat.token}</span>
                    <span className="font-mono text-[10px] text-rose-600">
                      {feat.weight}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Interactive Review Classifier Sandbox */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 tracking-tight">
                Live Text Preprocessing & Classifier Sandbox
              </h3>
              <p className="text-xs text-slate-500">
                Test custom review text through the real-time regex cleaning, NLTK stopwords filtering, and TF-IDF scoring.
              </p>
            </div>
          </div>
        </div>

        {/* Presets */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            Sample Ingests:
          </span>
          {samplePresets.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setCustomText(preset.text)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Input Textarea */}
        <div className="mt-3">
          <textarea
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
            rows={3}
            className="w-full rounded-2xl border border-slate-200 p-3.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            placeholder="Type or paste any customer review to test..."
          />
        </div>

        {/* Pipeline Execution Output */}
        <div className="mt-4 rounded-2xl border border-slate-100 bg-slate-50/80 p-4 space-y-4">
          {/* Step 1 & 2: Tokenization & Stopword Elimination */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              1. Cleaned Tokens (NLTK Stopwords Filtered)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {classificationResult.cleanedTokens.map((token, i) => (
                <span
                  key={i}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700"
                >
                  {token}
                </span>
              ))}
            </div>
          </div>

          {/* Step 3: Extracted Predictor Features */}
          {classificationResult.matchedFeatures.length > 0 && (
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                2. Matched Sentiment Features & Weights
              </div>
              <div className="flex flex-wrap gap-1.5">
                {classificationResult.matchedFeatures.map((f, i) => (
                  <span
                    key={i}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-bold ${
                      f.polarity === "Positive"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    <span>{f.token}</span>
                    <span className="font-mono text-[10px] opacity-70">
                      ({f.weight > 0 ? `+${f.weight}` : f.weight})
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Step 4: Final Prediction Card */}
          <div className="pt-3 border-t border-slate-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-500">Predicted Class:</span>
              <span
                className={`rounded-xl px-3 py-1 text-xs font-black uppercase tracking-wider ${
                  classificationResult.predictedSentiment === "Positive"
                    ? "bg-emerald-600 text-white"
                    : classificationResult.predictedSentiment === "Negative"
                    ? "bg-rose-600 text-white"
                    : "bg-slate-600 text-white"
                }`}
              >
                {classificationResult.predictedSentiment}
              </span>
              <span className="text-xs font-mono text-slate-600">
                Confidence: <strong>{classificationResult.confidence}%</strong>
              </span>
            </div>

            {/* Probability Progress Bar */}
            <div className="w-full sm:w-64">
              <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-1">
                <span className="text-emerald-700">Pos: {Math.round(classificationResult.positiveScore * 100)}%</span>
                <span className="text-rose-700">Neg: {Math.round(classificationResult.negativeScore * 100)}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden flex">
                <div
                  className="bg-emerald-500 h-full transition-all"
                  style={{ width: `${Math.round(classificationResult.positiveScore * 100)}%` }}
                />
                <div
                  className="bg-rose-500 h-full transition-all"
                  style={{ width: `${Math.round(classificationResult.negativeScore * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
