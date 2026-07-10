export interface StockDataPoint {
  date: string; // YYYY-MM
  ticker: 'JPM' | 'TSLA';
  close_price: number;
  bear_case?: number;
  bull_case?: number;
  sentiment_score?: number; // -1 to 1 scale
  fed_interest_rate?: number; // % scale
  is_forecast: boolean;
}

export interface ForecastParams {
  horizon: number; // monthly steps (e.g., 36)
  context_window: number; // lookback window (e.g., 1024)
  confidence_level: number; // 0.0 to 1.0 (e.g., 0.85)
  jpm_sentiment_score: number; // -1 to 1 (current media/social sentiment)
  tsla_sentiment_score: number; // -1 to 1
  fed_interest_rate: number; // %
}

export interface ForecastResponse {
  success: boolean;
  forecasts: StockDataPoint[];
  sql_query: string;
  logs: string[];
  explanation: string;
  python_code?: string;
  bigquery_python_code?: string;
}
