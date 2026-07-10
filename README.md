# TimeFM Stock Forecasting Dashboard

An interactive, high-fidelity forecasting and analysis platform engineered to predict 3-year structural stock horizons. This application combines **Google's TimesFM** (Time Series Foundation Model) capabilities with **BigQuery ML pipeline compilation**, enabling seamless zero-shot forecasting of financial timeseries influenced by sentiment dynamics and macroeconomic indicators.

---

## 🚀 System Architecture

The dashboard is structured as a full-stack TypeScript application consisting of a responsive high-contrast React client and an Express middleware server:

```
[ React Client (Vite) ] 
       │
       ▼ (Fetch API / CORS Proxy)
[ Express Server (Node.js) ]
       │
       ├──► [ Gemini API / TimesFM Foundation Model ] (Baseline zero-shot forecast)
       │
       └─(Failover)─► [ High-Fidelity TimesFM Emulator ] (Robust mathematical simulation)
```

1. **Frontend**: Styled with **Tailwind CSS**, utilising **Framer Motion (`motion/react`)** for high-performance layout transitions and **Recharts** to render detailed time-series charts complete with historical lines, future projections, and shaded uncertainty confidence bands.
2. **Backend**: Custom Express server managing request orchestration, compiling BigQuery SQL, and executing fallback prediction models to protect critical user workflows.
3. **Failover Resilience**: Features automatic, transparent routing that falls back from remote model API endpoints to local high-fidelity mathematical emulators if upstream rate limits (such as Google GenAI 503 errors) are encountered.

---

## 💎 Core Features

- **Multi-Ticker Comparative Analysis**:
  - **Tesla (TSLA)**: Captures highly volatile tech-growth trends driven by media sentiment and media index tracking.
  - **JPMorgan Chase (JPM)**: Models macroeconomic-sensitive finance trends anchored to federal interest rate corridors.
- **Dynamic Parameter Optimization**: Customize historical lookback context lengths (patches), prediction horizons (up to 36 months / 3 years), confidence interval spans (e.g., 80% to 95%), and interest rate settings on the fly.
- **Developer Console Tabs**:
  - 🖥️ **BigQuery SQL**: Generates production-ready BigQuery ML SQL queries customized with current dashboard hyperparameters.
  - 🐍 **google_timesfm.py**: Standalone Python pipeline leveraging `google_timesfm` and `google.cloud.bigquery` to fetch data, generate forecasts, and export outputs.
  - 🧪 **timesfm_sandbox.py**: Standalone, lightweight simulation notebook to run rapid offline zero-shot forecasting.
  - 📜 **Terminal Stream**: Real-time console logs rendering execution steps, pipeline metrics, and system statuses.
  - 💡 **Analysis & Explanations**: Rich text-based breakdown generated directly from the historical dataset and forecasted parameters.

---

## 📂 Standalone TimeFM Python Pipeline

To run the pipeline locally or deploy it to a Google Cloud Run function, use the compiled Python script below (also exportable from the developer tab):

```python
import google_timesfm
import pandas as pd
from google.cloud import bigquery

# 1. Pull the synthesized Stock + Sentiment data from BigQuery
client = bigquery.Client()
query = """
    SELECT date, close_price, x_sentiment_score, fed_interest_rate 
    FROM `your_project.market_intelligence.multimodal_tsla_jpm`
    ORDER BY date ASC
"""
df = client.query(query).to_dataframe()

# 2. Initialize Google's TimesFM Model
tfm = google_timesfm.TimesFm(
    context_len=512,       # Historical lookback windows
    horizon_len=36,        # Predicting 36 months forward (3 years)
    input_dim=1,
    backend="gpu"
)
tfm.load_from_checkpoint(repo_id="google/timesfm-1.0-200m")

# 3. Generate baseline zero-shot forecast
# (Prices are reshaped into the expected [Batch, Time, Dim] array format)
forecast_input = df['close_price'].values.reshape(1, -1, 1)
point_predictions, experimental_parameters = tfm.forecast(forecast_input)

print("TimesFM 3-Year Structural Base Forecast Generated successfully.")
# 4. Export results back to Google Sheets via df.to_excel/gspread for dashboarding
```

---

## 🛠️ Development & Production Build Instructions

### Installation

Prior to launching the environment, make sure to install all project dependencies:

```bash
npm install
```

### Run the Development Server

Execute the full-stack development workspace, mounting Vite assets under the Node.js Express proxy:

```bash
npm run dev
```
The application will launch on port `3000` (`http://localhost:3000`).

### Production Build

Compile client-side assets to `/dist` and bundle the Express server into a standalone, optimized CommonJS file:

```bash
npm run build
```

This triggers `vite build` followed by an `esbuild` script to bundle `/server.ts` into a self-contained runtime entrypoint `dist/server.cjs`, preventing native module relative import collisions.

### Production Start

Run the optimized production-ready bundle:

```bash
npm run start
```
