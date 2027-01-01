# RescueDrive — Architecture & Flow Diagrams

Crisp, self-contained **SVG vector diagrams** focused on the **offline AI-powered rescue tool**—rendered identically on GitHub (light & dark mode), VS Code, and any browser.

---

## 1. AI Rescue Agent Runtime Architecture

![AI Rescue Agent Runtime Architecture](diagrams/01-system-architecture.svg)

---

## 2. Offline Diagnostic & Approval-Gated Repair Sequence

![Offline Diagnostic & Approval-Gated Repair Sequence](diagrams/03-diagnostic-sequence.svg)

---

## 3. Cross-OS Handoff Lifecycle (SystemRescue ↔ WinPE)

![Cross-OS Handoff Lifecycle](diagrams/04-cross-os-handoff.svg)

---

## 4. Runtime Local LLM Model Switch Flow

![Runtime Local LLM Model Switch Flow](diagrams/05-model-switching.svg)

---

## 5. Client Windows vs. Windows Server Detection Flow

![Client Windows vs. Windows Server Detection Flow](diagrams/06-windows-server-detection.svg)

---

## 6. High-Risk Command Guardrail Gate

![High-Risk Command Guardrail Gate](diagrams/07-safety-guardrail.svg)

---

## 7. USB Dual-Partition & Folder Layout

![USB Dual-Partition & Folder Layout](diagrams/02-usb-layout.svg)

---

## 8. Optional Companion Kit Builder (Docker Deployment)

![Studio Container Build & Serving Flow](diagrams/08-container-deployment.svg)
