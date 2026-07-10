import { initializeApp } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User, signOut } from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';
import { StockDataPoint } from './types';

// Initialize Firebase App
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Configure Google OAuth Provider with Sheets & Drive permissions
const provider = new GoogleAuthProvider();
provider.addScope('https://www.googleapis.com/auth/spreadsheets');
provider.addScope('https://www.googleapis.com/auth/drive.file');

let cachedAccessToken: string | null = null;
let isSigningIn = false;

// Initialize Auth listener
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Sign-in flow with Google Popup
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to retrieve OAuth access token from Google.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Google Sign-In Error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

// Sign-out flow
export const logoutUser = async () => {
  await signOut(auth);
  cachedAccessToken = null;
};

// Interface for export response
export interface ExportResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
}

// Push TimesFM target vectors directly to Google Sheets via Sheets REST API
export const exportForecastToGoogleSheets = async (
  accessToken: string,
  historicalData: StockDataPoint[],
  forecastData: StockDataPoint[]
): Promise<ExportResult> => {
  if (!accessToken) {
    throw new Error('User is unauthenticated. Access token is required for Google Sheets.');
  }

  const title = `TimesFM Stock Forecast (JPM & TSLA) - ${new Date().toLocaleDateString()}`;

  // 1. Create a fresh Google Spreadsheet
  const createResponse = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
    }),
  });

  if (!createResponse.ok) {
    const errText = await createResponse.text();
    throw new Error(`Failed to create Google Sheet: ${errText}`);
  }

  const spreadsheet = await createResponse.json();
  const spreadsheetId = spreadsheet.spreadsheetId;
  const spreadsheetUrl = spreadsheet.spreadsheetUrl;

  // 2. Prepare spreadsheet matrix data
  const rows: any[][] = [];
  
  // Headers row
  rows.push([
    'Ticker',
    'Date Timeline',
    'Value Type',
    'Close/Target Price ($)',
    'Bear Case Bounds ($)',
    'Bull Case Bounds ($)',
    'Media Sentiment Score',
    'Fed Interest Rate (%)',
  ]);

  // Insert historical elements
  historicalData.forEach((point) => {
    rows.push([
      point.ticker,
      point.date,
      'Historical',
      point.close_price,
      point.close_price, // historical is fixed
      point.close_price, // historical is fixed
      point.sentiment_score ?? 'N/A',
      point.fed_interest_rate ? `${point.fed_interest_rate}%` : 'N/A',
    ]);
  });

  // Insert predicted target vectors
  forecastData.forEach((point) => {
    rows.push([
      point.ticker,
      point.date,
      'TimesFM 2.5 Forecast',
      point.close_price,
      point.bear_case ?? 'N/A',
      point.bull_case ?? 'N/A',
      point.sentiment_score ?? 'N/A',
      point.fed_interest_rate ? `${point.fed_interest_rate}%` : 'N/A',
    ]);
  });

  // 3. Append data to spreadsheet (using Sheet1)
  const writeResponse = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/Sheet1!A1?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: rows,
      }),
    }
  );

  if (!writeResponse.ok) {
    const errText = await writeResponse.text();
    throw new Error(`Failed to write data vectors to Google Sheet: ${errText}`);
  }

  // 4. Batch update styles to make the dashboard look highly polished and curated
  await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [
        // Bold the Header with soft charcoal colors
        {
          repeatCell: {
            range: {
              sheetId: 0,
              startRowIndex: 0,
              endRowIndex: 1,
            },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.1, green: 0.15, blue: 0.22 },
                textFormat: {
                  bold: true,
                  foregroundColor: { red: 1.0, green: 1.0, blue: 1.0 },
                  fontSize: 10,
                },
                horizontalAlignment: 'CENTER',
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
          },
        },
        // Auto-fit column widths
        {
          autoResizeDimensions: {
            dimensions: {
              sheetId: 0,
              dimension: 'COLUMNS',
              startIndex: 0,
              endIndex: 8,
            },
          },
        },
      ],
    }),
  });

  return {
    spreadsheetId,
    spreadsheetUrl,
    title,
  };
};
