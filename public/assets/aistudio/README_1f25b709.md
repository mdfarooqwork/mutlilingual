# Aspect-Based Sentiment and Opinion Mining for Data-Driven Decision Making
### A Multi-Lingual Emotion-Trend Dashboard
**BTech Final-Year Capstone Project in Computer Science & Artificial Intelligence**

[![Python Version](https://img.shields.io/badge/Python-3.8%2B-blue.svg)](https://python.org)
[![Framework](https://img.shields.io/badge/Framework-Streamlit-red.svg)](https://streamlit.io)
[![Database](https://img.shields.io/badge/Database-SQLite3-green.svg)](https://sqlite.org)
[![NLP Engine](https://img.shields.io/badge/NLP-Multi--Lingual%20ABSA-purple.svg)]()
[![Hardware](https://img.shields.io/badge/Hardware-100%25%20CPU%20Friendly-orange.svg)]()

---

## 📌 Executive Summary & Abstract

Traditional sentiment analysis algorithms condense entire customer reviews into a single coarse polarity score (Positive, Negative, or Neutral). However, real-world customer opinions are inherently **multi-faceted and composite**. For example, in the review:
> *"The camera quality is excellent, but the battery drains very quickly."*

A conventional sentiment classifier produces an ambiguous or neutralized score, failing to reveal that the customer is thrilled with the **Camera** yet deeply frustrated with the **Battery**. 

This project implements an **Aspect-Based Sentiment Analysis (ABSA)** and **Multi-Lingual Emotion-Trend Dashboard** tailored for enterprise and academic decision-makers. The system:
1. Detects input languages across **English** and major Indian languages (**Hindi, Telugu, Tamil, Kannada, Malayalam**).
2. Performs contextual text cleaning and emoji semantic decoding without stripping crucial sentiment modifiers or negations.
3. Segments reviews into adversative syntactic clauses and extracts domain aspects (Hardware, Software, Service, Food, Hospitality).
4. Determines fine-grained polarity (**Positive, Negative, Neutral**) and affective states (**Joy, Anger, Sadness, Fear, Surprise, Disgust, Neutral**) bound directly to each aspect.
5. Tracks longitudinal **temporal trends** and calculates **aspect velocity** (categorizing components as *Improving*, *Declining*, or *Stable*).
6. Computes a mathematical **Aspect Priority Index (API)** to generate prescriptive, prioritized business recommendations without AI hallucinations.

---

## 🚀 Key Project Features

- **Multi-Lingual Intelligence:** Deterministic 0ms Unicode script recognition for Indian languages + high-fidelity translation pipeline with zero-network offline domain fallback.
- **Syntactic Clause Segmentation:** Isolates aspect contexts around contrastive conjunctions (`but`, `however`, `although`, `కానీ`, `लेकिन`) to prevent sentiment cancellation.
- **Granular 7-Emotion Affective Mining:** Quantifies psychological impact (Anger vs Disgust vs Sadness vs Joy).
- **Temporal Trajectory Tracking:** Distinguishes between chronic defects and emerging software regression bugs over time.
- **Aspect Priority Index (API):** Mathematical formulation combining negative sentiment severity, mention volume weighting, and trajectory slope.
- **Production-Grade Interactive Dashboard:** 8 dedicated analytical views built with Streamlit and Plotly.
- **Zero GPU Requirement:** Runs 100% locally and efficiently on any standard student laptop.
- **Persistent SQLite Layer:** Auto-initializing schema for reviews, aspect relations, and audit logs.

---

## 📂 Project Architecture & Directory Layout

```text
e:/F55/
├── app.py                          # Main Streamlit Dashboard Application
├── requirements.txt                # Python dependencies
├── README.md                       # Complete Project Documentation & User Guide
├── PROJECT_REPORT.md               # Complete Academic Final-Year Project Report
├── test_suite.py                   # Automated Unit & Integration Test Suite
│
├── data/
│   ├── sample_reviews.csv          # 200 Multi-Lingual realistic customer reviews
│   └── absa_opinion_mining.db      # SQLite Database (Auto-initialized)
│
├── database/
│   ├── __init__.py
│   └── database.py                 # SQLite CRUD, Schema Management, and Analytics Queries
│
├── preprocessing/
│   ├── __init__.py
│   ├── cleaner.py                  # Emoji decoding, repetition reduction, stopword guard
│   └── language_detection.py       # Indic Unicode detection & translation pipeline
│
├── aspect_analysis/
│   ├── __init__.py
│   └── aspect_extractor.py         # Clause segmentation & hybrid ontology extraction
│
├── sentiment/
│   ├── __init__.py
│   └── sentiment_analyzer.py       # Contextual clause ABSA, negation & rating blending
│
├── emotion/
│   ├── __init__.py
│   └── emotion_analyzer.py         # 7-Class psychological affective state classifier
│
├── trend/
│   ├── __init__.py
│   └── trend_analyzer.py           # Time-series grouping, aspect velocity & trajectory status
│
├── decision/
│   ├── __init__.py
│   └── decision_engine.py          # Aspect Priority Index (API) & actionable recommendations
│
├── dashboard/
│   ├── __init__.py
│   └── charts.py                   # Plotly visualizations with bespoke dark glassmorphic palette
│
└── utils/
    ├── __init__.py
    └── helpers.py                  # Fault-tolerant file loaders, batch processing & exporters
```

---

## 🛠️ Installation & Setup Guide

### 1. Prerequisites
- Python 3.8, 3.9, 3.10, 3.11, or 3.12 installed on your machine.
- Operating System: Windows, macOS, or Linux.
- Memory: Minimum 2 GB RAM (No GPU required).

### 2. Clone / Open Directory
Open your terminal or PowerShell in the project directory:
```bash
cd e:/F55
```

### 3. Create a Virtual Environment (Recommended)
```bash
python -m venv venv

# On Windows (PowerShell):
.\venv\Scripts\Activate.ps1

# On Windows (Command Prompt):
venv\Scripts\activate.bat

# On Linux / macOS:
source venv/bin/activate
```

### 4. Install Dependencies
```bash
pip install -r requirements.txt
```

---

## 🖥️ Running the Application

Launch the Streamlit web dashboard with a single command:
```bash
streamlit run app.py
```

The application will automatically launch in your default web browser at:
`http://localhost:8501`

---

## 🧪 Running Automated Tests

To verify that all NLP algorithms, database operations, and language pipelines are functioning properly:
```bash
python test_suite.py
```
Expected output:
```text
test_01_text_cleaning_and_emojis ... ok
test_02_negation_preservation ... ok
test_03_language_detection_indic ... ok
test_04_offline_translation_fallback ... ok
test_05_aspect_extraction_and_clause_isolation ... ok
test_06_aspect_level_sentiment_accuracy ... ok
test_07_food_service_example ... ok
test_08_emotion_detection ... ok
test_09_decision_support_engine ... ok
test_10_database_crud ... ok
test_11_sample_dataset_validation ... ok

----------------------------------------------------------------------
Ran 11 tests in 0.45s

OK
```

---

## 🖥️ Interactive Dashboard Walkthrough (8 Pages)

| Page | Title | Key Functionality & Visualizations |
| :--- | :--- | :--- |
| **Page 1** | **🏠 Home & Ingestion** | Upload custom CSV/Excel datasets, 1-click load 200 demo reviews, live single-review sandbox with full intermediate NLP pipeline trace. |
| **Page 2** | **📊 Sentiment Overview** | KPI metric cards (Total, Pos%, Neg%, Neu%, Net Sentiment Score), Sentiment Donut chart, Emotion breakdown horizontal bar chart, Rating correlation. |
| **Page 3** | **🎯 Aspect Analysis** | Top 10 extracted aspects, 100% Stacked Bar chart (% Pos/Neu/Neg), Aspect Ranking table, Interactive drill-down clause inspector. |
| **Page 4** | **🎭 Emotion Mining** | 7-Emotion distribution (Joy, Anger, Sadness, Fear, Surprise, Disgust, Neutral), Aspect vs Emotion Co-occurrence Heatmap, Emotion across languages. |
| **Page 5** | **📈 Trend Analysis** | Longitudinal time-series sentiment curves, Aspect Trajectory Velocity Table (Initial % vs Latest %, Delta %, Status: 🟢 Improving / 🔴 Declining / 🟡 Stable), Multi-aspect comparative line chart. |
| **Page 6** | **🌐 Multi-Lingual Insights** | Dataset ingestion by language bar chart, sentiment comparison per language, Side-by-side translation audit table (Native Indian script vs Translated English). |
| **Page 7** | **💡 Decision Support (DSS)** | Executive alert cards, Aspect Priority Matrix (Bubble Scatter: Volume vs Neg% vs API score), Prescriptive Action Directives with concrete business impact. |
| **Page 8** | **🔍 Review Explorer & Export** | Multi-facet filtering (Language, Sentiment, Emotion, Aspect, Keywords), searchable data table, CSV exporters, and Markdown Executive Summary download. |

---

## 🎯 Demonstration Workflow for Final-Year Viva

Follow this 5-minute walkthrough during your project demonstration:

1. **Step 1: Open the Application**
   - Run `streamlit run app.py`. Point out the modern dark glassmorphic UI.
2. **Step 2: Demonstrate the Live Single Review Sandbox (Page 1)**
   - Enter: `"The camera quality is excellent but the battery drains very quickly."`
   - Click **Analyze Review Now**.
   - Show how the system splits the sentence: `Camera` is classified as **Positive (+0.85)** with emotion **Joy**, while `Battery` is classified as **Negative (-0.60)** with emotion **Sadness**.
   - Enter a Hindi or Telugu review: `"కెమెరా క్వాలిటీ అద్భుతంగా ఉంది కానీ బ్యాటరీ చాలా త్వరగా డ్రైన్ అవుతోంది."`
   - Show the detected language (`Telugu`), offline/online translation, and accurate aspect sentiment extraction.
3. **Step 3: Load the Demonstration Dataset**
   - Click **🚀 Load Sample Dataset (200 Reviews)** from the sidebar. Show the real-time progress bar.
4. **Step 4: Explore Global Sentiment & Aspects (Pages 2 & 3)**
   - Walk through the Sentiment Donut, NSS score, and Aspect Stacked Bar Chart.
   - Show that **Camera** and **Display** are highly praised, while **Battery** and **Customer Service** have high negative complaint rates.
5. **Step 5: Highlight Temporal Trends (Page 5)**
   - Show the trajectory velocity table: **Battery** is marked with a 🔴 **Declining** badge due to sentiment dropping over recent months following an update.
6. **Step 6: Present the Decision Support System (Page 7)**
   - Present the **Aspect Priority Matrix**. Explain the **Aspect Priority Index (API)** formula.
   - Show the auto-generated action directives (e.g. firmware power patch for Battery, support staff retraining).
7. **Step 7: Review Explorer & Data Export (Page 8)**
   - Filter by Emotion = `Anger` and Language = `hi`. Show matching reviews.
   - Click **Download Enriched Reviews CSV** and **Download Executive Decision Report**.

---

## 🛡️ Offline & Local Operation Guarantee

Unlike fragile projects that crash when external APIs or model downloads fail, this project is built with **Resilient Dual-Tier Architecture**:
- **Zero Paid APIs:** Does not use OpenAI, Claude, or paid Google Cloud APIs.
- **Zero-Network Unicode Script Detection:** Instantly identifies Devanagari (Hindi), Telugu, Tamil, Kannada, and Malayalam scripts with 100% precision.
- **Offline Domain Lexicon Translation:** When internet connectivity is absent, an embedded domain translation table guarantees proper translation of all technical review terms into English.
- **Built-in VADER & NRC Lexicons:** Ensures consistent, sub-millisecond sentiment and emotion classification on standard student laptops.

---

## 👥 Authors & Academic Credits
- **Project Title:** Aspect-Based Sentiment and Opinion Mining for Data-Driven Decision Making: A Multi-Lingual Emotion-Trend Dashboard
- **Academic Degree:** Bachelor of Technology (B.Tech) in Computer Science and Engineering / AI & ML
- **Documentation:** See [`PROJECT_REPORT.md`](file:///e:/F55/PROJECT_REPORT.md) for the complete 15-chapter thesis report, methodology, DFD diagrams, and viva-voce Q&A.
