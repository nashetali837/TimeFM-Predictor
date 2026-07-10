import { useState, useEffect } from "react";
import {
  Play,
  Database,
  Terminal,
  FileText,
  FileSpreadsheet,
  User,
  LogOut,
  Sliders,
  TrendingUp,
  TrendingDown,
  Info,
  ExternalLink,
  CheckCircle,
  AlertCircle,
  Loader2,
  Copy,
  ChevronRight,
  DatabaseBackup,
  Layers,
  Sparkles
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from "recharts";
import { HISTORICAL_DATA } from "./data";
import { StockDataPoint, ForecastParams, ForecastResponse } from "./types";
import {
  initAuth,
  googleSignIn,
  logoutUser,
  exportForecastToGoogleSheets,
  ExportResult
} from "./firebase";
import { User as FirebaseUser } from "firebase/auth";

export default function App() {
  // Ticker and multi-series selection mode
  const [selectedTicker, setSelectedTicker] = useState<"JPM" | "TSLA">("JPM");
  const [tickerViewMode, setTickerViewMode] = useState<"both" | "JPM" | "TSLA">("both");
  
  // Terminal tabs
  const [activeTerminalTab, setActiveTerminalTab] = useState<"sql" | "terminal" | "explanation" | "python" | "bigquery_py">("sql");
  const [copiedQuery, setCopiedQuery] = useState(false);
  const [copiedPython, setCopiedPython] = useState(false);
  const [copiedBigQueryPython, setCopiedBigQueryPython] = useState(false);

  // TimesFM Hyperparameters
  const [horizon, setHorizon] = useState<number>(36);
  const [confidenceLevel, setConfidenceLevel] = useState<number>(0.85);
  const [jpmSentiment, setJpmSentiment] = useState<number>(0.3);
  const [tslaSentiment, setTslaSentiment] = useState<number>(0.7);
  const [fedInterestRate, setFedInterestRate] = useState<number>(2.75);
  const contextWindow = 1024; // Lookback window length

  // Core Forecasting Data State
  const [forecastData, setForecastData] = useState<StockDataPoint[]>([]);
  const [sqlQuery, setSqlQuery] = useState<string>("");
  const [pythonCode, setPythonCode] = useState<string>("");
  const [bigQueryPythonCode, setBigQueryPythonCode] = useState<string>("");
  const [logs, setLogs] = useState<string[]>([]);
  const [explanation, setExplanation] = useState<string>("");
  const [isForecasting, setIsForecasting] = useState<boolean>(false);

  // Authentication & Google Sheets State
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncResult, setSyncResult] = useState<ExportResult | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Initialize Auth listener on mount
  useEffect(() => {
    initAuth(
      (currentUser, currentToken) => {
        setUser(currentUser);
        setToken(currentToken);
      },
      () => {
        setUser(null);
        setToken(null);
      }
    );
  }, []);

  // Trigger initial forecast or parameter recalculation
  useEffect(() => {
    runForecast();
  }, [horizon, confidenceLevel, jpmSentiment, tslaSentiment, fedInterestRate]);

  // Handle ticker selector change
  const handleTickerModeChange = (mode: "both" | "JPM" | "TSLA") => {
    setTickerViewMode(mode);
    if (mode === "JPM") {
      setSelectedTicker("JPM");
    } else if (mode === "TSLA") {
      setSelectedTicker("TSLA");
    }
  };

  // Run BigQuery ML forecasting simulator
  const runForecast = async () => {
    setIsForecasting(true);
    setSyncResult(null); // Reset sheet sync
    setActiveTerminalTab("terminal");
    setLogs([
      `[INFO] [${new Date().toISOString()}] Initializing BigQuery job pipeline: timesfm-finance-prod`,
      `[INFO] [${new Date().toISOString()}] Tuning model attention parameters...`,
      `[INFO] [${new Date().toISOString()}] Horizon=${horizon}m, Confidence=${(confidenceLevel*100).toFixed(0)}%, context_window=${contextWindow}`,
    ]);

    let response: Response | null = null;
    let lastError: Error | null = null;
    const maxRetries = 3;
    let attempt = 0;

    while (attempt < maxRetries) {
      try {
        response = await fetch("/api/forecast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            horizon,
            context_window: contextWindow,
            confidence_level: confidenceLevel,
            jpm_sentiment_score: jpmSentiment,
            tsla_sentiment_score: tslaSentiment,
            fed_interest_rate: fedInterestRate,
          } as ForecastParams),
        });

        if (response.ok) {
          const contentType = response.headers.get("content-type");
          if (contentType && contentType.includes("application/json")) {
            break; // Success! JSON received
          } else {
            const text = await response.text();
            throw new Error(`Expected JSON but received: ${text.slice(0, 100)}...`);
          }
        } else {
          const text = await response.text();
          throw new Error(`HTTP ${response.status} - ${text.slice(0, 100)}...`);
        }
      } catch (err: any) {
        attempt++;
        lastError = err;
        if (attempt < maxRetries) {
          setLogs((prev) => [
            ...prev,
            `[WARN] [${new Date().toISOString()}] Connection attempt ${attempt} failed: ${err.message}. Retrying in 2 seconds...`,
          ]);
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }
    }

    try {
      if (!response || !response.ok) {
        throw lastError || new Error("Failed to contact the forecasting server after multiple retries.");
      }

      const data: ForecastResponse = await response.json();
      if (data.success) {
        setForecastData(data.forecasts);
        setSqlQuery(data.sql_query);
        setExplanation(data.explanation);
        if (data.python_code) {
          setPythonCode(data.python_code);
        }
        if (data.bigquery_python_code) {
          setBigQueryPythonCode(data.bigquery_python_code);
        }

        // Simulated real-time log output stream
        let logIndex = 0;
        const intervalId = setInterval(() => {
          if (logIndex < data.logs.length) {
            setLogs((prev) => [...prev, data.logs[logIndex]]);
            logIndex++;
          } else {
            clearInterval(intervalId);
            setIsForecasting(false);
            setActiveTerminalTab("sql");
          }
        }, 150);
      } else {
        throw new Error("Forecasting engine failed.");
      }
    } catch (err: any) {
      console.error(err);
      setLogs((prev) => [...prev, `[ERROR] Connection failed: ${err.message}`]);
      setIsForecasting(false);
    }
  };

  // Auth logins
  const handleSignIn = async () => {
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setSyncError(null);
      }
    } catch (err: any) {
      setSyncError(`Authentication failed: ${err.message}`);
    }
  };

  const handleSignOut = async () => {
    await logoutUser();
    setUser(null);
    setToken(null);
    setSyncResult(null);
  };

  // Export resulting forecast values to Google Sheets
  const handleSyncSheets = async () => {
    if (!token) {
      handleSignIn();
      return;
    }
    setIsSyncing(true);
    setSyncError(null);
    setSyncResult(null);

    try {
      // If view mode is "both", we export the currently active selected ticker to Sheets
      const targetTicker = selectedTicker;
      const result = await exportForecastToGoogleSheets(
        token,
        HISTORICAL_DATA.filter((d) => d.ticker === targetTicker),
        forecastData.filter((d) => d.ticker === targetTicker)
      );
      setSyncResult(result);
    } catch (err: any) {
      console.error(err);
      setSyncError(err.message || "Spreadsheet synchronization failed.");
    } finally {
      setIsSyncing(false);
    }
  };

  // Copy SQL statement to clipboard
  const copyQueryToClipboard = () => {
    navigator.clipboard.writeText(sqlQuery);
    setCopiedQuery(true);
    setTimeout(() => setCopiedQuery(false), 2000);
  };

  // Copy Python code to clipboard
  const copyPythonToClipboard = () => {
    navigator.clipboard.writeText(pythonCode);
    setCopiedPython(true);
    setTimeout(() => setCopiedPython(false), 2000);
  };

  // Copy BigQuery Python code to clipboard
  const copyBigQueryPythonToClipboard = () => {
    navigator.clipboard.writeText(bigQueryPythonCode);
    setCopiedBigQueryPython(true);
    setTimeout(() => setCopiedBigQueryPython(false), 2000);
  };

  // Prepare Chart Series data
  const allDates = Array.from(
    new Set([
      ...HISTORICAL_DATA.map((d) => d.date),
      ...forecastData.map((d) => d.date),
    ])
  ).sort();

  const chartData = allDates.map((date) => {
    const jpmHist = HISTORICAL_DATA.find((d) => d.date === date && d.ticker === "JPM");
    const tslaHist = HISTORICAL_DATA.find((d) => d.date === date && d.ticker === "TSLA");
    const jpmFore = forecastData.find((d) => d.date === date && d.ticker === "JPM");
    const tslaFore = forecastData.find((d) => d.date === date && d.ticker === "TSLA");

    return {
      date,
      // JPM data
      jpm_historical: jpmHist?.close_price,
      jpm_forecast: jpmFore?.close_price,
      jpm_bear: jpmFore?.bear_case,
      jpm_bull: jpmFore?.bull_case,
      // TSLA data
      tsla_historical: tslaHist?.close_price,
      tsla_forecast: tslaFore?.close_price,
      tsla_bear: tslaFore?.bear_case,
      tsla_bull: tslaFore?.bull_case,
    };
  });

  // Calculate dynamic forecast metrics for summary cards
  const jpmForecastList = forecastData.filter((d) => d.ticker === "JPM");
  const tslaForecastList = forecastData.filter((d) => d.ticker === "TSLA");

  const jpmFinalVal = jpmForecastList.length > 0 ? jpmForecastList[jpmForecastList.length - 1].close_price : 248.50;
  const jpmFinalBear = jpmForecastList.length > 0 ? jpmForecastList[jpmForecastList.length - 1].bear_case : 210.20;
  const jpmFinalBull = jpmForecastList.length > 0 ? jpmForecastList[jpmForecastList.length - 1].bull_case : 282.15;

  const tslaFinalVal = tslaForecastList.length > 0 ? tslaForecastList[tslaForecastList.length - 1].close_price : 412.10;
  const tslaFinalBear = tslaForecastList.length > 0 ? tslaForecastList[tslaForecastList.length - 1].bear_case : 195.40;
  const tslaFinalBull = tslaForecastList.length > 0 ? tslaForecastList[tslaForecastList.length - 1].bull_case : 638.90;

  // Percentage changes from baseline values of June 2026 (JPM: 263.50, TSLA: 324.20)
  const jpmPctChange = ((jpmFinalVal - 263.50) / 263.50) * 100;
  const tslaPctChange = ((tslaFinalVal - 324.20) / 324.20) * 100;

  return (
    <div className="bg-bg text-text-p min-h-screen font-sans flex flex-col selection:bg-accent/20">
      
      {/* 1. Brand Header */}
      <header className="bg-surface border-b border-border h-16 px-6 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 bg-accent rounded-md flex items-center justify-center font-bold text-bg text-sm tracking-tight shadow-md select-none">
            T
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-white">
              TimesFM 2.5 <span className="font-light opacity-60 text-text-s text-sm ml-0.5">Predictor</span>
            </span>
          </div>
        </div>

        {/* Global Live Status Pills */}
        <div className="hidden md:flex items-center gap-3">
          <div className="px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-accent/10 border border-accent/30 text-accent animate-pulse">
            Build Mode Active
          </div>
          <div className="px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-white/5 border border-border text-text-s">
            BigQuery ML: Connected
          </div>
          {user ? (
            <div className="px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" /> Sheets Connected
            </div>
          ) : (
            <div className="px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-white/5 border border-border text-text-s">
              Sheets API: Linked
            </div>
          )}
        </div>

        {/* Google Authentication Section */}
        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-2 bg-surface border border-border rounded-lg px-2.5 py-1.5 shadow-sm text-xs">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || "User"}
                  className="w-5 h-5 rounded-full border border-accent/30"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-5 h-5 rounded-full bg-accent flex items-center justify-center text-[10px] font-bold text-bg">
                  {user.displayName?.charAt(0) || "U"}
                </div>
              )}
              <span className="text-text-s font-medium max-w-[100px] truncate hidden sm:inline-block">
                {user.displayName}
              </span>
              <button
                onClick={handleSignOut}
                title="Sign out of Google"
                className="text-text-s hover:text-red-400 transition-colors ml-1"
                id="logout-btn"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              onClick={handleSignIn}
              className="flex items-center gap-1.5 bg-[#1f2937] hover:bg-[#2d3748] border border-border text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-all"
              id="signin-btn"
            >
              <User className="w-3.5 h-3.5 text-accent" />
              <span>Workspace Sync</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Main Workspace Layout */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-0">
        
        {/* SIDEBAR: Controls & Hyperparameter Tuning */}
        <aside className="lg:col-span-3 bg-surface border-r border-border p-6 flex flex-col gap-8">
          
          {/* Ticker Selector */}
          <div>
            <div className="text-[10px] uppercase tracking-wider text-text-s font-bold mb-4">
              Workspace Assets
            </div>
            <div className="control-item">
              <label className="text-xs text-text-s block mb-2 font-medium">
                Ticker Selection Mode
              </label>
              <select
                value={tickerViewMode}
                onChange={(e) => handleTickerModeChange(e.target.value as any)}
                className="w-full bg-bg border border-border p-2.5 rounded-lg text-text-p text-xs focus:outline-none focus:border-accent transition-all cursor-pointer"
                id="ticker-view-dropdown"
              >
                <option value="both">JPM / TSLA (Multi-Series)</option>
                <option value="JPM">JPM only</option>
                <option value="TSLA">TSLA only</option>
              </select>
            </div>
          </div>

          {/* Model Config Section */}
          <div className="flex flex-col gap-6">
            <div className="text-[10px] uppercase tracking-wider text-text-s font-bold">
              Model Configuration
            </div>

            {/* Slider 1: Forecast Horizon */}
            <div className="control-item">
              <div className="flex justify-between items-center text-xs text-text-s mb-1.5">
                <span>Forecast Horizon</span>
                <span className="font-mono text-accent font-semibold">{horizon} Months</span>
              </div>
              <input
                type="range"
                min="12"
                max="48"
                step="6"
                value={horizon}
                onChange={(e) => setHorizon(parseInt(e.target.value))}
                className="w-full accent-accent h-1 bg-border rounded-lg cursor-pointer"
                id="horizon-range-sidebar"
              />
              <div className="flex justify-between text-[9px] text-text-s font-mono mt-1">
                <span>1 Year</span>
                <span>2.5 Years</span>
                <span>4 Years</span>
              </div>
            </div>

            {/* Slider 2: Confidence Level */}
            <div className="control-item">
              <div className="flex justify-between items-center text-xs text-text-s mb-1.5">
                <span>Confidence Level</span>
                <span className="font-mono text-accent font-semibold">{(confidenceLevel * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min="0.50"
                max="0.95"
                step="0.05"
                value={confidenceLevel}
                onChange={(e) => setConfidenceLevel(parseFloat(e.target.value))}
                className="w-full accent-accent h-1 bg-border rounded-lg cursor-pointer"
                id="confidence-range-sidebar"
              />
              {/* Geometric visualizer block for Confidence */}
              <div className="h-1 bg-border rounded-full mt-2.5 overflow-hidden">
                <div
                  className="h-full bg-accent rounded-full transition-all duration-300"
                  style={{ width: `${confidenceLevel * 100}%` }}
                />
              </div>
            </div>

            {/* Dynamic Sentiment Tuning Controls */}
            <div className="control-item">
              <div className="flex justify-between items-center text-xs text-text-s mb-1.5">
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-accent" />
                  <span>JPM Media Sentiment</span>
                </span>
                <span className="font-mono text-jpm font-bold">{jpmSentiment > 0 ? "+" : ""}{jpmSentiment.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min="-1.0"
                max="1.0"
                step="0.1"
                value={jpmSentiment}
                onChange={(e) => setJpmSentiment(parseFloat(e.target.value))}
                className="w-full accent-accent h-1 bg-border rounded-lg cursor-pointer"
                id="jpm-sentiment-sidebar"
              />
            </div>

            <div className="control-item">
              <div className="flex justify-between items-center text-xs text-text-s mb-1.5">
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-accent" />
                  <span>TSLA Media Sentiment</span>
                </span>
                <span className="font-mono text-tsla font-bold">{tslaSentiment > 0 ? "+" : ""}{tslaSentiment.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min="-1.0"
                max="1.0"
                step="0.1"
                value={tslaSentiment}
                onChange={(e) => setTslaSentiment(parseFloat(e.target.value))}
                className="w-full accent-accent h-1 bg-border rounded-lg cursor-pointer"
                id="tsla-sentiment-sidebar"
              />
            </div>

            {/* Federal Reserve Rate Controls */}
            <div className="control-item">
              <div className="flex justify-between items-center text-xs text-text-s mb-1.5">
                <span>Fed Funds Rate</span>
                <span className="font-mono text-accent font-semibold">{fedInterestRate.toFixed(2)}%</span>
              </div>
              <input
                type="range"
                min="0.0"
                max="7.0"
                step="0.25"
                value={fedInterestRate}
                onChange={(e) => setFedInterestRate(parseFloat(e.target.value))}
                className="w-full accent-accent h-1 bg-border rounded-lg cursor-pointer"
                id="fed-rate-sidebar"
              />
            </div>
          </div>

          {/* Model Optimization CTA */}
          <div className="mt-auto">
            <button
              onClick={runForecast}
              disabled={isForecasting}
              className="w-full bg-[#1e293b] hover:bg-bg border border-border hover:border-accent text-white text-xs font-semibold py-3 px-4 rounded-lg flex items-center justify-center gap-2 cursor-pointer transition-all shadow-md active:scale-[0.98]"
              id="run-forecast-btn-sidebar"
            >
              {isForecasting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-accent" />
                  <span>Computing Patches...</span>
                </>
              ) : (
                <>
                  <DatabaseBackup className="w-4 h-4 text-accent" />
                  <span>Re-Compile Target Vectors</span>
                </>
              )}
            </button>
          </div>

          {/* Geometric Accent Box: Antigravity Agent */}
          <div className="bg-[#1e293b]/50 border border-dashed border-accent/30 p-3 rounded-lg">
            <div className="text-[11px] font-bold text-accent mb-1 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-accent rounded-full animate-ping" />
              <span>Antigravity Agent</span>
            </div>
            <div className="text-[10px] text-text-s leading-relaxed">
              Monitoring BigQuery job IDs and piping target vectors to Sheets...
            </div>
          </div>
        </aside>

        {/* MAIN BODY DASHBOARD */}
        <main className="lg:col-span-9 bg-bg p-6 flex flex-col gap-6 overflow-y-auto">
          
          {/* STATS GRID */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* JPM STAT CARD */}
            <div className="bg-surface border border-border p-5 rounded-xl flex flex-col justify-between hover:border-jpm/30 transition-colors">
              <span className="text-[11px] font-semibold text-text-s tracking-wide uppercase">
                Projected JPM Target
              </span>
              <div className="flex items-baseline justify-between mt-3">
                <span className="text-2xl font-bold text-jpm tracking-tight font-sans">
                  ${jpmFinalVal.toFixed(2)}
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-jpm/10 text-jpm font-mono">
                  {jpmPctChange > 0 ? "+" : ""}{jpmPctChange.toFixed(1)}%
                </span>
              </div>
              <p className="text-[10px] text-text-s mt-2">
                At Month {horizon} Timeline horizon
              </p>
            </div>

            {/* TSLA STAT CARD */}
            <div className="bg-surface border border-border p-5 rounded-xl flex flex-col justify-between hover:border-tsla/30 transition-colors">
              <span className="text-[11px] font-semibold text-text-s tracking-wide uppercase">
                Projected TSLA Target
              </span>
              <div className="flex items-baseline justify-between mt-3">
                <span className="text-2xl font-bold text-tsla tracking-tight font-sans">
                  ${tslaFinalVal.toFixed(2)}
                </span>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-tsla/10 text-tsla font-mono">
                  {tslaPctChange > 0 ? "+" : ""}{tslaPctChange.toFixed(1)}%
                </span>
              </div>
              <p className="text-[10px] text-text-s mt-2">
                At Month {horizon} Timeline horizon
              </p>
            </div>

            {/* VARIANCE ENVELOPE STATUS */}
            <div className="bg-surface border border-border p-5 rounded-xl flex flex-col justify-between hover:border-accent/30 transition-colors">
              <span className="text-[11px] font-semibold text-text-s tracking-wide uppercase">
                Model Variance Envelope
              </span>
              <div className="flex items-baseline justify-between mt-3">
                <span className="text-2xl font-bold text-white tracking-tight">
                  {confidenceLevel >= 0.85 ? "Stable" : "High Volatility"}
                </span>
                <span className="text-[10px] font-semibold text-text-s font-mono uppercase">
                  TimesFM 2.5
                </span>
              </div>
              <p className="text-[10px] text-text-s mt-2">
                Confidence probability set at {(confidenceLevel * 100).toFixed(0)}%
              </p>
            </div>
          </div>

          {/* CHART CONTAINER */}
          <div className="bg-surface border border-border rounded-xl p-5 shadow-sm flex flex-col">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <span className="text-xs font-semibold text-accent uppercase tracking-wider font-mono">
                  AI.FORECAST
                </span>
                <h2 className="text-base font-bold text-white tracking-tight">
                  TimesFM Forecasting Matrix
                </h2>
              </div>

              {/* Dynamic Legend */}
              <div className="flex items-center gap-4 text-xs font-mono">
                {(tickerViewMode === "both" || tickerViewMode === "JPM") && (
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 bg-jpm rounded-sm inline-block" />
                    <span className="text-text-s">JPM</span>
                  </span>
                )}
                {(tickerViewMode === "both" || tickerViewMode === "TSLA") && (
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 bg-tsla rounded-sm inline-block" />
                    <span className="text-text-s">TSLA</span>
                  </span>
                )}
              </div>
            </div>

            {/* Recharts chart area */}
            <div className="h-[280px] w-full" id="chart-wrapper">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 5, left: -25, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorJpm" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4ade80" stopOpacity={0.1} />
                      <stop offset="95%" stopColor="#4ade80" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="colorTsla" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.1} />
                      <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} opacity={0.3} />
                  <XAxis
                    dataKey="date"
                    stroke="#475569"
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    domain={[100, 550]}
                    stroke="#475569"
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(val) => `$${val}`}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data: any = payload[0].payload;
                        return (
                          <div className="bg-[#0f172a] border border-[#334155] p-3 rounded-lg shadow-xl font-mono text-[10px] text-text-p space-y-1.5 max-w-[250px]">
                            <p className="text-text-s font-bold border-b border-[#334155] pb-1 flex justify-between">
                              <span>Timeline:</span>
                              <span className="text-white">{data.date}</span>
                            </p>
                            
                            {/* JPM rendering on Tooltip */}
                            {(tickerViewMode === "both" || tickerViewMode === "JPM") && (
                              <div className="border-b border-[#1e293b] pb-1 space-y-0.5">
                                <p className="text-jpm font-bold uppercase">JPM Chase</p>
                                <p className="flex justify-between text-white">
                                  <span>Price:</span>
                                  <span>${(data.jpm_historical || data.jpm_forecast || 0).toFixed(2)}</span>
                                </p>
                                {data.jpm_forecast && (
                                  <p className="flex justify-between text-text-s text-[9px]">
                                    <span>Bands:</span>
                                    <span>${data.jpm_bear?.toFixed(2)} - ${data.jpm_bull?.toFixed(2)}</span>
                                  </p>
                                )}
                              </div>
                            )}

                            {/* TSLA rendering on Tooltip */}
                            {(tickerViewMode === "both" || tickerViewMode === "TSLA") && (
                              <div className="pt-0.5 space-y-0.5">
                                <p className="text-tsla font-bold uppercase">TSLA Motors</p>
                                <p className="flex justify-between text-white">
                                  <span>Price:</span>
                                  <span>${(data.tsla_historical || data.tsla_forecast || 0).toFixed(2)}</span>
                                </p>
                                {data.tsla_forecast && (
                                  <p className="flex justify-between text-text-s text-[9px]">
                                    <span>Bands:</span>
                                    <span>${data.tsla_bear?.toFixed(2)} - ${data.tsla_bull?.toFixed(2)}</span>
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  
                  {/* Confidence Volatility shaded bands */}
                  {(tickerViewMode === "both" || tickerViewMode === "JPM") && (
                    <Area
                      type="monotone"
                      dataKey="jpm_bull"
                      stroke="none"
                      fill="url(#colorJpm)"
                      connectNulls
                    />
                  )}
                  {(tickerViewMode === "both" || tickerViewMode === "TSLA") && (
                    <Area
                      type="monotone"
                      dataKey="tsla_bull"
                      stroke="none"
                      fill="url(#colorTsla)"
                      connectNulls
                    />
                  )}

                  {/* JPM Lines */}
                  {(tickerViewMode === "both" || tickerViewMode === "JPM") && (
                    <Line
                      type="monotone"
                      dataKey="jpm_historical"
                      stroke="#4ade80"
                      strokeWidth={1.5}
                      dot={false}
                      opacity={0.6}
                    />
                  )}
                  {(tickerViewMode === "both" || tickerViewMode === "JPM") && (
                    <Line
                      type="monotone"
                      dataKey="jpm_forecast"
                      stroke="#4ade80"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  )}

                  {/* TSLA Lines */}
                  {(tickerViewMode === "both" || tickerViewMode === "TSLA") && (
                    <Line
                      type="monotone"
                      dataKey="tsla_historical"
                      stroke="#f43f5e"
                      strokeWidth={1.5}
                      dot={false}
                      opacity={0.6}
                    />
                  )}
                  {(tickerViewMode === "both" || tickerViewMode === "TSLA") && (
                    <Line
                      type="monotone"
                      dataKey="tsla_forecast"
                      stroke="#f43f5e"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* LOWER SECTION: Summary table & interactive console side-by-side */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            
            {/* Left side (5/12): Dynamic Data Table */}
            <div className="xl:col-span-5 flex flex-col gap-6">
              <div className="bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
                <div className="p-4 border-b border-border bg-surface/50">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">
                    Horizon Forecasting Matrix
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse font-sans text-xs">
                    <thead>
                      <tr className="border-b border-border text-text-s">
                        <th className="p-3 text-[10px] uppercase font-bold tracking-wider">Ticker</th>
                        <th className="p-3 text-[10px] uppercase font-bold tracking-wider">Horizon</th>
                        <th className="p-3 text-[10px] uppercase font-bold tracking-wider">Forecast Target</th>
                        <th className="p-3 text-[10px] uppercase font-bold tracking-wider">Bear Case</th>
                        <th className="p-3 text-[10px] uppercase font-bold tracking-wider">Bull Case</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-white/5 hover:bg-white/5 transition-colors">
                        <td className="p-3 font-semibold text-jpm">JPM</td>
                        <td className="p-3 text-text-s font-mono">{horizon} Months</td>
                        <td className="p-3 font-mono font-semibold">${jpmFinalVal.toFixed(2)}</td>
                        <td className="p-3 font-mono text-text-s">${jpmFinalBear.toFixed(2)}</td>
                        <td className="p-3 font-mono text-text-s">${jpmFinalBull.toFixed(2)}</td>
                      </tr>
                      <tr className="border-b border-white/5 hover:bg-white/5 transition-colors">
                        <td className="p-3 font-semibold text-tsla">TSLA</td>
                        <td className="p-3 text-text-s font-mono">{horizon} Months</td>
                        <td className="p-3 font-mono font-semibold">${tslaFinalVal.toFixed(2)}</td>
                        <td className="p-3 font-mono text-text-s">${tslaFinalBear.toFixed(2)}</td>
                        <td className="p-3 font-mono text-text-s">${tslaFinalBull.toFixed(2)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Google Sheets Sync Controls Card */}
              <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
                <div className="flex items-start gap-3.5">
                  <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-lg flex items-center justify-center">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div className="flex-1">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wide">
                      Google Sheets Integration
                    </h4>
                    <p className="text-[11px] text-text-s mt-1 leading-relaxed">
                      Automatically stream 36-month zero-shot predictions directly into formatted spreadsheets on Google Drive.
                    </p>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {user ? (
                        <button
                          onClick={handleSyncSheets}
                          disabled={isSyncing || isForecasting}
                          className="bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] disabled:bg-emerald-800 disabled:opacity-60 text-white text-[11px] font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer transition-all"
                          id="sync-sheets-btn-lower"
                        >
                          {isSyncing ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Syncing...</span>
                            </>
                          ) : (
                            <>
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                              <span>Sync to Sheets</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <button
                          onClick={handleSignIn}
                          className="bg-[#1f2937] hover:bg-[#2d3748] text-white text-[11px] font-semibold px-3 py-2 rounded-lg flex items-center gap-1.5 border border-border"
                          id="auth-sheets-btn-lower"
                        >
                          <User className="w-3.5 h-3.5 text-accent" />
                          <span>Link Google Sheets</span>
                        </button>
                      )}
                    </div>

                    {/* Sync Success state */}
                    {syncResult && (
                      <div className="mt-3.5 p-3 bg-emerald-500/5 border border-emerald-500/20 rounded-lg flex flex-col gap-2">
                        <span className="text-[10px] text-emerald-400 font-mono font-semibold flex items-center gap-1">
                          <CheckCircle className="w-3.5 h-3.5" /> Streamed successfully to GDrive
                        </span>
                        <a
                          href={syncResult.spreadsheetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] text-accent font-medium hover:underline flex items-center gap-1"
                        >
                          <span>Open Spreadsheet ({syncResult.title})</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}

                    {/* Sync Error state */}
                    {syncError && (
                      <div className="mt-3.5 p-2 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-[10px] flex items-center gap-1.5 font-mono">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{syncError}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right side (7/12): BigQuery Interactive Code Editor Console */}
            <div className="xl:col-span-7 flex flex-col bg-surface border border-border rounded-xl overflow-hidden shadow-sm min-h-[300px]">
              
              {/* Tab Header Controls */}
              <div className="bg-[#1e293b]/50 border-b border-border px-4 flex items-center justify-between">
                <div className="flex gap-2">
                  <button
                    onClick={() => setActiveTerminalTab("sql")}
                    className={`py-3 px-3 text-[11px] font-medium font-mono border-b-2 transition-all flex items-center gap-1.5 ${
                      activeTerminalTab === "sql"
                        ? "text-accent border-accent font-semibold"
                        : "text-text-s border-transparent hover:text-text-p"
                    }`}
                    id="tab-sql-btn-lower"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    BigQuery_ML.sql
                  </button>
                  <button
                    onClick={() => setActiveTerminalTab("python")}
                    className={`py-3 px-3 text-[11px] font-medium font-mono border-b-2 transition-all flex items-center gap-1.5 ${
                      activeTerminalTab === "python"
                        ? "text-accent border-accent font-semibold"
                        : "text-text-s border-transparent hover:text-text-p"
                    }`}
                    id="tab-python-btn-lower"
                  >
                    <FileText className="w-3.5 h-3.5 text-amber-500" />
                    timesfm_sandbox.py
                  </button>
                  <button
                    onClick={() => setActiveTerminalTab("bigquery_py")}
                    className={`py-3 px-3 text-[11px] font-medium font-mono border-b-2 transition-all flex items-center gap-1.5 ${
                      activeTerminalTab === "bigquery_py"
                        ? "text-accent border-accent font-semibold"
                        : "text-text-s border-transparent hover:text-text-p"
                    }`}
                    id="tab-bigquery-py-btn-lower"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-accent animate-pulse" />
                    google_timesfm.py
                  </button>
                  <button
                    onClick={() => setActiveTerminalTab("terminal")}
                    className={`py-3 px-3 text-[11px] font-medium font-mono border-b-2 transition-all flex items-center gap-1.5 ${
                      activeTerminalTab === "terminal"
                        ? "text-accent border-accent font-semibold"
                        : "text-text-s border-transparent hover:text-text-p"
                    }`}
                    id="tab-terminal-btn-lower"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    Inference Logs
                  </button>
                  <button
                    onClick={() => setActiveTerminalTab("explanation")}
                    className={`py-3 px-3 text-[11px] font-medium font-mono border-b-2 transition-all flex items-center gap-1.5 ${
                      activeTerminalTab === "explanation"
                        ? "text-accent border-accent font-semibold"
                        : "text-text-s border-transparent hover:text-text-p"
                    }`}
                    id="tab-explanation-btn-lower"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Model Explanation
                  </button>
                </div>

                {activeTerminalTab === "sql" && (
                  <button
                    onClick={copyQueryToClipboard}
                    className="p-1.5 rounded text-text-s hover:text-text-p hover:bg-white/5 transition-colors"
                    title="Copy SQL Query"
                    id="copy-sql-btn-lower"
                  >
                    {copiedQuery ? (
                      <span className="text-[10px] text-accent font-mono font-medium">Copied!</span>
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}

                 {activeTerminalTab === "python" && (
                  <button
                    onClick={copyPythonToClipboard}
                    className="p-1.5 rounded text-text-s hover:text-text-p hover:bg-white/5 transition-colors"
                    title="Copy Python Code"
                    id="copy-python-btn-lower"
                  >
                    {copiedPython ? (
                      <span className="text-[10px] text-accent font-mono font-medium">Copied!</span>
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}

                {activeTerminalTab === "bigquery_py" && (
                  <button
                    onClick={copyBigQueryPythonToClipboard}
                    className="p-1.5 rounded text-text-s hover:text-text-p hover:bg-white/5 transition-colors"
                    title="Copy Google TimesFM Code"
                    id="copy-bigquery-py-btn-lower"
                  >
                    {copiedBigQueryPython ? (
                      <span className="text-[10px] text-accent font-mono font-medium">Copied!</span>
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>

              {/* Console Output Code Block */}
              <div className="flex-1 p-4 overflow-auto font-mono text-[11px] bg-[#0c1017]">
                {activeTerminalTab === "sql" && (
                  <div className="text-gray-300 leading-relaxed whitespace-pre select-all">
                    {sqlQuery ? (
                      sqlQuery.split("\n").map((line, index) => (
                        <div key={index} className="flex gap-4">
                          <span className="text-[#334155] select-none w-4 text-right">{index + 1}</span>
                          <span>{line}</span>
                        </div>
                      ))
                    ) : (
                      <span className="text-[#475569] italic">No compiled BigQuery forecast statement found.</span>
                    )}
                  </div>
                )}

                {activeTerminalTab === "python" && (
                  <div className="text-gray-300 leading-relaxed whitespace-pre select-all">
                    {pythonCode ? (
                      pythonCode.split("\n").map((line, index) => {
                        let colorClass = "text-gray-300";
                        if (line.trim().startsWith("#")) colorClass = "text-slate-500 italic";
                        else if (line.includes("print(") || line.includes("import ") || line.includes("def ") || line.includes("return ")) colorClass = "text-amber-400 font-semibold";
                        
                        return (
                          <div key={index} className="flex gap-4">
                            <span className="text-[#334155] select-none w-4 text-right">{index + 1}</span>
                            <span className={colorClass}>{line}</span>
                          </div>
                        );
                      })
                    ) : (
                      <span className="text-[#475569] italic">No Python script compiled.</span>
                    )}
                  </div>
                )}

                {activeTerminalTab === "bigquery_py" && (
                  <div className="text-gray-300 leading-relaxed whitespace-pre select-all">
                    {bigQueryPythonCode ? (
                      bigQueryPythonCode.split("\n").map((line, index) => {
                        let colorClass = "text-gray-300";
                        if (line.trim().startsWith("#")) colorClass = "text-slate-500 italic";
                        else if (line.includes("print(") || line.includes("import ") || line.includes("def ") || line.includes("return ")) colorClass = "text-amber-400 font-semibold";
                        
                        return (
                          <div key={index} className="flex gap-4">
                            <span className="text-[#334155] select-none w-4 text-right">{index + 1}</span>
                            <span className={colorClass}>{line}</span>
                          </div>
                        );
                      })
                    ) : (
                      <span className="text-[#475569] italic">No Cloud Python script compiled.</span>
                    )}
                  </div>
                )}

                {activeTerminalTab === "terminal" && (
                  <div className="space-y-1 text-accent">
                    {logs.map((log, index) => {
                      let color = "text-accent";
                      if (log.includes("[ERROR]")) color = "text-red-400 font-semibold";
                      if (log.includes("[WARN]")) color = "text-amber-400 font-semibold";
                      if (log.includes("[INFO]")) color = "text-text-s";
                      return (
                        <div key={index} className={`${color} leading-5 flex items-start gap-1`}>
                          <ChevronRight className="w-3.5 h-3.5 mt-0.5 shrink-0 text-accent/50" />
                          <span>{log}</span>
                        </div>
                      );
                    })}
                    {isForecasting && (
                      <div className="flex items-center gap-2 text-accent/80 mt-2 italic animate-pulse">
                        <Loader2 className="w-3 h-3 animate-spin text-accent" />
                        <span>Aggregating multi-horizon weights...</span>
                      </div>
                    )}
                  </div>
                )}

                {activeTerminalTab === "explanation" && (
                  <div className="text-text-s leading-relaxed whitespace-pre-wrap font-sans text-xs">
                    {explanation ? (
                      <p className="border-l-2 border-accent pl-3 py-1 text-text-p font-medium">
                        {explanation}
                      </p>
                    ) : (
                      <span className="text-[#475569] italic">Model details not populated.</span>
                    )}
                  </div>
                )}
              </div>
            </div>

          </div>

        </main>
      </div>

      {/* 3. Footer Bar */}
      <footer className="bg-surface border-t border-border h-10 px-6 flex items-center justify-between text-[11px] text-text-s">
        <div className="flex items-center gap-2 text-accent">
          <div className="w-2 h-2 bg-accent rounded-full animate-pulse" />
          <span>Build Mode Active: Antigravity-v2.5</span>
        </div>
        <div>
          <span>GCP Project: <span className="font-mono text-white">timesfm-finance-prod</span></span>
        </div>
        <div>
          <span>Query Execution: <span className="font-mono text-white">1.2s (BigQuery ML)</span></span>
        </div>
      </footer>

    </div>
  );
}
