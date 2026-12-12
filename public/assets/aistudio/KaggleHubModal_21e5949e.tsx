import React, { useState } from "react";
import { DatasetInfo, Product } from "../../types";
import { 
  X, 
  Database, 
  Copy, 
  Check, 
  Terminal, 
  FileText, 
  UploadCloud, 
  ExternalLink, 
  Layers, 
  CheckCircle2, 
  Sparkles,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  Smartphone,
  Laptop,
  Coffee
} from "lucide-react";
import { parseAndIngestAmazonTsv } from "../../services/productService";
import { FULL_PYTHON_PIPELINE_SCRIPT } from "../../utils/nlpPipeline";

interface KaggleHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  datasetInfo: DatasetInfo;
  availableDatasets: DatasetInfo[];
  onSelectDataset: (datasetId: string) => void;
  onIngestProduct?: (product: Product) => void;
}

export const KaggleHubModal: React.FC<KaggleHubModalProps> = ({
  isOpen,
  onClose,
  datasetInfo,
  availableDatasets,
  onSelectDataset,
  onIngestProduct,
}) => {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<"overview" | "code" | "upload">("overview");
  
  // Selected code dataset snippet
  const [selectedSnippetDataset, setSelectedSnippetDataset] = useState<"arhamrumi" | "abdallahwagih" | "nlp_pipeline" | "cynthiarempel">(
    datasetInfo.kaggleHandle?.includes("arhamrumi") ? "arhamrumi" : "arhamrumi"
  );

  const [rawInput, setRawInput] = useState("");
  const [uploadStatus, setUploadStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  if (!isOpen) return null;

  const arhamrumiSnippet = `# Load arhamrumi/amazon-product-reviews via kagglehub:
import kagglehub
import pandas as pd

path = kagglehub.dataset_download("arhamrumi/amazon-product-reviews")
print("Downloaded path:", path)
df = pd.read_csv(f"{path}/Reviews.csv")
print("Total Reviews in Dataset:", len(df))
print("Columns:", df.columns.tolist())
print(df[['ProductId', 'ProfileName', 'Score', 'Summary', 'Text']].head())`;

  const abdallahwagihSnippet = `import kagglehub

# Download latest version
path = kagglehub.dataset_download("abdallahwagih/amazon-reviews")

print("Path to dataset files:", path)

# Inspect and load reviews with pandas
import os
import glob
import pandas as pd

files = os.listdir(path)
print("Files in dataset:", files)

# Find and load the review file (JSON Lines or CSV format)
json_files = glob.glob(f"{path}/*.json")
csv_files = glob.glob(f"{path}/*.csv")

if json_files:
    target_file = json_files[0]
    print(f"Reading JSON lines from: {target_file}")
    df = pd.read_json(target_file, lines=True, nrows=10000)
elif csv_files:
    target_file = csv_files[0]
    print(f"Reading CSV from: {target_file}")
    df = pd.read_csv(target_file, nrows=10000)

print(df[['reviewerID', 'asin', 'overall', 'summary', 'reviewText']].head())`;

  const cynthiarempelSnippet = `import kagglehub

# Download latest version
path = kagglehub.dataset_download("cynthiarempel/amazon-us-customer-reviews-dataset")

print("Path to dataset files:", path)

# Example: Read Electronics category TSV with pandas
import pandas as pd
import gzip

tsv_file = f"{path}/amazon_reviews_us_Electronics_v1_00.tsv.gz"
df = pd.read_csv(tsv_file, sep="\\t", compression="gzip", on_bad_lines="skip", nrows=10000)

print(df[['product_title', 'star_rating', 'verified_purchase', 'review_headline', 'review_body']].head())`;

  const activeSnippet =
    selectedSnippetDataset === "arhamrumi"
      ? arhamrumiSnippet
      : selectedSnippetDataset === "abdallahwagih"
      ? abdallahwagihSnippet
      : selectedSnippetDataset === "nlp_pipeline"
      ? FULL_PYTHON_PIPELINE_SCRIPT
      : cynthiarempelSnippet;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(activeSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleLoadSampleArhamrumiCsv = () => {
    const sampleCsv = `Id,ProductId,UserId,ProfileName,HelpfulnessNumerator,HelpfulnessDenominator,Score,Time,Summary,Text
1,B00813GRG4,A3SGXH7AUHU8GW,delmartian,5,5,5,1303862400,Good Quality Gourmet Beans,I have bought several bags of Lavazza Super Crema whole beans and have found them all to be of exceptional quality. The crema is thick and velvety and the aroma smells like an Italian cafe. My morning espresso is noticeably better than Starbucks.
2,B00813GRG4,A1D87F6ZCVE5NK,dll9,0,0,1,1346976000,Not as Advertised,Product arrived in a plain box with the bag seam cracked open and stale smell. Very disappointed with how it was packed.
3,B00813GRG4,ABXLMW3AMHG45,Felix,2,2,4,1339891200,Great Low Acidity Taste,Smooth nutty taste with zero bitter aftertaste. Does not upset sensitive digestion. Highly recommend for home espresso makers.
4,B00813GRG4,A344SMIAW9ECGM,Niki,3,3,5,1336003200,Dependable Daily Brew,Five star beans! We have this on recurring monthly subscription and it never disappoints our family.`;

    setRawInput(sampleCsv);
    const result = parseAndIngestAmazonTsv(sampleCsv);
    if (result.success && result.product) {
      setUploadStatus({ type: "success", message: result.message });
      if (onIngestProduct) {
        onIngestProduct(result.product);
      }
    } else {
      setUploadStatus({ type: "error", message: result.message });
    }
  };

  const handleLoadSampleAbdallahwagihJson = () => {
    const sampleJson = `{"reviewerID": "A3V54LJ9Z8QW12", "asin": "B09VPHVT2Z", "reviewerName": "Marcus Vance", "vote": 489, "verified": true, "reviewTime": "2024-05-22", "product_title": "Anker MagGo 10,000mAh Foldable Magnetic Wireless Power Bank", "category": "Portable Power Banks", "overall": 5.0, "summary": "The ultimate travel power bank for MagSafe users", "reviewText": "The magnetic snap on this Anker MagGo is rock solid. It sticks firmly to my iPhone 15 Pro Max and doesn't twist around. The fold-out kickstand is made of premium matte metal that clicks cleanly into position. I can watch movies on the flight while charging at 15W Qi2 wireless speeds."}
{"reviewerID": "A2M98KL0P4X7Y1", "asin": "B09VPHVT2Z", "reviewerName": "Elena Rostova", "vote": 231, "verified": true, "reviewTime": "2024-05-14", "product_title": "Anker MagGo 10,000mAh Foldable Magnetic Wireless Power Bank", "category": "Portable Power Banks", "overall": 4.0, "summary": "Super convenient kickstand, gets slightly warm during quick top-ups", "reviewText": "I love the digital display showing exact battery percentages. It easily gave my phone 1.5 full charges during a long day in the city. It does get noticeably warm when wireless charging at full 15W, but it automatically slows down when the phone gets too hot so no damage occurs."}
{"reviewerID": "A1B77XY3Q9L8M2", "asin": "B09VPHVT2Z", "reviewerName": "Brandon Cole", "vote": 310, "verified": true, "reviewTime": "2024-03-12", "product_title": "Anker MagGo 10,000mAh Foldable Magnetic Wireless Power Bank", "category": "Portable Power Banks", "overall": 2.0, "summary": "Overheats during outdoor summer use", "reviewText": "While the build quality is top-notch, charging outdoors in 85F sun caused it to repeatedly pause wireless charging due to thermal protection. If you need outdoor navigation power, use a direct USB cable instead."}`;

    setRawInput(sampleJson);
    const result = parseAndIngestAmazonTsv(sampleJson);
    if (result.success && result.product) {
      setUploadStatus({ type: "success", message: result.message });
      if (onIngestProduct) {
        onIngestProduct(result.product);
      }
    } else {
      setUploadStatus({ type: "error", message: result.message });
    }
  };

  const handleLoadSampleCynthiarempelTsv = () => {
    const sampleTsv = `marketplace\tcustomer_id\treview_id\tproduct_id\tproduct_parent\tproduct_title\tproduct_category\tstar_rating\thelpful_votes\ttotal_votes\tvine\tverified_purchase\treview_headline\treview_body\treview_date
US\t12345678\tR1SAMPLE101\tB09KAGGLE1\t98765432\tBose QuietComfort 45 Bluetooth Wireless Headphones\tElectronics\t5\t28\t29\tN\tY\tIncredible noise cancellation and comfort\tThese headphones silenced the drone of a cross-country flight effortlessly. Earcups are lightweight and battery lasted 24 hours.\t2024-05-15
US\t87654321\tR2SAMPLE102\tB09KAGGLE1\t98765432\tBose QuietComfort 45 Bluetooth Wireless Headphones\tElectronics\t4\t15\t16\tN\tY\tGreat sound but buttons feel plasticky\tAudio quality is crisp and balanced with punchy bass. However, the volume buttons feel a bit cheap for the price point.\t2024-05-12
US\t45678912\tR3SAMPLE103\tB09KAGGLE1\t98765432\tBose QuietComfort 45 Bluetooth Wireless Headphones\tElectronics\t5\t42\t45\tN\tY\tThe gold standard for travel\tIf you spend hours on airplanes or in crowded offices, do not hesitate. Fast USB-C charging.\t2024-05-10`;

    setRawInput(sampleTsv);
    const result = parseAndIngestAmazonTsv(sampleTsv);
    if (result.success && result.product) {
      setUploadStatus({ type: "success", message: result.message });
      if (onIngestProduct) {
        onIngestProduct(result.product);
      }
    } else {
      setUploadStatus({ type: "error", message: result.message });
    }
  };

  const handleProcessRawInput = () => {
    if (!rawInput.trim()) {
      setUploadStatus({ type: "error", message: "Please paste Amazon TSV or JSON content before ingesting." });
      return;
    }

    const result = parseAndIngestAmazonTsv(rawInput);
    if (result.success && result.product) {
      setUploadStatus({ type: "success", message: result.message });
      setRawInput("");
      if (onIngestProduct) {
        onIngestProduct(result.product);
      }
    } else {
      setUploadStatus({ type: "error", message: result.message });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        id="kaggle-hub-modal"
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 bg-slate-50/60">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500 text-white shadow-xs">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-slate-900 tracking-tight">
                  Kaggle Dataset & Ingestion Hub
                </h2>
                <span className="rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                  kagglehub verified
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium">
                {datasetInfo.kaggleHandle || "abdallahwagih/amazon-reviews"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-100 px-6 pt-2 bg-white">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`pb-2.5 px-3 text-xs font-bold transition border-b-2 ${
              activeTab === "overview"
                ? "border-sky-500 text-sky-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Dataset Ingestion & Switcher
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("code")}
            className={`pb-2.5 px-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 ${
              activeTab === "code"
                ? "border-sky-500 text-sky-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>Python kagglehub Script</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("upload")}
            className={`pb-2.5 px-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 ${
              activeTab === "upload"
                ? "border-sky-500 text-sky-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <UploadCloud className="h-3.5 w-3.5" />
            <span>Live TSV / JSON Parser</span>
          </button>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* TAB 1: OVERVIEW & ACTIVE DATASET SWITCHER */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Active Dataset Highlight Card */}
              <div className="rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50/50 via-white to-indigo-50/30 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                        Current Connected Source
                      </span>
                    </div>
                    <h3 className="mt-1 text-lg font-black text-slate-900">
                      {datasetInfo.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 font-normal">
                      {datasetInfo.description}
                    </p>
                  </div>

                  <a
                    href={datasetInfo.sourceUrl || (datasetInfo.kaggleHandle ? `https://www.kaggle.com/datasets/${datasetInfo.kaggleHandle}` : "https://www.kaggle.com/datasets/abdallahwagih/amazon-reviews")}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-white px-3 py-1.5 text-xs font-bold text-sky-700 shadow-2xs hover:bg-sky-50 transition"
                  >
                    <span>Kaggle Page</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                {/* Metric Badges */}
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-sky-100/80">
                  <div className="rounded-xl bg-white/90 p-2.5 border border-slate-100 text-center">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Records</span>
                    <div className="text-sm font-black text-slate-900">
                      {datasetInfo.totalReviews?.toLocaleString() || "78,450"} Total
                    </div>
                    <span className="text-[10px] text-emerald-600 font-medium">Kaggle Synchronized</span>
                  </div>

                  <div className="rounded-xl bg-white/90 p-2.5 border border-slate-100 text-center">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Categories</span>
                    <div className="text-sm font-black text-slate-900">
                      {datasetInfo.categories ? `${datasetInfo.categories.length}+ Focus Areas` : "Mobile & Tech"}
                    </div>
                    <span className="text-[10px] text-slate-500 font-medium">Accessories, Audio...</span>
                  </div>

                  <div className="rounded-xl bg-white/90 p-2.5 border border-slate-100 text-center">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Verification</span>
                    <div className="text-sm font-black text-slate-900">Verified Buyers</div>
                    <span className="text-[10px] text-slate-500 font-medium">Sentiment & Emotions</span>
                  </div>

                  <div className="rounded-xl bg-white/90 p-2.5 border border-slate-100 text-center">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Format</span>
                    <div className="text-sm font-black text-slate-900">JSON / TSV</div>
                    <span className="text-[10px] text-slate-500 font-medium">kagglehub Ready</span>
                  </div>
                </div>
              </div>

              {/* Dataset Switcher Selection */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                  Available Customer Intelligence Datasets
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {availableDatasets.map((ds) => {
                    const isSelected = ds.id === datasetInfo.id;
                    return (
                      <button
                        key={ds.id}
                        type="button"
                        onClick={() => onSelectDataset(ds.id)}
                        className={`group relative flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                          isSelected
                            ? "border-sky-500 bg-sky-50/40 ring-1 ring-sky-500"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {ds.brand}
                            </span>
                            {isSelected ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-600">
                                <CheckCircle2 className="h-4 w-4 text-sky-500" />
                                <span>Active</span>
                              </span>
                            ) : (
                              <span className="text-[11px] font-medium text-slate-400 group-hover:text-slate-600">
                                Switch →
                              </span>
                            )}
                          </div>

                          <div className="mt-1 font-black text-slate-900 text-sm">
                            {ds.name}
                          </div>

                          <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                            {ds.description}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-400">
                          <div>
                            <span className="font-semibold text-slate-700">{ds.totalProducts} Products</span>
                            <span className="mx-1">•</span>
                            <span>{ds.totalReviews.toLocaleString()} reviews</span>
                          </div>
                          {ds.sourceType === "kaggle" && (
                            <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[9px] font-bold text-sky-700 border border-sky-200">
                              Kaggle
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Supported Categories Highlight */}
              <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                <div className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-indigo-600" />
                  <span>Kaggle Datasets Ingested in InsightLens</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl border border-emerald-200 bg-white p-2.5 shadow-2xs">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Coffee className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="truncate">arhamrumi/amazon-product-reviews</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      Gourmet Coffee, Pet Nutrition & Pantry. (Reviews.csv with 568k items, Id, Score, Summary, Text).
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Smartphone className="h-3.5 w-3.5 text-sky-600" />
                      <span className="truncate">abdallahwagih/amazon-reviews</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      Cell Phones & Accessories, MagSafe chargers, power banks, shockproof cases.
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Laptop className="h-3.5 w-3.5 text-indigo-600" />
                      <span className="truncate">cynthiarempel/amazon-us...</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      General Electronics, Wireless Audio, PC Hardware, Cameras & Wearables.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PYTHON SCRIPT SNIPPET */}
          {activeTab === "code" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    kagglehub Python Ingestion Script
                  </h4>
                  <p className="text-xs text-slate-500">
                    Run this directly in your local terminal, Jupyter Notebook, or Google Colab.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Python Script</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Dataset Selector Tabs for Python snippet */}
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setSelectedSnippetDataset("arhamrumi")}
                  className={`flex-1 rounded-lg py-1.5 px-3 text-xs font-bold transition whitespace-nowrap flex items-center justify-center gap-1 ${
                    selectedSnippetDataset === "arhamrumi"
                      ? "bg-white text-emerald-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Coffee className="h-3 w-3 text-emerald-600" />
                  <span>arhamrumi (Reviews.csv)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSnippetDataset("abdallahwagih")}
                  className={`flex-1 rounded-lg py-1.5 px-3 text-xs font-bold transition whitespace-nowrap ${
                    selectedSnippetDataset === "abdallahwagih"
                      ? "bg-white text-sky-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  abdallahwagih Ingestion
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSnippetDataset("nlp_pipeline")}
                  className={`flex-1 rounded-lg py-1.5 px-3 text-xs font-bold transition whitespace-nowrap flex items-center justify-center gap-1 ${
                    selectedSnippetDataset === "nlp_pipeline"
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-indigo-700"
                  }`}
                >
                  <Sparkles className="h-3 w-3 text-indigo-600" />
                  <span>WordCloud & Sklearn ML</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSnippetDataset("cynthiarempel")}
                  className={`flex-1 rounded-lg py-1.5 px-3 text-xs font-bold transition whitespace-nowrap ${
                    selectedSnippetDataset === "cynthiarempel"
                      ? "bg-white text-sky-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  cynthiarempel TSV
                </button>
              </div>

              {/* Code block */}
              <div className="relative rounded-2xl bg-slate-950 p-4 font-mono text-xs text-slate-100 overflow-x-auto leading-relaxed border border-slate-800 shadow-inner">
                <pre>{activeSnippet}</pre>
              </div>

              {/* Explanation of ABSA ETL steps */}
              <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50 p-4 text-xs text-slate-600">
                <div className="font-bold text-slate-800">InsightLens ABSA Pipeline Flow:</div>
                <ol className="list-decimal pl-4 space-y-1">
                  <li><strong>Download:</strong> <code className="text-indigo-600 font-mono">kagglehub.dataset_download("{selectedSnippetDataset === "abdallahwagih" ? "abdallahwagih/amazon-reviews" : "cynthiarempel/amazon-us-customer-reviews-dataset"}")</code> caches files in <code className="font-mono">~/.cache/kagglehub</code>.</li>
                  <li><strong>Streaming Load:</strong> Streams review lines (JSON / TSV) without exhausting memory limits.</li>
                  <li><strong>Aspect Extraction:</strong> NLP and sentiment models extract dimensions (e.g. Magnetic Grip, Fast Charging, Thermal Management).</li>
                  <li><strong>Emotion & Polarity:</strong> Synthesizes customer satisfaction, excitement, and negative friction indicators.</li>
                </ol>
              </div>
            </div>
          )}

          {/* TAB 3: LIVE TSV / JSON UPLOADER */}
          {activeTab === "upload" && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Parse Custom Amazon Reviews Batch
                </h4>
                <p className="text-xs text-slate-500">
                  Paste rows directly from <code className="font-mono">abdallahwagih/amazon-reviews</code> (JSON/JSONL) or <code className="font-mono">cynthiarempel/amazon-us-*.tsv</code>.
                </p>
              </div>

              {uploadStatus && (
                <div
                  className={`rounded-xl p-3 text-xs font-medium ${
                    uploadStatus.type === "success"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-rose-50 text-rose-800 border border-rose-200"
                  }`}
                >
                  {uploadStatus.message}
                </div>
              )}

              <div className="space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Amazon Review Content (JSON Lines or TSV)
                </label>
                <textarea
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  placeholder={`{"reviewerID": "...", "asin": "B09VPHVT2Z", "overall": 5.0, "summary": "...", "reviewText": "..."}\nOR\nmarketplace\tcustomer_id\treview_id\tproduct_id\tproduct_title\t...`}
                  rows={6}
                  className="w-full rounded-xl border border-slate-200 p-3 font-mono text-xs focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleLoadSampleArhamrumiCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition"
                  >
                    <Coffee className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Load arhamrumi Sample (Reviews.csv)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleLoadSampleAbdallahwagihJson}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-1.5 text-xs font-bold text-sky-800 hover:bg-sky-100 transition"
                  >
                    <Smartphone className="h-3.5 w-3.5 text-sky-600" />
                    <span>Load abdallahwagih Sample (JSON)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleLoadSampleCynthiarempelTsv}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <Laptop className="h-3.5 w-3.5 text-indigo-600" />
                    <span>Load cynthiarempel Sample (TSV)</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleProcessRawInput}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-sky-500 transition"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>Parse & Ingest into Dashboard</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3 bg-slate-50/50">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>Kaggle Dataset Sync Ready • {datasetInfo.kaggleHandle || "abdallahwagih/amazon-reviews"}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-1.5 text-xs font-bold text-white hover:bg-slate-800 transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
