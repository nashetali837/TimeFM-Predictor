# Security Policy

This document outlines the security procedures, reporting mechanisms, and best practices applied to the **TimeFM Stock Forecasting Dashboard** repository.

---

## Supported Versions

We actively provide security updates and patches for the following versions of this software:

| Version | Supported          |
| ------- | ------------------ |
| v1.0.x  | ✅ Yes             |
| < v1.0  | ❌ No              |

---

## Core Security Safeguards

### 1. API Key Security (Server-Side Isolation)
To prevent exposure of sensitive variables (such as the `GEMINI_API_KEY` or third-party cloud credentials) to client-side browsers, our application enforces a **strict full-stack proxy architecture**:
- All machine-learning model integrations and upstream forecasting requests are routed exclusively through server-side endpoints (`/api/*`).
- Environment variables containing sensitive keys must never be prefixed with `VITE_`.
- Configuration files (`.env.example`) contain strictly placeholder values. Live secrets must be managed securely inside Cloud Environment settings.

### 2. Dependency Management
- Packages are regularly scanned for vulnerabilities.
- If you discover a vulnerability in one of our dependencies, please report it via the procedure listed below so we can release an updated bundle.

### 3. Error Handling and Sanitation
- Server responses are structured to avoid exposing raw system logs, file paths, or infrastructure database connection strings to the client browser during failures.

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

If you discover a security vulnerability within this project, please report it privately through one of the following methods:

1. **Email Support**: Send an email to the security/maintainer contact: `nashetaliaiexpert@gmail.com`.
2. **Subject Line**: Please use a clear, descriptive subject line starting with `[SECURITY VULNERABILITY] <Brief Description>`.

### Information to Include
To help us triage and patch the issue quickly, please include:
- A description of the vulnerability and its potential impact.
- Clear, step-by-step instructions (or a proof-of-concept script) to reproduce the behavior.
- Any potential mitigation steps or proposed patches.

---

## Our Commitment

We take security issues seriously. Upon receiving a valid report:
- We will acknowledge receipt of your report within **48 hours**.
- We will coordinate with you to investigate, verify, and resolve the vulnerability.
- A public disclosure will be made in collaboration with the reporter once a patch or fix has been thoroughly tested and deployed to production.
