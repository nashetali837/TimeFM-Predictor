# Contributing to TimeFM Stock Forecasting Dashboard

Thank you for your interest in contributing to the **TimesFM Stock Forecasting Dashboard**! We welcome contributions from developers of all skill levels to help improve this platform.

By participating in this project, you agree to abide by our standards of professional conduct, write high-quality code, and maintain robust security and architectural isolation.

---

## 🗺️ How Can I Contribute?

### 1. Reporting Bugs
- Search existing issues to verify the bug hasn't already been reported.
- If it's a new bug, open a public issue with:
  - A clear, descriptive title.
  - Steps to reproduce the unexpected behavior.
  - Expected vs. actual behavior.
  - Screenshots or terminal logs (especially developer console outputs).
- **Note**: For security vulnerabilities, do not open a public issue. Please refer directly to [SECURITY.md](./SECURITY.md).

### 2. Suggesting Enhancements
- If you have an idea for a new feature or improvement, open an issue explaining the proposed change.
- Detail why this enhancement is valuable to the financial timeseries or developer community.

### 3. Submitting Pull Requests
We welcome pull requests (PRs) for bug fixes, performance improvements, and feature implementations:
1. **Fork** the repository and create your branch from `main`.
2. Implement your changes following our **Coding Standards** (see below).
3. Ensure the project builds successfully and passes the linter.
4. Submit a descriptive Pull Request detailing your changes, referencing any relevant issues.

---

## 🛠️ Development Setup

To set up a local development workspace, follow these steps:

1. **Clone your fork**:
   ```bash
   git clone https://github.com/your-username/timesfm-stock-forecasting.git
   cd timesfm-stock-forecasting
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in any required variables.
   ```bash
   cp .env.example .env
   ```
   *Note: Sensitive secrets must never be pushed to your repository or prefixed with `VITE_`.*

4. **Launch the development server**:
   ```bash
   npm run dev
   ```
   The interactive dashboard will be available at `http://localhost:3000`.

---

## 📐 Coding Standards & Guidelines

To maintain code quality and ensure painless review cycles, please adhere to these guidelines:

### TypeScript & React
- Use **TypeScript** strictly. Avoid `any` types wherever possible.
- Use **functional components** and React hooks instead of class components.
- Keep components modular. Do not place all frontend logic inside a single file; split sub-components into the `/src/components/` directory.
- Declare shared interfaces, types, and enums early inside `/src/types.ts`.

### Styling & Animation
- Use **Tailwind CSS** utility classes directly in your JSX files.
- Ensure proper color contrast for accessibility (WCAG AA standard).
- Use **Framer Motion (`motion/react`)** for smooth, non-intrusive layout transitions.
- All icons must be imported from `lucide-react`. Do not write inline custom SVG elements.

### Backend & Failover Principles
- Maintain strict **server-side isolation** for APIs involving models or secret keys. All API routes must reside in `/server.ts` or its imported routers.
- Handle remote API rate limits (e.g., Gemini 503 limits) gracefully by integrating failovers or routing requests to local emulation routines.

---

## 🧪 Verification & Build

Before submitting a Pull Request, you must run the following validation scripts:

### Code Linting
Verify that your changes have no syntax errors, missing imports, or type mismatches:
```bash
npm run lint
```

### Production Bundling
Ensure the application compiles and bundles successfully for production deployment:
```bash
npm run build
```
This builds static client assets in `dist/` and compiles the Node.js Express server to `dist/server.cjs` via `esbuild`.

---

## 💬 Code of Conduct

- **Be respectful**: Treat all contributors and users with dignity and professional courtesy.
- **Collaborate constructively**: Focus reviews and feedback on code quality, performance, and security.
