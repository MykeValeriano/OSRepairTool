import JSZip from 'jszip';
import { KbDocument, KitComponent, PartitionMath, ScriptConfig } from '../types';
import { generateAgentGuiHtml } from './agentGuiTemplate';

export { generateAgentGuiHtml };

/**
 * Calculates decimal-to-binary usable USB capacity and exact Ventoy2Disk reserve MB.
 */
export function calculatePartitionMath(
  nominalGB: number,
  components: KitComponent[],
  enabledIds: Record<string, boolean>,
): PartitionMath {
  // USB flash drives report ~93.1% of advertised decimal GB in GiB (1000^3 / 1024^3)
  const usableGB = Number((nominalGB * 0.9313).toFixed(2));

  const ventoyFilesGB = Number(
    components
      .filter((c) => c.target === 'ventoy' && enabledIds[c.id])
      .reduce((sum, c) => sum + c.sizeGB, 0)
      .toFixed(2),
  );

  const aiDataFilesGB = Number(
    components
      .filter((c) => c.target === 'ai_data' && enabledIds[c.id])
      .reduce((sum, c) => sum + c.sizeGB, 0)
      .toFixed(2),
  );

  // Give Ventoy generous headroom (~4 GB minimum or +20%) for future ISOs & EFI overhead
  const ventoyHeadroomGB = Math.max(4, Math.round(ventoyFilesGB * 0.25));
  const ventoyPartitionGB = Number(Math.min(usableGB, Math.ceil(ventoyFilesGB + ventoyHeadroomGB)).toFixed(2));

  // Reserve the remainder for AI_DATA (round down to nearest 500 MB for clean Ventoy2Disk input)
  const rawAiDataGB = Math.max(0, usableGB - ventoyPartitionGB);
  const aiDataPreserveMB = Math.max(0, Math.floor((rawAiDataGB * 1024) / 512) * 512);
  const aiDataPartitionGB = Number((aiDataPreserveMB / 1024).toFixed(2));

  const aiDataFreeBackupGB = Number((aiDataPartitionGB - aiDataFilesGB).toFixed(2));
  const overflow = aiDataFreeBackupGB < 0 || ventoyFilesGB > usableGB;
  const overflowGB = overflow ? Number(Math.max(0, aiDataFilesGB - aiDataPartitionGB).toFixed(2)) : 0;

  return {
    nominalGB,
    usableGB,
    ventoyFilesGB,
    ventoyPartitionGB,
    ventoyHeadroomGB,
    aiDataFilesGB,
    aiDataPartitionGB,
    aiDataPreserveMB,
    aiDataFreeBackupGB,
    overflow,
    overflowGB,
  };
}

/**
 * Predicts which enabled GGUF model launch.sh / launch.bat will select for a given host RAM in MB.
 */
export function predictSelectedModel(
  hostRamMB: number,
  components: KitComponent[],
  enabledIds: Record<string, boolean>,
  config: ScriptConfig,
): { model: KitComponent | null; reason: string } {
  const models = components.filter((c) => c.category === 'model' && enabledIds[c.id]);
  if (models.length === 0) {
    return { model: null, reason: 'No GGUF model selected in Drive Planner.' };
  }

  const tier3 =
    models.find((m) => m.id === 'model_35b_moe') ??
    models.find((m) => m.id === 'model_nemotron_30b') ??
    models.find((m) => m.id === 'model_qwen3_coder_30b') ??
    models.find((m) => m.id === 'model_glm47_flash') ??
    models.find((m) => m.id === 'model_qwen35_27b') ??
    models.find((m) => m.id === 'model_devstral_24b');
  const tier2 = models.find((m) => m.id === 'model_gptoss_20b') ?? models.find((m) => m.id === 'model_9b');
  const tier1 = models.find((m) => m.id === 'model_4b') ?? models.find((m) => m.id === 'model_nemotron_4b') ?? models[0];

  if (hostRamMB >= config.ramTierLargeMB && tier3) {
    return {
      model: tier3,
      reason: `Host RAM (${hostRamMB.toLocaleString()} MB) meets the >= ${config.ramTierLargeMB.toLocaleString()} MB threshold for Tier 3 MoE.`,
    };
  }
  if (hostRamMB >= config.ramTierMediumMB && tier2) {
    return {
      model: tier2,
      reason: `Host RAM (${hostRamMB.toLocaleString()} MB) meets the >= ${config.ramTierMediumMB.toLocaleString()} MB threshold for Tier 2.`,
    };
  }
  return {
    model: tier1,
    reason: `Falls back to compact Tier 1 model for host RAM (${hostRamMB.toLocaleString()} MB) alongside OS RAM disk.`,
  };
}

export function generateLaunchSh(config: ScriptConfig): string {
  const gpuFlag = config.gpuMode === 'disable' ? '--gpu disable' : '--gpu auto';
  const faFlag = config.flashAttn ? '--flash-attn on' : '--flash-attn off';
  const kvFlags =
    config.kvCacheQuant === 'f16'
      ? ''
      : `--cache-type-k ${config.kvCacheQuant} --cache-type-v ${config.kvCacheQuant}`;
  const threadLine =
    config.threads === 'auto'
      ? `CORES=$(nproc 2>/dev/null || echo 4)
THREADS=$(( CORES > 2 ? CORES - 1 : CORES ))`
      : `THREADS=${config.threads}`;

  return `#!/usr/bin/env bash
# Pass --pick to choose a model manually, or --cli to force terminal mode.
set -euo pipefail

AI_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
PICK_MODE=0
CLI_MODE=0
for arg in "$@"; do
    [ "$arg" = "--pick" ] && PICK_MODE=1
    [ "$arg" = "--cli" ] && CLI_MODE=1
done

# Detect total host RAM in MB and CPU threads (leave 1 core free for OS/disk I/O)
RAM_MB=$(awk '/MemTotal/ {printf "%d", $2/1024}' /proc/meminfo)
${threadLine}
echo "[*] Detected System RAM: \${RAM_MB} MB | Inference Threads: \${THREADS}"

MODEL_PATH=""
if [ "$PICK_MODE" -eq 1 ]; then
    echo "[*] Available GGUF models:"
    mapfile -t ALL_MODELS < <(ls -1 "$AI_DIR"/models/*.gguf 2>/dev/null || true)
    if [ "\${#ALL_MODELS[@]}" -eq 0 ]; then
        echo "[!] No .gguf models found in $AI_DIR/models/"
        exit 1
    fi
    for idx in "\${!ALL_MODELS[@]}"; do
        echo "  [$((idx+1))] $(basename "\${ALL_MODELS[$idx]}")"
    done
    read -r -p "Select model number: " CHOICE
    MODEL_PATH="\${ALL_MODELS[$((CHOICE-1))]:-}"
else
    if [ "$RAM_MB" -ge ${config.ramTierLargeMB} ] && ls "$AI_DIR"/models/*35B* "$AI_DIR"/models/*30B* "$AI_DIR"/models/*GLM-4.7-Flash* "$AI_DIR"/models/*27B* "$AI_DIR"/models/*24B* >/dev/null 2>&1; then
        MODEL_PATH=$(ls "$AI_DIR"/models/*35B* "$AI_DIR"/models/*30B* "$AI_DIR"/models/*GLM-4.7-Flash* "$AI_DIR"/models/*27B* "$AI_DIR"/models/*24B* 2>/dev/null | head -n 1)
    elif [ "$RAM_MB" -ge ${config.ramTierMediumMB} ] && ls "$AI_DIR"/models/*gpt-oss-20b* "$AI_DIR"/models/*9B* "$AI_DIR"/models/*8B* >/dev/null 2>&1; then
        MODEL_PATH=$(ls "$AI_DIR"/models/*gpt-oss-20b* "$AI_DIR"/models/*9B* "$AI_DIR"/models/*8B* 2>/dev/null | head -n 1)
    else
        MODEL_PATH=$(ls "$AI_DIR"/models/*4B* "$AI_DIR"/models/*.gguf 2>/dev/null | head -n 1)
    fi
fi

if [ -z "$MODEL_PATH" ] || [ ! -f "$MODEL_PATH" ]; then
    echo "[!] No valid .gguf model found in $AI_DIR/models/"
    exit 1
fi

echo "[*] Selected Model: $(basename "$MODEL_PATH")"
echo "[*] Staging llamafile in RAM (/tmp/llamafile)..."
cp "$AI_DIR/bin/llamafile" /tmp/llamafile
chmod +x /tmp/llamafile

# Start local OpenAI-compatible LLM server with tuned KV cache & Flash Attention
/tmp/llamafile -m "$MODEL_PATH" --server --host 127.0.0.1 --port ${config.serverPort} --jinja -c ${config.contextSize} -t "$THREADS" ${faFlag} ${kvFlags} ${gpuFlag} >/tmp/llamafile.log 2>&1 &
LLM_PID=$!
trap 'echo "[*] Stopping LLM server..."; kill "$LLM_PID" 2>/dev/null || true; pkill -f "/tmp/llamafile" 2>/dev/null || true' EXIT

echo -n "[*] Waiting for LLM server to load model"
for i in $(seq 1 120); do
    if curl -sf http://127.0.0.1:${config.serverPort}/health >/dev/null 2>&1; then
        echo " Ready!"
        break
    fi
    if ! kill -0 "$LLM_PID" 2>/dev/null; then
        echo -e "\\n[!] llamafile exited unexpectedly. Log:"
        tail -n 30 /tmp/llamafile.log
        exit 1
    fi
    echo -n "."
    sleep 1
done

if [ "$CLI_MODE" -eq 0 ] && { [ -n "\${DISPLAY:-}" ] || [ -n "\${WAYLAND_DISPLAY:-}" ]; }; then
    echo "[*] Desktop detected — opening RescueDrive Agent GUI in your browser..."
    python3 "$AI_DIR/agent/agent.py" "$AI_DIR" --gui --model "$MODEL_PATH" --threads "$THREADS"
else
    echo "[*] Running in terminal mode (start a desktop with 'startx' to use the browser GUI)."
    python3 "$AI_DIR/agent/agent.py" "$AI_DIR" --model "$MODEL_PATH" --threads "$THREADS"
fi
`;
}

export function generateLaunchBat(config: ScriptConfig): string {
  const gpuFlag = config.gpuMode === 'disable' ? '--gpu disable' : '--gpu auto';
  const faFlag = config.flashAttn ? '--flash-attn on' : '--flash-attn off';
  const kvFlags =
    config.kvCacheQuant === 'f16'
      ? ''
      : `--cache-type-k ${config.kvCacheQuant} --cache-type-v ${config.kvCacheQuant}`;
  const threadLine =
    config.threads === 'auto'
      ? `for /f "usebackq" %%T in (\`powershell -NoProfile -Command "$c=[Environment]::ProcessorCount; if($c -gt 2){$c-1}else{$c}"\`) do set "THREADS=%%T"
if "%THREADS%"=="" set "THREADS=4"`
      : `set "THREADS=${config.threads}"`;

  return `@echo off
setlocal enabledelayedexpansion
set "AI_DIR=%~dp0"
if "%AI_DIR:~-1%"=="\\" set "AI_DIR=%AI_DIR:~0,-1%"

for /f "usebackq" %%R in (\`powershell -NoProfile -Command "[math]::Floor((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1MB)"\`) do set "RAM_MB=%%R"
if "%RAM_MB%"=="" set "RAM_MB=8000"
${threadLine}
echo [*] Detected System RAM: %RAM_MB% MB ^| Inference Threads: %THREADS%

set "MODEL_PATH="
if %RAM_MB% GEQ ${config.ramTierLargeMB} (
    for %%F in ("%AI_DIR%\\models\\*35B*.gguf" "%AI_DIR%\\models\\*30B*.gguf" "%AI_DIR%\\models\\*GLM-4.7-Flash*.gguf" "%AI_DIR%\\models\\*27B*.gguf" "%AI_DIR%\\models\\*24B*.gguf") do if exist "%%~F" if "!MODEL_PATH!"=="" set "MODEL_PATH=%%~F"
)
if "!MODEL_PATH!"=="" if %RAM_MB% GEQ ${config.ramTierMediumMB} (
    for %%F in ("%AI_DIR%\\models\\*gpt-oss-20b*.gguf" "%AI_DIR%\\models\\*9B*.gguf" "%AI_DIR%\\models\\*8B*.gguf") do if exist "%%~F" if "!MODEL_PATH!"=="" set "MODEL_PATH=%%~F"
)
if "!MODEL_PATH!"=="" (
    for %%F in ("%AI_DIR%\\models\\*4B*.gguf" "%AI_DIR%\\models\\*.gguf") do if exist "%%~F" if "!MODEL_PATH!"=="" set "MODEL_PATH=%%~F"
)

if "!MODEL_PATH!"=="" (
    echo [!] No .gguf model found in %AI_DIR%\\models\\
    pause
    exit /b 1
)

echo [*] Selected Model: !MODEL_PATH!
echo [*] Starting llamafile.exe server on 127.0.0.1:${config.serverPort}...
start "" /B "%AI_DIR%\\bin\\llamafile.exe" -m "!MODEL_PATH!" --server --host 127.0.0.1 --port ${config.serverPort} --jinja -c ${config.contextSize} -t %THREADS% ${faFlag} ${kvFlags} ${gpuFlag} > "%TEMP%\\llamafile.log" 2>&1

echo [*] Waiting for LLM server to load model...
powershell -NoProfile -Command "for($i=0;$i -lt 120;$i++){try{$r=Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:${config.serverPort}/health' -TimeoutSec 2; if($r.StatusCode -eq 200){Write-Host 'Ready!'; exit 0}}catch{}; Start-Sleep -Seconds 1}; exit 1"
if errorlevel 1 (
    echo [!] LLM server failed to start. Check %TEMP%\\llamafile.log
    taskkill /F /IM llamafile.exe >nul 2>&1
    pause
    exit /b 1
)

set "AGENT_MODE=--gui"
if /I "%~1"=="--cli" set "AGENT_MODE="
if defined AGENT_MODE (
    echo [*] Opening RescueDrive Agent GUI in your browser...
)
"%AI_DIR%\\bin\\win_python\\python.exe" "%AI_DIR%\\agent\\agent.py" "%AI_DIR%" %AGENT_MODE% --model "!MODEL_PATH!" --threads %THREADS%

echo [*] Shutting down llamafile.exe...
taskkill /F /IM llamafile.exe >nul 2>&1
endlocal
`;
}

export function generateAgentPy(config: ScriptConfig): string {
  return `import os
import sys
import re
import math
import json
import time
import struct
import shutil
import secrets
import threading
import webbrowser
import platform
import subprocess
import urllib.request
import urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

IS_WINDOWS = platform.system() == "Windows"
def _parse_arg_value(flag: str, default: str = "") -> str:
    if flag in sys.argv[1:]:
        idx = sys.argv.index(flag)
        if idx + 1 < len(sys.argv):
            return sys.argv[idx + 1]
    return default

_POSITIONAL = []
_skip_next = False
for _a in sys.argv[1:]:
    if _skip_next:
        _skip_next = False
        continue
    if _a in ("--model", "--threads"):
        _skip_next = True
        continue
    if _a == "--gui":
        continue
    _POSITIONAL.append(_a)

GUI_MODE = "--gui" in sys.argv[1:]
AI_DIR = Path(_POSITIONAL[0]).resolve() if _POSITIONAL else Path(__file__).resolve().parent.parent
MODELS_DIR = AI_DIR / "models"
ACTIVE_MODEL_PATH = _parse_arg_value("--model", "")
ACTIVE_MODEL_NAME = Path(ACTIVE_MODEL_PATH).name if ACTIVE_MODEL_PATH else ""
INFER_THREADS = _parse_arg_value("--threads", "4")
LLM_PORT = ${config.serverPort}
LLM_CTX = ${config.contextSize}
LLM_GPU_FLAG = "${config.gpuMode === 'disable' ? 'disable' : 'auto'}"
LLM_FLASH_ATTN = "${config.flashAttn ? 'on' : 'off'}"
LLM_KV_QUANT = "${config.kvCacheQuant}"
MANAGED_LLM_PROC = None
GUI_HTML_PATH = AI_DIR / "agent" / "gui.html"
KB_DIR = AI_DIR / "agent" / "kb"
BACKUP_ROOT = AI_DIR / "backups"
CLAMAV_DB = AI_DIR / "db" / "clamav"
CASE_FILE = BACKUP_ROOT / "active_case.json"
API_URL = f"http://127.0.0.1:{LLM_PORT}/v1/chat/completions"
HEALTH_URL = f"http://127.0.0.1:{LLM_PORT}/health"

BACKUP_ROOT.mkdir(parents=True, exist_ok=True)
SESSION_LOG = BACKUP_ROOT / f"session_{time.strftime('%Y%m%d_%H%M%S')}.log"

MODEL_TASK_HINTS = {
    "qwen3.5-4b": ("Fast 8 GB Triage", "Compact baseline for 8 GB RAM laptops. Fast CPU replies alongside SystemRescue copytoram."),
    "qwen3.5-9b": ("All-Rounder (16 GB)", "Balanced default for 16 GB RAM PCs. Strong tool calling and accurate log interpretation."),
    "qwen3.5-35b": ("Deep Diagnostics (32 GB+)", "MoE model (~3B active params per token) delivering high reasoning quality at fast CPU speeds."),
    "gpt-oss-20b": ("Multi-Step Reasoning (16–24 GB)", "High-reasoning MoE (~3.6B active params) for sharper multi-step troubleshooting on 16–24 GB PCs."),
    "qwen3-coder-30b": ("Scripts, Registry & Tool Calls", "Specialist MoE (~3.3B active params) tuned for JSON tool calling, PowerShell, batch scripts, and registry analysis."),
    "nemotron-3-nano-4b": ("Low-RAM Reasoning (8 GB)", "Compact NVIDIA hybrid Mamba-2/Attention model with unified reasoning for 8 GB edge triage."),
    "devstral-small-2": ("Agentic Shell & Debugging", "Mistral engineering model built for multi-step tool loops and terminal debugging (dense 24B, slower on CPU)."),
    "qwen3.5-27b": ("Heavy Root-Cause Analysis", "Dense mid-size upgrade over Qwen3.5-9B with stronger diagnostic reasoning on 24–32 GB RAM machines."),
    "glm-4.7-flash": ("Fast Terminal Repair", "Fast MoE reasoning model (~3B active params) optimized for terminal troubleshooting and recovery steps."),
    "nemotron-3-nano-30b": ("Long Crash & Event Logs", "NVIDIA hybrid MoE (~3B active params) built for deep reasoning and very long system logs on 32 GB+ RAM."),
}

def _model_meta(filename: str):
    low = filename.lower()
    for key, pair in MODEL_TASK_HINTS.items():
        if key in low:
            return pair
    return ("", "Custom GGUF model placed in models/.")

def list_available_models():
    if not MODELS_DIR.exists():
        return []
    items = []
    for p in sorted(MODELS_DIR.glob("*.gguf"), key=lambda x: x.stat().st_size):
        best_for, desc = _model_meta(p.name)
        items.append({
            "filename": p.name,
            "size_gb": round(p.stat().st_size / (1024 ** 3), 1),
            "best_for": best_for,
            "description": desc,
        })
    return items

if not ACTIVE_MODEL_NAME:
    _found = list_available_models()
    if _found:
        ACTIVE_MODEL_NAME = _found[0]["filename"]

def load_case() -> dict:
    if CASE_FILE.exists():
        try:
            return json.loads(CASE_FILE.read_text(encoding="utf-8", errors="ignore"))
        except Exception:
            pass
    return {"created": time.strftime("%Y-%m-%d %H:%M:%S"), "findings": [], "repairs": []}

def save_case(case: dict):
    try:
        case["updated"] = time.strftime("%Y-%m-%d %H:%M:%S")
        CASE_FILE.write_text(json.dumps(case, indent=2), encoding="utf-8")
    except Exception:
        pass

def record_case_finding(category: str, summary: str) -> str:
    case = load_case()
    entry = {"time": time.strftime("%Y-%m-%d %H:%M:%S"), "os": OS_NAME, "category": category, "summary": summary.strip()[:600]}
    case.setdefault("findings", []).append(entry)
    save_case(case)
    audit_log("CASE_FINDING", f"[{category}] {summary}")
    return f"Saved finding under [{category}] to {CASE_FILE.name}. It will persist if you reboot between Linux and WinPE."

def format_case_context() -> str:
    case = load_case()
    findings = case.get("findings", [])
    repairs = case.get("repairs", [])
    if not findings and not repairs:
        return "No prior findings recorded for this machine yet."
    lines = ["Persisted cross-OS case notes from previous boot/session:"]
    for f in findings[-12:]:
        lines.append(f"- [{f.get('os', '?')} | {f.get('category', 'note')}] {f.get('summary', '')}")
    for r in repairs[-8:]:
        lines.append(f"- [REPAIR | {r.get('os', '?')}] {r.get('command', '')}")
    return "\\n".join(lines)

def audit_log(event: str, detail: str = ""):
    try:
        stamp = time.strftime("%Y-%m-%d %H:%M:%S")
        with open(SESSION_LOG, "a", encoding="utf-8", errors="ignore") as f:
            f.write(f"[{stamp}] {event}\\n")
            if detail:
                f.write(detail.rstrip() + "\\n\\n")
    except Exception:
        pass

# High-risk command detector (requires typing CONFIRM instead of y)
DANGER_PATTERNS = [
    (r"\\bdiskpart\\b.*\\bclean\\b", "Wipes partition table on a disk (diskpart clean)"),
    (r"\\bformat\\s+[a-zA-Z]:", "Formats a filesystem (destroys all data on volume)"),
    (r"\\brm\\s+-rf\\b", "Recursive forced deletion (rm -rf)"),
    (r"\\bmkfs\\b", "Creates a new filesystem (overwrites existing data)"),
    (r"\\bdd\\b.*\\bof=/dev/", "Raw block write to physical device (dd of=/dev/...)"),
    (r"\\bbcdedit\\b.*\\b/delete\\b", "Deletes a Windows boot entry"),
    (r"\\bremove-partition\\b|\\bclear-disk\\b", "Removes or wipes a disk partition"),
    (r"\\bcipher\\s+/w", "Wipes free disk space"),
]

def detect_danger(command: str):
    hits = []
    for pattern, reason in DANGER_PATTERNS:
        if re.search(pattern, command, flags=re.IGNORECASE):
            hits.append(reason)
    return hits

# Optional rich formatting (pre-installed in SystemRescue; clean fallback in WinPE)
try:
    from rich.console import Console
    from rich.panel import Panel
    console = Console()
    def show_panel(title, text, style="cyan"):
        console.print(Panel(text, title=title, border_style=style))
    def print_ai(text):
        console.print(f"\\n[bold cyan]AI>[/bold cyan] {text}")
    def print_dim(text):
        console.print(f"[dim]{text}[/dim]")
except ImportError:
    def show_panel(title, text, style="cyan"):
        print(f"\\n=== {title} ===\\n{text}\\n" + "=" * (len(title) + 8))
    def print_ai(text):
        print(f"\\nAI> {text}")
    def print_dim(text):
        print(f"[*] {text}")

def run_cmd(cmd, shell=False, timeout=120):
    try:
        out = subprocess.check_output(
            cmd, shell=shell, text=True, stderr=subprocess.STDOUT, timeout=timeout, errors="ignore"
        )
        return out[:${config.maxToolOutputChars}] if out else "(Command completed with no output)"
    except subprocess.CalledProcessError as e:
        return f"(Exit {e.returncode})\\n{(e.output or '')[:${config.maxToolOutputChars}]}"
    except subprocess.TimeoutExpired:
        return "(Command timed out)"
    except Exception as e:
        return f"(Execution error: {e})"

def parse_json_args(raw_args):
    if isinstance(raw_args, dict):
        return raw_args
    text = (raw_args or "{}").strip()
    if text.startswith("\`\`\`"):
        text = re.sub(r"^\`\`\`[a-zA-Z]*\\s*", "", text)
        text = re.sub(r"\\s*\`\`\`$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\\{[\\s\\S]*\\}", text)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                pass
    return {}

# ---------------- PURE-PYTHON MINIDUMP PARSER ----------------
KNOWN_BUGCHECKS = {
    0x0000001A: "MEMORY_MANAGEMENT (Check RAM with MemTest86+)",
    0x0000003B: "SYSTEM_SERVICE_EXCEPTION",
    0x00000050: "PAGE_FAULT_IN_NONPAGED_AREA (RAM, GPU, or filter driver)",
    0x00000074: "BAD_SYSTEM_CONFIG_INFO (Corrupt SYSTEM registry hive)",
    0x0000007B: "INACCESSIBLE_BOOT_DEVICE (AHCI/VMD mismatch or storage driver)",
    0x0000007E: "SYSTEM_THREAD_EXCEPTION_NOT_HANDLED",
    0x0000009F: "DRIVER_POWER_STATE_FAILURE",
    0x000000D1: "DRIVER_IRQL_NOT_LESS_OR_EQUAL",
    0x000000ED: "UNMOUNTABLE_BOOT_VOLUME (NTFS error or failing SSD)",
    0x000000EF: "CRITICAL_PROCESS_DIED (Missing/corrupt OS binary)",
    0x00000116: "VIDEO_TDR_FAILURE (GPU driver or GPU hardware)",
    0x00000124: "WHEA_UNCORRECTABLE_ERROR (CPU/PCIe/NVMe hardware fault)",
    0x00000133: "DPC_WATCHDOG_VIOLATION",
}

def extract_minidump_summary(dmp_path: Path) -> str:
    """Zero-dependency Windows MDMP minidump header & driver name scanner."""
    try:
        data = dmp_path.read_bytes()
    except Exception as e:
        return f"{dmp_path.name}: Unable to read ({e})"

    lines = [f"File: {dmp_path.name} ({len(data):,} bytes, {time.ctime(dmp_path.stat().st_mtime)})"]
    if len(data) < 32:
        lines.append("  Dump file too small / truncated.")
        return "\\n".join(lines)

    sig = data[:4]
    bugcheck = None
    if sig == b"MDMP":
        lines.append("  Format: Windows Minidump (MDMP)")
        num_streams, dir_rva = struct.unpack_from("<II", data, 8)
        for i in range(min(num_streams, 64)):
            off = dir_rva + i * 12
            if off + 12 > len(data):
                break
            stype, _dsize, rva = struct.unpack_from("<III", data, off)
            # ExceptionStream == 6 (contains BugCheck code on kernel minidumps)
            if stype == 6 and rva + 32 <= len(data):
                code = struct.unpack_from("<I", data, rva + 8)[0]
                if code in KNOWN_BUGCHECKS or (0x1 <= code <= 0x300):
                    bugcheck = code
    elif sig == b"PAGE":
        lines.append("  Format: Windows Full/Kernel Crash Dump (PAGEDUMP)")
        if len(data) >= 64:
            code = struct.unpack_from("<I", data, 56)[0]
            if code in KNOWN_BUGCHECKS or (0x1 <= code <= 0x300):
                bugcheck = code

    if bugcheck is not None:
        desc = KNOWN_BUGCHECKS.get(bugcheck, "Windows Kernel Stop Code")
        lines.append(f"  BugCheck: 0x{bugcheck:08X} - {desc}")

    # Scan UTF-16LE & ASCII references to .sys kernel drivers (skip ubiquitous core files)
    skip = {"ntoskrnl.sys", "hal.sys", "winload.sys", "ntdll.sys", "kernel32.sys", "disk.sys"}
    found_sys = []
    utf16_hits = re.findall(r"[A-Za-z0-9_-]{3,28}\\.sys", data[:131072].decode("utf-16le", errors="ignore"))
    ascii_hits = re.findall(r"[A-Za-z0-9_-]{3,28}\\.sys", data[:131072].decode("latin-1", errors="ignore"))
    for name in utf16_hits + ascii_hits:
        low = name.lower()
        if low not in skip and low not in found_sys:
            found_sys.append(low)
    if found_sys:
        lines.append("  Referenced drivers (.sys): " + ", ".join(found_sys[:10]))

    # If WinDbg/cdb.exe is present on WinPE, enrich with !analyze -v header
    if IS_WINDOWS and shutil.which("cdb"):
        cdb_out = run_cmd(["cdb", "-z", str(dmp_path), "-c", "!analyze -v; q"], timeout=45)
        lines.append("  cdb summary:\\n" + cdb_out[:1200])

    return "\\n".join(lines)

# ---------------- SHARED TOOLS (BM25 SECTION RAG + SAFETY) ----------------
def _tokenize(text: str):
    return [t for t in re.findall(r"[a-z0-9_.-]{2,}", text.lower())]

def _split_kb_sections():
    chunks = []
    if not KB_DIR.exists():
        return chunks
    for md in sorted(KB_DIR.glob("*.md")):
        raw = md.read_text(encoding="utf-8", errors="ignore")
        parts = re.split(r"(?=^##\\s+)", raw, flags=re.MULTILINE)
        for part in parts:
            text = part.strip()
            if not text:
                continue
            first_line = text.splitlines()[0].lstrip("#").strip()
            tokens = _tokenize(text)
            title_tokens = _tokenize(first_line)
            chunks.append({"file": md.name, "heading": first_line, "text": text, "tokens": tokens, "title_tokens": title_tokens})
    return chunks

def tool_search_kb(query: str) -> str:
    """BM25-inspired section-level RAG retrieval returning top 3 matching sections."""
    chunks = _split_kb_sections()
    if not chunks:
        return "No KB playbooks found."
    q_terms = _tokenize(query)
    if not q_terms:
        return "Please provide search terms (e.g., BSOD code, bcdboot, DISM)."

    n_docs = len(chunks)
    avg_len = max(1.0, sum(len(c["tokens"]) for c in chunks) / n_docs)
    df = {}
    for term in set(q_terms):
        df[term] = sum(1 for c in chunks if term in c["tokens"])

    k1, b = 1.4, 0.75
    scored = []
    for c in chunks:
        tf_map = {}
        for t in c["tokens"]:
            tf_map[t] = tf_map.get(t, 0) + 1
        doc_len = max(1, len(c["tokens"]))
        score = 0.0
        for term in q_terms:
            tf = tf_map.get(term, 0)
            if tf == 0:
                continue
            idf = math.log(1.0 + (n_docs - df[term] + 0.5) / (df[term] + 0.5))
            denom = tf + k1 * (1.0 - b + b * (doc_len / avg_len))
            score += idf * ((tf * (k1 + 1.0)) / denom)
            if term in c["title_tokens"]:
                score += idf * 1.1
        if score > 0:
            scored.append((score, c))

    scored.sort(reverse=True, key=lambda x: x[0])
    if not scored:
        return "No matching KB sections found."
    return "\\n\\n---\\n\\n".join(
        [f"[{c['file']} -> {c['heading']}] (score {s:.2f})\\n{c['text'][:1800]}" for s, c in scored[:3]]
    )

def tool_propose_repair(reason: str, command: str) -> str:
    if GUI_MODE:
        return gui_request_plan(
            title="Proposed Repair Action",
            root_cause=reason,
            confidence="",
            evidence="",
            dual_notes="",
            actions=[{
                "title": "Single repair command",
                "target_os": CURRENT_OS_KEY,
                "risk": "high" if detect_danger(command) else "medium",
                "reason": reason,
                "command": command,
            }],
        )
    dangers = detect_danger(command)
    if dangers:
        danger_text = "\\n".join([f"  - {d}" for d in dangers])
        show_panel(
            "HIGH-RISK COMMAND WARNING",
            f"Reason: {reason}\\nCommand: {command}\\n\\nDetected risks:\\n{danger_text}",
            style="red"
        )
        ans = input("Type 'CONFIRM' in uppercase to execute (anything else cancels): ").strip()
        if ans != "CONFIRM":
            audit_log("REPAIR_DECLINED_HIGH_RISK", f"Command: {command}")
            return "User DECLINED high-risk command."
    else:
        show_panel("PROPOSED REPAIR ACTION", f"Reason: {reason}\\nCommand: {command}", style="yellow")
        ans = input("Execute this command? Type 'y' to confirm [y/N]: ").strip().lower()
        if ans != "y":
            audit_log("REPAIR_DECLINED", f"Command: {command}")
            return "User DECLINED execution. Ask user how they want to proceed."

    audit_log("REPAIR_EXECUTED", f"Reason: {reason}\\nCommand: {command}")
    result = run_cmd(command, shell=True, timeout=1800)
    audit_log("REPAIR_OUTPUT", result[:2000])
    case = load_case()
    case.setdefault("repairs", []).append({"time": time.strftime("%Y-%m-%d %H:%M:%S"), "os": OS_NAME, "command": command, "reason": reason})
    save_case(case)
    return result

def copy_user_profile_folders(user_dir: Path, username: str) -> str:
    target_folders = ["Desktop", "Documents", "Pictures", "Downloads"]
    stamp = time.strftime("%Y%m%d_%H%M%S")
    dest_root = BACKUP_ROOT / f"user_{username}_{stamp}"
    dest_root.mkdir(parents=True, exist_ok=True)
    summary = [f"Destination: {dest_root}"]
    for folder in target_folders:
        src = user_dir / folder
        if not src.exists():
            continue
        dst = dest_root / folder
        if IS_WINDOWS:
            out = run_cmd(["robocopy", str(src), str(dst), "/E", "/R:1", "/W:1", "/NFL", "/NDL", "/NP"], timeout=900)
            summary.append(f"- {folder}: robocopy finished ({len(out)} chars log)")
        else:
            if shutil.which("rsync"):
                out = run_cmd(["rsync", "-a", "--ignore-errors", f"{src}/", f"{dst}/"], timeout=900)
                summary.append(f"- {folder}: rsync finished")
            else:
                shutil.copytree(src, dst, dirs_exist_ok=True)
                summary.append(f"- {folder}: copied")
    audit_log("USER_BACKUP", "\\n".join(summary))
    return "\\n".join(summary)

# ---------------- LINUX (SystemRescue) TOOLS ----------------
def linux_scan_system():
    lsblk = run_cmd(["lsblk", "-f", "-o", "NAME,FSTYPE,SIZE,LABEL,MOUNTPOINT,MODEL"])
    efi = run_cmd(["efibootmgr", "-v"])
    dmesg = run_cmd("dmesg -T --level=err,crit | tail -n 25", shell=True)
    sensors = run_cmd("sensors 2>/dev/null || (for t in /sys/class/thermal/thermal_zone*/temp; do echo \\"$t: $(cat $t 2>/dev/null) mC\\"; done | head -n 8)", shell=True)
    return (
        f"=== BLOCK DEVICES ===\\n{lsblk}\\n\\n"
        f"=== UEFI BOOT ENTRIES ===\\n{efi}\\n\\n"
        f"=== KERNEL DISK/HW ERRORS ===\\n{dmesg}\\n\\n"
        f"=== THERMAL SENSORS ===\\n{sensors}"
    )

def linux_smart_health(device: str):
    out = run_cmd(["smartctl", "-H", "-A", device])
    if "nvme" in device:
        out += "\\n\\n=== NVME SMART LOG ===\\n" + run_cmd(["nvme", "smart-log", device])
    return out

def linux_inspect_windows(partition: str, bitlocker_key: str = ""):
    mnt = Path("/mnt/win_ro")
    mnt.mkdir(parents=True, exist_ok=True)
    run_cmd(["umount", str(mnt)])

    if bitlocker_key:
        dl_mnt = Path("/mnt/dislocker")
        dl_mnt.mkdir(parents=True, exist_ok=True)
        run_cmd(["umount", str(dl_mnt)])
        res = run_cmd(["dislocker", "-V", partition, f"-p{bitlocker_key}", "--", str(dl_mnt)])
        dl_file = dl_mnt / "dislocker-file"
        if not dl_file.exists():
            return f"BitLocker unlock failed:\\n{res}"
        res_mnt = run_cmd(["mount", "-o", "loop,ro", str(dl_file), str(mnt)])
    else:
        res_mnt = run_cmd(["mount", "-o", "ro", partition, str(mnt)])

    if "Exit" in res_mnt:
        return f"Failed to mount {partition} read-only:\\n{res_mnt}"

    report = [f"Mounted {partition} read-only at {mnt}"]
    win = mnt / "Windows"
    if not win.exists():
        return f"{partition} mounted, but no Windows directory found."

    report.append("=== WINDOWS EDITION & TYPE ===\\n" + linux_detect_windows_edition(win))

    srt = win / "System32/LogFiles/Srt/SrtTrail.txt"
    if srt.exists():
        report.append("=== SrtTrail.txt (tail) ===\\n" + srt.read_text(errors="ignore")[-2500:])

    dmp_dir = win / "Minidump"
    if dmp_dir.exists():
        dmps = sorted(dmp_dir.glob("*.dmp"), key=lambda p: p.stat().st_mtime)
        report.append(f"=== Minidumps ({len(dmps)}) ===")
        for p in dmps[-5:]:
            report.append(extract_minidump_summary(p))

    cbs = win / "Logs/CBS/CBS.log"
    if cbs.exists():
        errs = [l for l in cbs.read_text(errors="ignore").splitlines()[-800:] if "error" in l.lower() or "corrupt" in l.lower() or "cannot repair" in l.lower()]
        report.append("=== CBS.log Errors ===\\n" + ("\\n".join(errs[-20:]) or "No recent errors"))

    dism = win / "Logs/DISM/dism.log"
    if dism.exists():
        errs = [l for l in dism.read_text(errors="ignore").splitlines()[-500:] if "error" in l.lower()]
        report.append("=== DISM.log Errors ===\\n" + ("\\n".join(errs[-15:]) or "No recent errors"))

    sam = win / "System32/config/SAM"
    if sam.exists():
        report.append("=== Local Accounts (chntpw -l) ===\\n" + run_cmd(["chntpw", "-l", str(sam)]))

    return "\\n\\n".join(report)

def linux_analyze_minidumps():
    dmp_dir = Path("/mnt/win_ro/Windows/Minidump")
    if not dmp_dir.exists():
        return "No Minidump directory mounted at /mnt/win_ro/Windows/Minidump. Call inspect_windows first."
    dmps = sorted(dmp_dir.glob("*.dmp"), key=lambda p: p.stat().st_mtime)
    if not dmps:
        return "No .dmp crash dump files found."
    return "\\n\\n".join([extract_minidump_summary(p) for p in dmps[-5:]])

def linux_backup_hives(partition: str):
    mnt = Path("/mnt/win_ro")
    cfg = mnt / "Windows/System32/config"
    if not cfg.exists():
        res = linux_inspect_windows(partition)
        if not cfg.exists():
            return f"Could not access config hives:\\n{res}"
    stamp = time.strftime("%Y%m%d_%H%M%S")
    dest = BACKUP_ROOT / f"hives_{stamp}"
    dest.mkdir(parents=True, exist_ok=True)
    copied = []
    for hive in ["SAM", "SYSTEM", "SOFTWARE", "SECURITY", "DEFAULT"]:
        src = cfg / hive
        if src.exists():
            shutil.copy2(src, dest / hive)
            copied.append(hive)
    msg = f"Backed up registry hives ({', '.join(copied)}) to {dest}"
    audit_log("BACKUP_HIVES", msg)
    return msg

def linux_backup_user_data(username: str):
    users_root = Path("/mnt/win_ro/Users")
    if not users_root.exists():
        return "Windows partition not mounted at /mnt/win_ro. Call inspect_windows first."
    user_dir = users_root / username
    if not user_dir.exists():
        avail = [p.name for p in users_root.iterdir() if p.is_dir() and p.name not in ("Default", "Public", "All Users", "Default User")]
        return f"User '{username}' not found. Available users: {', '.join(avail)}"
    return copy_user_profile_folders(user_dir, username)

def linux_scan_malware(subpath: str = "Windows/System32"):
    if not CLAMAV_DB.exists() or not any(CLAMAV_DB.glob("*.cvd")):
        return f"No offline ClamAV .cvd database found in {CLAMAV_DB}. Place main.cvd, daily.cvd, and bytecode.cvd there to enable offline malware scans."
    target = Path("/mnt/win_ro") / subpath.lstrip("/")
    if not target.exists():
        return f"Scan target does not exist: {target}. Call inspect_windows first."
    out = run_cmd(["clamscan", f"--database={CLAMAV_DB}", "-r", "-i", str(target)], timeout=600)
    audit_log("MALWARE_SCAN", out[:1500])
    return out

def linux_inspect_linux(partition: str, luks_passphrase: str = ""):
    mnt = Path("/mnt/linux_ro")
    mnt.mkdir(parents=True, exist_ok=True)
    run_cmd(["umount", str(mnt)])
    target_dev = partition

    if luks_passphrase:
        run_cmd(["cryptsetup", "close", "rescue_luks_ro"])
        try:
            proc = subprocess.run(
                ["cryptsetup", "open", "--readonly", partition, "rescue_luks_ro"],
                input=luks_passphrase + "\\n",
                capture_output=True,
                text=True,
                timeout=30,
            )
            if proc.returncode != 0:
                return f"LUKS unlock failed for {partition}:\\n{(proc.stderr or proc.stdout).strip()}"
            target_dev = "/dev/mapper/rescue_luks_ro"
        except Exception as e:
            return f"LUKS unlock error: {e}"

    res_mnt = run_cmd(["mount", "-o", "ro", target_dev, str(mnt)])
    if "Exit" in res_mnt:
        return f"Failed to mount {target_dev} read-only:\\n{res_mnt}\\n(Tip: if this is an LVM PV, run 'vgchange -ay' first via approval; if encrypted, pass luks_passphrase.)"

    etc_dir = mnt / "etc"
    if not etc_dir.exists():
        return f"{target_dev} mounted read-only at {mnt}, but no /etc directory found (this may be /home or /boot, not the root partition)."

    report = [f"Mounted Linux root {target_dev} read-only at {mnt}"]

    os_rel = etc_dir / "os-release"
    if os_rel.exists():
        report.append("=== DISTRO (os-release) ===\\n" + os_rel.read_text(errors="ignore")[:500])

    report.append("=== DISK USAGE (df -h) ===\\n" + run_cmd(["df", "-h", str(mnt)]))

    fstab = etc_dir / "fstab"
    if fstab.exists():
        report.append("=== /etc/fstab ===\\n" + fstab.read_text(errors="ignore")[:1200])
    report.append("=== LIVE UUIDs (blkid) ===\\n" + run_cmd(["blkid"])[:1200])

    # Inspect systemd journal if present, otherwise classic syslog/messages
    jdir = mnt / "var/log/journal"
    if jdir.exists() and shutil.which("journalctl"):
        jout = run_cmd(["journalctl", "-D", str(jdir), "-p", "err", "-n", "30", "--no-pager"], timeout=30)
        report.append("=== systemd journal errors (tail) ===\\n" + jout[:2200])
    else:
        for log_rel in ("var/log/syslog", "var/log/messages", "var/log/boot.log"):
            lp = mnt / log_rel
            if lp.exists():
                tail = "\\n".join(lp.read_text(errors="ignore").splitlines()[-40:])
                report.append(f"=== {log_rel} (tail) ===\\n" + tail[:2000])
                break

    # Package manager logs for interrupted upgrades
    for pkg_rel in ("var/log/apt/term.log", "var/log/pacman.log", "var/log/dnf.log"):
        pp = mnt / pkg_rel
        if pp.exists():
            tail = "\\n".join(pp.read_text(errors="ignore").splitlines()[-25:])
            report.append(f"=== {pkg_rel} (tail) ===\\n" + tail[:1500])

    boot_dir = mnt / "boot"
    if boot_dir.exists():
        kernels = sorted([p.name for p in boot_dir.iterdir() if p.name.startswith(("vmlinuz", "initrd", "initramfs"))])
        report.append("=== /boot kernels & initramfs ===\\n" + (", ".join(kernels[-12:]) or "Empty or separate /boot partition"))

    home_dir = mnt / "home"
    if home_dir.exists():
        users = sorted([p.name for p in home_dir.iterdir() if p.is_dir()])
        report.append("=== /home users ===\\n" + (", ".join(users) or "None found"))

    audit_log("INSPECT_LINUX", f"Mounted {target_dev} read-only")
    return "\\n\\n".join(report)

def linux_backup_home(username: str, subpath: str = ""):
    home_root = Path("/mnt/linux_ro/home")
    if not home_root.exists():
        return "Linux partition not mounted at /mnt/linux_ro. Call inspect_linux first (or mount /home partition)."
    user_dir = (home_root / username).resolve()
    if user_dir.parent != home_root.resolve() or not user_dir.exists():
        avail = [p.name for p in home_root.iterdir() if p.is_dir()]
        return f"Linux user '{username}' not found. Available users: {', '.join(avail)}"
    src = user_dir
    if subpath:
        cand = (user_dir / subpath.lstrip("/")).resolve()
        try:
            cand.relative_to(user_dir)
        except ValueError:
            return "Invalid subpath: must stay inside the user's home directory."
        if not cand.exists():
            return f"Subpath does not exist: {cand}"
        src = cand

    stamp = time.strftime("%Y%m%d_%H%M%S")
    dest = BACKUP_ROOT / f"linux_{username}_{stamp}"
    dest.mkdir(parents=True, exist_ok=True)
    if shutil.which("rsync"):
        out = run_cmd(["rsync", "-a", "--ignore-errors", f"{src}/", f"{dest}/"], timeout=1200)
        msg = f"Backed up Linux data ({src}) via rsync to {dest}\\n{out[:500]}"
    else:
        shutil.copytree(src, dest, dirs_exist_ok=True)
        msg = f"Copied Linux data ({src}) to {dest}"
    audit_log("LINUX_HOME_BACKUP", msg)
    return msg

def _detect_windows_markers(win_path: Path):
    """Read-only filesystem & servicing package check to distinguish Windows Server vs Client and detect server roles."""
    roles = []
    if (win_path / "NTDS" / "ntds.dit").exists() or (win_path / "SYSVOL").exists():
        roles.append("Active Directory Domain Controller (NTDS/SYSVOL)")
    if (win_path / "System32" / "vmms.exe").exists():
        roles.append("Hyper-V")
    if (win_path / "System32" / "inetsrv" / "w3wp.exe").exists():
        roles.append("IIS Web Server")
    if (win_path / "Cluster").exists():
        roles.append("Failover Clustering")
    if (win_path / "System32" / "dns.exe").exists():
        roles.append("DNS Server")
    if (win_path / "System32" / "dhcpssvc.dll").exists():
        roles.append("DHCP Server")

    server_pkg_hits = set()
    client_pkg_hits = set()
    pkg_dir = win_path / "servicing" / "Packages"
    if pkg_dir.exists():
        try:
            for p in pkg_dir.iterdir():
                nm = p.name
                if any(k in nm for k in ("ServerStandard", "ServerDatacenter", "ServerEssentials", "ServerCore", "HyperVServer", "Microsoft-Windows-Server-Features", "ServerManager")):
                    if "Edition" in nm or "ServerCore" in nm or "HyperVServer" in nm or "Server-Features" in nm:
                        server_pkg_hits.add(nm.split("~")[0])
                elif any(k in nm for k in ("ProfessionalEdition", "CoreEdition", "EnterpriseEdition", "EducationEdition", "Client-Desktop-Required")):
                    client_pkg_hits.add(nm.split("~")[0])
                if len(server_pkg_hits) >= 4 and len(client_pkg_hits) >= 4:
                    break
        except Exception:
            pass

    has_server_mgr = (win_path / "System32" / "ServerManager.exe").exists()
    has_explorer = (win_path / "explorer.exe").exists()
    shell_mode = "Desktop Experience" if has_explorer else "Server Core / Minimal Shell"
    return {
        "roles": roles,
        "server_pkgs": sorted(server_pkg_hits)[:4],
        "client_pkgs": sorted(client_pkg_hits)[:4],
        "has_server_mgr": has_server_mgr,
        "shell_mode": shell_mode,
    }

def _format_edition_summary(reg_fields: dict, markers: dict) -> str:
    product = reg_fields.get("ProductName", "")
    install_type = reg_fields.get("InstallationType", "")
    edition_id = reg_fields.get("EditionID", "")
    build = reg_fields.get("CurrentBuildNumber") or reg_fields.get("CurrentBuild", "")
    ver = reg_fields.get("DisplayVersion") or reg_fields.get("ReleaseId", "")

    is_server = (
        install_type.lower() == "server"
        or "server" in product.lower()
        or edition_id.lower().startswith("server")
        or markers["has_server_mgr"]
        or bool(markers["server_pkgs"])
        or any("Active Directory" in r or "Failover" in r for r in markers["roles"])
    )
    os_class = "WINDOWS SERVER" if is_server else "CLIENT WINDOWS (Desktop/Consumer)"
    if not install_type and not product and not markers["server_pkgs"] and not markers["client_pkgs"] and not markers["has_server_mgr"]:
        os_class = "UNKNOWN (insufficient offline metadata)"

    lines = [f"Detected Classification: {os_class}"]
    if product:
        lines.append(f"ProductName: {product}")
    if install_type:
        lines.append(f"InstallationType: {install_type}")
    if edition_id:
        lines.append(f"EditionID: {edition_id}")
    if build or ver:
        win11_note = " (Windows 11 — Microsoft keeps 'Windows 10' in ProductName)" if (not is_server and build.isdigit() and int(build) >= 22000 and "10" in product) else ""
        lines.append(f"Build / Version: {build or '?'} ({ver or 'n/a'}){win11_note}")
    if is_server:
        lines.append(f"Shell Mode: {markers['shell_mode']}")
    if markers["roles"]:
        lines.append("Detected Server Roles: " + ", ".join(markers["roles"]))
    if markers["server_pkgs"] and not product:
        lines.append("Server Packages: " + ", ".join(markers["server_pkgs"]))
    if markers["client_pkgs"] and not product:
        lines.append("Client Packages: " + ", ".join(markers["client_pkgs"]))
    if is_server:
        lines.append("SAFETY NOTE: Use a matching Windows Server ISO for DISM (do NOT use Windows 10/11 ISO). Check ReFS/Cluster/AD DS rules before repairing.")
    if any("Active Directory" in r for r in markers["roles"]):
        lines.append("CRITICAL WARNING: This looks like an Active Directory Domain Controller (NTDS/SYSVOL found). Do NOT reset local SAM or restore stale snapshots.")
    return "\\n".join(lines)

def linux_detect_windows_edition(win_path: Path = None) -> str:
    win = win_path or Path("/mnt/win_ro/Windows")
    if not win.exists():
        return "Windows partition not mounted at /mnt/win_ro. Call inspect_windows first."
    reg_fields = {}
    sw_hive = win / "System32/config/SOFTWARE"
    if sw_hive.exists() and shutil.which("hivexget"):
        for field in ("ProductName", "InstallationType", "EditionID", "CurrentBuildNumber", "DisplayVersion", "ReleaseId"):
            out = run_cmd(["hivexget", str(sw_hive), r"Microsoft\\Windows NT\\CurrentVersion", field])
            if out and "Exit" not in out and "hivexget:" not in out.lower():
                reg_fields[field] = out.strip().splitlines()[0].strip()
    markers = _detect_windows_markers(win)
    summary = _format_edition_summary(reg_fields, markers)
    audit_log("WINDOWS_EDITION_DETECT", summary[:800])
    return summary

# ---------------- WINDOWS PE (Hiren's PE) TOOLS ----------------
def winpe_scan_system():
    vols = run_cmd(["powershell", "-NoProfile", "-Command", "Get-Volume | Select DriveLetter,FileSystemLabel,FileSystem,SizeRemaining,Size | Format-Table -AutoSize"])
    disks = run_cmd(["powershell", "-NoProfile", "-Command", "Get-PhysicalDisk | Select DeviceId,FriendlyName,MediaType,HealthStatus,OperationalStatus,Size | Format-Table -AutoSize"])
    bde = run_cmd(["manage-bde", "-status"])
    return f"=== VOLUMES ===\\n{vols}\\n\\n=== PHYSICAL DISKS ===\\n{disks}\\n\\n=== BITLOCKER STATUS ===\\n{bde}"

def winpe_detect_windows_edition(drive_letter: str) -> str:
    dl = drive_letter.rstrip(":\\\\") + ":"
    win = Path(dl + "\\\\Windows")
    if not win.exists():
        return f"No Windows directory found on {dl}\\\\"
    reg_fields = {}
    sw_hive = f"{dl}\\\\Windows\\\\System32\\\\config\\\\SOFTWARE"
    if Path(sw_hive).exists():
        load = run_cmd(["reg", "load", "HKLM\\\\OFFLINE_SW", sw_hive])
        if "Exit" not in load:
            try:
                q = run_cmd(["reg", "query", r"HKLM\\OFFLINE_SW\\Microsoft\\Windows NT\\CurrentVersion"])
                for line in q.splitlines():
                    parts = re.split(r"\\s{2,}", line.strip())
                    if len(parts) >= 3 and parts[0] in ("ProductName", "InstallationType", "EditionID", "CurrentBuildNumber", "CurrentBuild", "DisplayVersion", "ReleaseId"):
                        reg_fields[parts[0]] = parts[2].strip()
            finally:
                run_cmd(["reg", "unload", "HKLM\\\\OFFLINE_SW"])
    if not reg_fields.get("EditionID"):
        dism_ed = run_cmd(["dism", f"/Image:{dl}\\\\", "/Get-CurrentEdition"])
        m = re.search(r"Current Edition\\s*:\\s*(\\S+)", dism_ed)
        if m:
            reg_fields["EditionID"] = m.group(1).strip()
    markers = _detect_windows_markers(win)
    summary = _format_edition_summary(reg_fields, markers)
    audit_log("WINDOWS_EDITION_DETECT", summary[:800])
    return summary

def winpe_inspect_windows(drive_letter: str):
    dl = drive_letter.rstrip(":\\\\") + ":"
    win = Path(dl + "\\\\Windows")
    if not win.exists():
        return f"No Windows directory found on {dl}\\\\"

    report = [f"Inspecting {dl}\\\\Windows"]
    report.append("=== WINDOWS EDITION & TYPE ===\\n" + winpe_detect_windows_edition(dl))
    srt = win / "System32\\\\LogFiles\\\\Srt\\\\SrtTrail.txt"
    if srt.exists():
        report.append("=== SrtTrail.txt ===\\n" + srt.read_text(errors="ignore")[-2500:])

    evtx = win / "System32\\\\winevt\\\\Logs\\\\System.evtx"
    if evtx.exists():
        ev_out = run_cmd(["wevtutil", "qe", str(evtx), "/lf:true", "/q:*[System[(Level=1 or Level=2)]]", "/c:12", "/rd:true", "/f:text"])
        report.append("=== Recent System.evtx Critical/Errors ===\\n" + ev_out[:3000])

    dmp_dir = win / "Minidump"
    if dmp_dir.exists():
        dmps = sorted(dmp_dir.glob("*.dmp"), key=lambda p: p.stat().st_mtime)
        report.append(f"=== Minidumps ({len(dmps)}) ===")
        for p in dmps[-5:]:
            report.append(extract_minidump_summary(p))

    pkgs = run_cmd(["dism", f"/Image:{dl}\\\\", "/Get-Packages", "/Format:Table"])
    report.append("=== Installed Packages (tail) ===\\n" + "\\n".join(pkgs.splitlines()[-25:]))

    bcd = run_cmd(["bcdedit"])
    report.append("=== Current BCD / Boot Store ===\\n" + bcd[:1500])
    return "\\n\\n".join(report)

def winpe_analyze_minidumps(drive_letter: str):
    dl = drive_letter.rstrip(":\\\\") + ":"
    dmp_dir = Path(dl + "\\\\Windows\\\\Minidump")
    if not dmp_dir.exists():
        return f"No Minidump directory at {dmp_dir}"
    dmps = sorted(dmp_dir.glob("*.dmp"), key=lambda p: p.stat().st_mtime)
    if not dmps:
        return "No .dmp crash dump files found."
    return "\\n\\n".join([extract_minidump_summary(p) for p in dmps[-5:]])

def winpe_find_dism_sources():
    found = []
    for letter in "CDEFGHIJKLMNOPQRSTUVWXYZ":
        for ext in ("wim", "esd"):
            p = Path(f"{letter}:\\\\sources\\\\install.{ext}")
            if p.exists():
                info = run_cmd(["dism", "/Get-WimInfo", f"/WimFile:{p}"])
                found.append(f"Found {p}:\\n{info}")
    if not found:
        return "No mounted Windows install.wim / install.esd found. Remind user to mount Win11/Win10 ISO in File Explorer first!"
    return "\\n\\n".join(found)

def winpe_backup_hives(drive_letter: str):
    dl = drive_letter.rstrip(":\\\\") + ":"
    cfg = Path(dl + "\\\\Windows\\\\System32\\\\config")
    if not cfg.exists():
        return f"Config path not found: {cfg}"
    stamp = time.strftime("%Y%m%d_%H%M%S")
    dest = BACKUP_ROOT / f"hives_{stamp}"
    dest.mkdir(parents=True, exist_ok=True)
    copied = []
    for hive in ["SAM", "SYSTEM", "SOFTWARE", "SECURITY", "DEFAULT"]:
        src = cfg / hive
        if src.exists():
            shutil.copy2(src, dest / hive)
            copied.append(hive)
    msg = f"Backed up registry hives ({', '.join(copied)}) to {dest}"
    audit_log("BACKUP_HIVES", msg)
    return msg

def winpe_backup_user_data(drive_letter: str, username: str):
    dl = drive_letter.rstrip(":\\\\") + ":"
    users_root = Path(dl + "\\\\Users")
    if not users_root.exists():
        return f"Users directory not found on {dl}\\\\"
    user_dir = users_root / username
    if not user_dir.exists():
        avail = [p.name for p in users_root.iterdir() if p.is_dir() and p.name not in ("Default", "Public", "All Users", "Default User")]
        return f"User '{username}' not found. Available users: {', '.join(avail)}"
    return copy_user_profile_folders(user_dir, username)

def winpe_disable_driver(drive_letter: str, driver_name: str):
    clean = re.sub(r"[^A-Za-z0-9_.-]", "", driver_name).removesuffix(".sys")
    if not clean:
        return "Invalid driver name."
    # Always back up hives automatically first
    bkp = winpe_backup_hives(drive_letter)
    dl = drive_letter.rstrip(":\\\\") + ":"
    sys_hive = f"{dl}\\\\Windows\\\\System32\\\\config\\\\SYSTEM"
    show_panel(
        "DISABLE OFFLINE DRIVER",
        f"Driver: {clean}\\nHive: {sys_hive}\\nBackup: {bkp}\\nAction: Sets Start=4 (Disabled) in ControlSet001\\\\Services\\\\{clean}",
        style="yellow"
    )
    if input("Disable this driver? Type 'y' to confirm [y/N]: ").strip().lower() != "y":
        audit_log("DRIVER_DISABLE_DECLINED", clean)
        return "User declined disabling driver."
    load = run_cmd(["reg", "load", "HKLM\\\\OFFLINE_SYS", sys_hive])
    if "Exit" in load:
        return f"Failed to load SYSTEM hive:\\n{load}"
    try:
        key = f"HKLM\\\\OFFLINE_SYS\\\\ControlSet001\\\\Services\\\\{clean}"
        res = run_cmd(["reg", "add", key, "/v", "Start", "/t", "REG_DWORD", "/d", "4", "/f"])
    finally:
        run_cmd(["reg", "unload", "HKLM\\\\OFFLINE_SYS"])
    audit_log("DRIVER_DISABLED", f"{clean}\\n{res}")
    return f"Backup: {bkp}\\nDisabled {clean} (Start=4):\\n{res}"

# ---------------- TOOL DEFINITIONS ----------------
COMMON_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "search_kb",
            "description": "Search offline Windows troubleshooting Markdown playbooks (BSOD codes, BCD, DISM, BitLocker, drivers, malware, Safe Mode).",
            "parameters": {
                "type": "object",
                "properties": {"query": {"type": "string"}},
                "required": ["query"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "save_finding",
            "description": "Save a concise verified diagnostic finding to active_case.json so it survives rebooting between Linux and WinPE.",
            "parameters": {
                "type": "object",
                "properties": {
                    "category": {"type": "string", "description": "e.g. hardware, bitlocker, boot, bsod, driver, account"},
                    "summary": {"type": "string", "description": "Short factual finding with device/path/code"}
                },
                "required": ["category", "summary"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "propose_repair",
            "description": "Propose a single state-changing repair command. Scans for destructive patterns and prompts human confirmation before running.",
            "parameters": {
                "type": "object",
                "properties": {
                    "reason": {"type": "string"},
                    "command": {"type": "string"}
                },
                "required": ["reason", "command"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "submit_diagnosis_plan",
            "description": "Present the determined root cause and an ordered step-by-step repair plan. The user keeps full permission to approve [y], skip [s], or abort [a] every command. Steps for the other OS (linux vs winpe) are automatically saved to active_case.json to resume after reboot.",
            "parameters": {
                "type": "object",
                "properties": {
                    "root_cause": {"type": "string", "description": "Clear explanation of the primary root cause determined from evidence"},
                    "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
                    "evidence": {"type": "string", "description": "Specific log lines, BugCheck codes, SMART data, or EFI entries proving the diagnosis"},
                    "dual_boot_notes": {"type": "string", "description": "Any dual-boot safety note (e.g. preserve Linux GRUB/EFI before bcdboot)"},
                    "actions": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "title": {"type": "string"},
                                "target_os": {"type": "string", "enum": ["linux", "winpe", "any"]},
                                "risk": {"type": "string", "enum": ["low", "medium", "high"]},
                                "reason": {"type": "string"},
                                "command": {"type": "string"}
                            },
                            "required": ["title", "target_os", "reason", "command"]
                        }
                    }
                },
                "required": ["root_cause", "confidence", "evidence", "actions"]
            }
        }
    }
]

LINUX_TOOLS = COMMON_TOOLS + [
    {"type": "function", "function": {"name": "scan_system", "description": "Read-only scan of disks, partitions, UEFI boot entries, kernel errors, and thermal sensors.", "parameters": {"type": "object", "properties": {}}}},
    {"type": "function", "function": {"name": "smart_health", "description": "Check SMART disk health for a block device (e.g., /dev/nvme0n1 or /dev/sda).", "parameters": {"type": "object", "properties": {"device": {"type": "string"}}, "required": ["device"]}}},
    {"type": "function", "function": {"name": "inspect_windows", "description": "Mount a Windows partition read-only and read edition (Server vs Client), SrtTrail.txt, parsed Minidumps, CBS.log, DISM.log, and SAM users.", "parameters": {"type": "object", "properties": {"partition": {"type": "string"}, "bitlocker_key": {"type": "string", "description": "Optional 48-digit BitLocker recovery key"}}, "required": ["partition"]}}},
    {"type": "function", "function": {"name": "detect_windows_edition", "description": "Determine whether the mounted Windows OS is Windows Server or Client Windows (Home/Pro/Enterprise) and detect server roles (AD DS/DC, Hyper-V, IIS, Failover Cluster, DNS, DHCP).", "parameters": {"type": "object", "properties": {}}}},
    {"type": "function", "function": {"name": "analyze_minidumps", "description": "Parse Windows .dmp BSOD crash dumps for BugCheck codes and referenced .sys drivers.", "parameters": {"type": "object", "properties": {}}}},
    {"type": "function", "function": {"name": "backup_hives", "description": "Safely copy Windows Registry hives to ${config.volumeLabel}/backups before making repairs.", "parameters": {"type": "object", "properties": {"partition": {"type": "string"}}, "required": ["partition"]}}},
    {"type": "function", "function": {"name": "backup_user_data", "description": "Back up Desktop, Documents, Pictures, and Downloads for a Windows user to ${config.volumeLabel}/backups.", "parameters": {"type": "object", "properties": {"username": {"type": "string"}}, "required": ["username"]}}},
    {"type": "function", "function": {"name": "inspect_linux", "description": "Mount an offline Linux root partition read-only (optional LUKS passphrase) and inspect os-release, disk space, /etc/fstab vs blkid UUIDs, systemd journal/syslog errors, package logs, /boot kernels, and /home users.", "parameters": {"type": "object", "properties": {"partition": {"type": "string", "description": "e.g. /dev/nvme0n1p5"}, "luks_passphrase": {"type": "string", "description": "Optional LUKS passphrase if encrypted"}}, "required": ["partition"]}}},
    {"type": "function", "function": {"name": "backup_linux_home", "description": "Safely back up a Linux user's /home/<username> (or a subpath) via rsync to ${config.volumeLabel}/backups.", "parameters": {"type": "object", "properties": {"username": {"type": "string"}, "subpath": {"type": "string", "description": "Optional subfolder inside home, e.g. Documents"}}, "required": ["username"]}}},
    {"type": "function", "function": {"name": "scan_malware", "description": "Run offline ClamAV scan on mounted Windows folder if signature DB is present on USB.", "parameters": {"type": "object", "properties": {"subpath": {"type": "string", "description": "Relative path under /mnt/win_ro, e.g. Windows/System32"}}}}}
]

WINPE_TOOLS = COMMON_TOOLS + [
    {"type": "function", "function": {"name": "scan_system", "description": "Read-only scan of Windows volumes, physical disk health, and BitLocker status.", "parameters": {"type": "object", "properties": {}}}},
    {"type": "function", "function": {"name": "inspect_windows", "description": "Inspect offline Windows edition (Server vs Client), server roles, SrtTrail.txt, System.evtx Critical/Errors, parsed Minidumps, Packages, and BCD.", "parameters": {"type": "object", "properties": {"drive_letter": {"type": "string", "description": "e.g. C"}}, "required": ["drive_letter"]}}},
    {"type": "function", "function": {"name": "detect_windows_edition", "description": "Determine whether the offline Windows install is Windows Server or Client Windows (Home/Pro/Enterprise) and detect server roles (AD DS/DC, Hyper-V, IIS, Failover Cluster, DNS, DHCP).", "parameters": {"type": "object", "properties": {"drive_letter": {"type": "string", "description": "e.g. C"}}, "required": ["drive_letter"]}}},
    {"type": "function", "function": {"name": "analyze_minidumps", "description": "Parse Windows .dmp BSOD crash dumps for BugCheck codes and referenced .sys drivers.", "parameters": {"type": "object", "properties": {"drive_letter": {"type": "string"}}, "required": ["drive_letter"]}}},
    {"type": "function", "function": {"name": "find_dism_sources", "description": "Scan all mounted drives for Windows install.wim or install.esd and list edition indexes.", "parameters": {"type": "object", "properties": {}}}},
    {"type": "function", "function": {"name": "backup_hives", "description": "Safely copy Windows Registry hives to ${config.volumeLabel}/backups before making repairs.", "parameters": {"type": "object", "properties": {"drive_letter": {"type": "string"}}, "required": ["drive_letter"]}}},
    {"type": "function", "function": {"name": "backup_user_data", "description": "Back up Desktop, Documents, Pictures, and Downloads for a Windows user via robocopy to ${config.volumeLabel}/backups.", "parameters": {"type": "object", "properties": {"drive_letter": {"type": "string"}, "username": {"type": "string"}}, "required": ["drive_letter", "username"]}}},
    {"type": "function", "function": {"name": "disable_driver", "description": "Safely back up SYSTEM hive and disable a crashing .sys driver offline (Start=4) with human confirmation.", "parameters": {"type": "object", "properties": {"drive_letter": {"type": "string"}, "driver_name": {"type": "string"}}, "required": ["drive_letter", "driver_name"]}}}
]

ACTIVE_TOOLS = WINPE_TOOLS if IS_WINDOWS else LINUX_TOOLS
CURRENT_OS_KEY = "winpe" if IS_WINDOWS else "linux"
OS_NAME = "Windows PE (Hiren's BootCD PE)" if IS_WINDOWS else "SystemRescue Linux"

def execute_action_plan(actions, header_text=""):
    """Interactive human-in-the-loop runner for an ordered repair plan."""
    if header_text:
        show_panel("ROOT-CAUSE DIAGNOSIS & PLAN", header_text, style="cyan")
    if not actions:
        return "Plan had no actions."

    results = []
    deferred = []
    aborted = False

    for idx, act in enumerate(actions, start=1):
        title = act.get("title", f"Step {idx}")
        target_os = str(act.get("target_os", "any")).lower()
        risk = str(act.get("risk", "medium")).lower()
        reason = act.get("reason", "")
        command = str(act.get("command", "")).strip()

        if target_os not in ("any", CURRENT_OS_KEY):
            deferred.append(act)
            results.append(f"Step {idx} ({title}) -> SAVED for {target_os.upper()} after reboot.")
            print_dim(f"Step {idx} [{target_os.upper()}]: {title} (saved to active_case.json for reboot)")
            continue

        if aborted:
            results.append(f"Step {idx} ({title}) -> SKIPPED (plan aborted by user).")
            continue

        dangers = detect_danger(command)
        border = "red" if dangers or risk == "high" else "yellow"
        body = (
            f"Step {idx}/{len(actions)}: {title}  [Risk: {risk.upper()}]\\n"
            f"Reason: {reason}\\n"
            f"Command: {command}"
        )
        if dangers:
            body += "\\n\\nHIGH-RISK FLAGS:\\n" + "\\n".join([f"  - {d}" for d in dangers])
        show_panel(f"APPROVE ACTION {idx}/{len(actions)}", body, style=border)

        if dangers:
            ans = input("Type 'CONFIRM' to run, 'skip' to skip, or 'abort' to stop: ").strip()
            ans_low = ans.lower()
            if ans_low in ("s", "skip", "n", "no", "next"):
                audit_log("PLAN_STEP_SKIPPED", f"{title}: {command}")
                results.append(f"Step {idx} ({title}) -> SKIPPED by user.")
                continue
            if ans_low in ("a", "abort", "stop", "cancel"):
                audit_log("PLAN_ABORTED", f"Stopped at {title}")
                results.append(f"Step {idx} ({title}) -> ABORTED by user.")
                aborted = True
                continue
            if ans != "CONFIRM":
                audit_log("PLAN_STEP_DECLINED_HIGH_RISK", f"{title}: {command}")
                results.append(f"Step {idx} ({title}) -> DECLINED (high-risk confirmation not given).")
                continue
        else:
            ans = input("Run this step? [yes / skip / abort]: ").strip().lower()
            if ans in ("a", "abort", "stop", "cancel"):
                audit_log("PLAN_ABORTED", f"Stopped at {title}")
                results.append(f"Step {idx} ({title}) -> ABORTED by user.")
                aborted = True
                continue
            if ans not in ("y", "yes", "ok", "run", "go", "do it", "approve"):
                audit_log("PLAN_STEP_SKIPPED", f"{title}: {command}")
                results.append(f"Step {idx} ({title}) -> SKIPPED by user.")
                continue

        audit_log("PLAN_STEP_EXECUTED", f"{title}\\nCommand: {command}")
        out = run_cmd(command, shell=True, timeout=1800)
        audit_log("PLAN_STEP_OUTPUT", out[:2000])
        case = load_case()
        case.setdefault("repairs", []).append({"time": time.strftime("%Y-%m-%d %H:%M:%S"), "os": OS_NAME, "command": command, "reason": title})
        save_case(case)
        results.append(f"Step {idx} ({title}) -> EXECUTED:\\n{out[:1200]}")

    # Persist any steps waiting for the other OS (e.g. WinPE DISM/SFC/bcdboot)
    case = load_case()
    if deferred:
        case["pending_actions"] = deferred
    elif not aborted:
        case["pending_actions"] = []
    save_case(case)

    if deferred:
        print_dim(f"Saved {len(deferred)} step(s) for the other OS. Reboot and launch the agent — it will pick up automatically.")
    return "\\n\\n".join(results)

def tool_submit_diagnosis_plan(args: dict) -> str:
    root_cause = args.get("root_cause", "Unknown")
    confidence = args.get("confidence", "medium")
    evidence = args.get("evidence", "")
    dual_notes = args.get("dual_boot_notes", "")
    actions = args.get("actions", []) or []

    record_case_finding("root_cause", f"[{confidence.upper()}] {root_cause}")
    if GUI_MODE:
        return gui_request_plan(
            title="Root-Cause Diagnosis & Repair Plan",
            root_cause=root_cause,
            confidence=confidence,
            evidence=evidence,
            dual_notes=dual_notes,
            actions=actions,
        )
    summary_lines = [
        f"Root Cause ({confidence.upper()} confidence): {root_cause}",
        f"Evidence: {evidence}",
    ]
    if dual_notes:
        summary_lines.append(f"Dual-Boot Safety Note: {dual_notes}")
    summary_lines.append(f"\\nProposed Plan ({len(actions)} step(s)):")
    for idx, act in enumerate(actions, start=1):
        summary_lines.append(f"  {idx}. [{str(act.get('target_os', 'any')).upper()} | {act.get('risk', 'medium')}] {act.get('title', 'Action')}")

    return execute_action_plan(actions, "\\n".join(summary_lines))

def build_system_prompt() -> str:
    reasoning_rule = (
        "9. Before proposing any repair, briefly state: (a) Evidence observed, (b) Root-cause hypothesis, (c) Risk level, and (d) Rollback/backup plan."
        if ${config.reasoningMode === 'structured' ? 'True' : 'False'}
        else "9. Keep responses direct and concise while citing concrete log evidence."
    )
    pending = load_case().get("pending_actions", [])
    pending_note = f"\\nPending actions waiting from previous OS session: {len(pending)} step(s)." if pending else ""
    return f"""You are an autonomous root-cause Windows, Windows Server, Linux & Dual-Boot Rescue Engineer booted inside: {OS_NAME}.
Backup directory available on USB: {BACKUP_ROOT}
Session audit log: {SESSION_LOG}
Active cross-OS case file: {CASE_FILE}

{format_case_context()}{pending_note}

Strict Operating Rules:
1. Gather all facts automatically with read-only tools (\`scan_system\`, \`smart_health\`, \`inspect_windows\`, \`detect_windows_edition\`, \`inspect_linux\`, \`analyze_minidumps\`, \`search_kb\`). Do NOT ask the user to run diagnostics or type slash commands manually.
2. Determine the **root cause** yourself from the evidence, check disk health BEFORE software repairs, identify whether a Windows target is **Client Windows vs. Windows Server** (and check server roles like AD DS/Domain Controller, Hyper-V, Cluster, IIS), and check for **BitLocker / LUKS** and **dual-boot Linux (GRUB/systemd-boot/EFI)** BEFORE any bootloader change.
3. For dual-boot Windows + Linux laptops, ALWAYS include an EFI partition backup step before any \`bcdboot\` or \`grub-install\` command and NEVER propose \`bootrec /fixmbr\` on GPT/UEFI.
4. For Windows Server targets: ALWAYS match a Windows Server ISO (never Windows 10/11 ISO) for DISM, NEVER run \`chkdsk /f\` on ReFS or offline Cluster volumes, and if **Active Directory DC** (\`NTDS\\\\ntds.dit\`) is present, NEVER reset local SAM or restore stale snapshots—use DSRM and \`NTDS\`/\`SYSVOL\` backups instead.
5. For Linux repairs: NEVER propose \`fsck\` on a mounted partition, prefer \`btrfs check --readonly\` before anything destructive, and use \`backup_linux_home\` before major filesystem or upgrade fixes. For Windows registry/driver edits, ALWAYS call \`backup_hives\` first.
6. Tag each step in \`submit_diagnosis_plan\` with \`target_os\`: \`"linux"\`, \`"winpe"\`, or \`"any"\`. Steps for the other OS are automatically saved and resume on the next boot.
7. Use \`save_finding\` whenever you verify key facts (Windows edition/Server vs Client, server roles, partition, BitLocker/LUKS, SMART, BugCheck, fstab/UUID mismatch, EFI entries).
8. Speak in plain, friendly English. Ask the user only for things you cannot read yourself (such as a 48-digit BitLocker Recovery Key, LUKS passphrase, or RAID driver folder) or permission to execute proposed repair commands.
{reasoning_rule}"""

ALLOWED_TOOL_NAMES = [t["function"]["name"] for t in ACTIVE_TOOLS]

def dispatch_tool(name, args):
    if name == "search_kb":
        return tool_search_kb(args.get("query", ""))
    if name == "save_finding":
        return record_case_finding(args.get("category", "note"), args.get("summary", ""))
    if name == "propose_repair":
        return tool_propose_repair(args.get("reason", ""), args.get("command", ""))
    if name == "submit_diagnosis_plan":
        return tool_submit_diagnosis_plan(args)
    if IS_WINDOWS:
        if name == "scan_system": return winpe_scan_system()
        if name == "inspect_windows": return winpe_inspect_windows(args.get("drive_letter", "C"))
        if name == "detect_windows_edition": return winpe_detect_windows_edition(args.get("drive_letter", "C"))
        if name == "analyze_minidumps": return winpe_analyze_minidumps(args.get("drive_letter", "C"))
        if name == "find_dism_sources": return winpe_find_dism_sources()
        if name == "backup_hives": return winpe_backup_hives(args.get("drive_letter", "C"))
        if name == "backup_user_data": return winpe_backup_user_data(args.get("drive_letter", "C"), args.get("username", ""))
        if name == "disable_driver": return winpe_disable_driver(args.get("drive_letter", "C"), args.get("driver_name", ""))
    else:
        if name == "scan_system": return linux_scan_system()
        if name == "smart_health": return linux_smart_health(args.get("device", ""))
        if name == "inspect_windows": return linux_inspect_windows(args.get("partition", ""), args.get("bitlocker_key", ""))
        if name == "detect_windows_edition": return linux_detect_windows_edition()
        if name == "analyze_minidumps": return linux_analyze_minidumps()
        if name == "backup_hives": return linux_backup_hives(args.get("partition", ""))
        if name == "backup_user_data": return linux_backup_user_data(args.get("username", ""))
        if name == "inspect_linux": return linux_inspect_linux(args.get("partition", ""), args.get("luks_passphrase", ""))
        if name == "backup_linux_home": return linux_backup_home(args.get("username", ""), args.get("subpath", ""))
        if name == "scan_malware": return linux_scan_malware(args.get("subpath", "Windows/System32"))
    return f"ERROR: Unknown tool '{name}'. Allowed tools for {OS_NAME}: {', '.join(ALLOWED_TOOL_NAMES)}"

def trim_context(messages, max_chars: int = ${Math.round(config.contextSize * 2.2)}):
    """Condense older bulky tool outputs to stay safely inside the LLM context window."""
    if not ${config.autoContextTrim ? 'True' : 'False'}:
        return messages
    total = sum(len(json.dumps(m)) for m in messages)
    if total <= max_chars:
        return messages
    # Always preserve system prompt (0) and the last 6 messages verbatim
    trimmed = [messages[0]]
    cutoff = max(1, len(messages) - 6)
    for m in messages[1:cutoff]:
        if m.get("role") == "tool" and len(str(m.get("content", ""))) > 500:
            trimmed.append({**m, "content": str(m["content"])[:400] + "\\n...[older output condensed to save context]"})
        else:
            trimmed.append(m)
    trimmed.extend(messages[cutoff:])
    return trimmed

def run_fast_triage() -> str:
    print_dim("Running deterministic read-only triage sweep...")
    parts = [winpe_scan_system() if IS_WINDOWS else linux_scan_system()]
    if IS_WINDOWS:
        parts.append("=== DISM SOURCES ===\\n" + winpe_find_dism_sources()[:1200])
    return "\\n\\n".join(parts)[:${config.maxToolOutputChars}]

def run_full_diagnose() -> str:
    """Comprehensive read-only sweep tailored for autonomous root-cause analysis (dual-boot aware)."""
    print_dim("Running full read-only root-cause diagnostic sweep...")
    parts = []
    if IS_WINDOWS:
        parts.append(winpe_scan_system())
        parts.append("=== DISM SOURCES ===\\n" + winpe_find_dism_sources()[:1200])
        for dl in ("C", "D", "E"):
            if Path(f"{dl}:\\\\Windows").exists():
                parts.append(f"=== WINDOWS CHECK ({dl}:) ===\\n" + winpe_inspect_windows(dl)[:2500])
                break
    else:
        parts.append(linux_scan_system())
        # Auto-check SMART health on primary internal NVMe/SATA drives
        disks = run_cmd("lsblk -dn -o NAME,TYPE | awk '$2==\\"disk\\" {print $1}' | head -n 3", shell=True).splitlines()
        for d in disks:
            d = d.strip()
            if d and not d.startswith("loop"):
                parts.append(f"=== SMART HEALTH (/dev/{d}) ===\\n" + run_cmd(["smartctl", "-H", f"/dev/{d}"])[:600])
        # Detect dual-boot Linux EFI entries
        efi_raw = run_cmd(["efibootmgr", "-v"])
        dual_hits = [k for k in ("ubuntu", "fedora", "arch", "debian", "grub", "systemd", "opensuse", "manjaro", "refind") if k in efi_raw.lower()]
        if dual_hits:
            parts.append(f"=== DUAL-BOOT / LINUX EFI DETECTED ===\\nLinux boot entries matched: {', '.join(dual_hits)}. Protect EFI/GRUB before any bootloader repair!")
        # List detected Linux filesystem partitions so agent can call inspect_linux immediately
        lx_parts = run_cmd("lsblk -pn -o NAME,FSTYPE,SIZE,LABEL | grep -E 'ext4|btrfs|xfs|crypto_LUKS|LVM2_member'", shell=True).strip()
        if lx_parts:
            parts.append("=== LINUX PARTITIONS DETECTED ===\\n" + lx_parts + "\\n(Use inspect_linux to examine logs, /etc/fstab, /boot kernels, and /home users read-only.)")
    return "\\n\\n".join(parts)[:${config.maxToolOutputChars}]

def export_case_report() -> Path:
    case = load_case()
    out = BACKUP_ROOT / f"rescue_report_{time.strftime('%Y%m%d_%H%M%S')}.md"
    lines = ["# RescueDrive Diagnostic Report", f"- Generated: {time.strftime('%Y-%m-%d %H:%M:%S')}", f"- OS Mode: {OS_NAME}", "", "## Saved Findings"]
    for f in case.get("findings", []):
        lines.append(f"- **[{f.get('os')} | {f.get('category')}]** {f.get('summary')}")
    if not case.get("findings"):
        lines.append("- (None saved yet)")
    lines.extend(["", "## Executed Repairs"])
    for r in case.get("repairs", []):
        lines.append(f"- **[{r.get('os')} | {r.get('time')}]** \`{r.get('command')}\` — {r.get('reason')}")
    if not case.get("repairs"):
        lines.append("- (None executed yet)")
    out.write_text("\\n".join(lines) + "\\n", encoding="utf-8")
    return out

def call_llm(messages):
    safe_messages = trim_context(messages)
    payload = {
        "model": "local",
        "messages": safe_messages,
        "tools": ACTIVE_TOOLS,
        "temperature": ${config.temperature},
        "top_p": ${config.topP},
        "repeat_penalty": ${config.repeatPenalty}
    }
    req = urllib.request.Request(
        API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=300) as resp:
        return json.loads(resp.read().decode("utf-8"))

def run_agent_turn(messages, user_in: str):
    audit_log("USER_PROMPT", user_in[:2000])
    messages.append({"role": "user", "content": user_in})
    messages[0] = {"role": "system", "content": build_system_prompt()}

    steps = 0
    while steps < 10:
        steps += 1
        try:
            resp = call_llm(messages)
        except urllib.error.URLError as e:
            print(f"[!] Cannot reach LLM server at {API_URL}: {e}")
            break
        msg = resp["choices"][0]["message"]
        messages.append(msg)

        tool_calls = msg.get("tool_calls")
        if tool_calls:
            for tc in tool_calls:
                fn = tc["function"]["name"]
                raw_args = tc["function"].get("arguments", "{}")
                args = parse_json_args(raw_args)
                if not isinstance(args, dict):
                    result = f"ERROR: Tool arguments for '{fn}' must be a valid JSON object matching its schema."
                else:
                    print_dim(f"Calling {fn}({args})...")
                    audit_log("TOOL_CALL", f"{fn}({args})")
                    result = dispatch_tool(fn, args)
                messages.append({
                    "role": "tool",
                    "tool_call_id": tc.get("id", fn),
                    "content": str(result)
                })
        else:
            text = msg.get("content", "").strip()
            audit_log("AI_RESPONSE", text[:2000])
            print_ai(text)
            break
    else:
        print_dim("Reached max tool-call steps for this turn. Tell me if you want me to continue.")

def main():
    audit_log("SESSION_START", f"OS={OS_NAME} AI_DIR={AI_DIR}")
    case_data = load_case()
    pending = case_data.get("pending_actions", [])
    ready_here = [a for a in pending if str(a.get("target_os", "any")).lower() in ("any", CURRENT_OS_KEY)]
    findings_count = len(case_data.get("findings", []))

    show_panel(
        f"AI Rescue Agent ({OS_NAME})",
        f"USB Data Root: {AI_DIR}\\n"
        f"Saved Notes: {findings_count} finding(s), {len(pending)} pending step(s)\\n"
        f"Audit Log: {SESSION_LOG}\\n\\n"
        "No commands needed — just tell me what's wrong in plain English, or press Enter to start checking automatically.\\n"
        "You will be asked to approve (yes / skip / abort) every change before anything runs. Type 'exit' when done.",
        style="green"
    )
    messages = [{"role": "system", "content": build_system_prompt()}]
    auto_diagnosed = findings_count > 0

    # Auto-resume pending steps saved before rebooting into this OS
    if ready_here:
        print_dim(f"Found {len(ready_here)} saved repair step(s) ready for {OS_NAME}. Starting review...")
        res = execute_action_plan(pending, f"Resuming saved repair plan in {OS_NAME}")
        run_agent_turn(
            messages,
            f"I just rebooted into {OS_NAME} and reviewed the saved repair steps. Here are the results:\\n{res[:2500]}\\n\\n"
            "Summarize what succeeded, what was skipped or still remains, and tell me the next step in plain English."
        )

    while True:
        try:
            prompt_label = "\\nYou (press Enter to check automatically)> " if not auto_diagnosed else "\\nYou> "
            user_in = input(prompt_label).strip()
        except (EOFError, KeyboardInterrupt):
            break
        low = user_in.lower()
        if low in ("exit", "quit", "bye"):
            break

        # Optional hidden power-user shortcuts (never required)
        if low == "/case":
            show_panel("Active Cross-OS Case Notes", format_case_context(), style="cyan")
            continue
        if low == "/export":
            report = export_case_report()
            print_dim(f"Exported Markdown report to {report}")
            continue
        if low == "/reset":
            if CASE_FILE.exists():
                CASE_FILE.unlink()
            messages = [{"role": "system", "content": build_system_prompt()}]
            auto_diagnosed = False
            print_dim("Cleared saved notes and started a fresh session.")
            continue
        if low == "/plan":
            pending = load_case().get("pending_actions", [])
            if not pending:
                print_dim("No pending repair steps saved right now.")
            else:
                res = execute_action_plan(pending, f"Resuming {len(pending)} saved action(s) in {OS_NAME}")
                run_agent_turn(messages, f"I reviewed the saved plan steps. Results:\\n{res[:2000]}")
            continue

        # Pressing Enter on a fresh session or typing any first problem description automatically runs the read-only sweep
        if not user_in:
            if auto_diagnosed:
                continue
            print_dim("Running automatic read-only system check...")
            snapshot = run_full_diagnose()
            auto_diagnosed = True
            user_in = (
                "Autonomously inspect this machine, determine the root cause of any problem, "
                "check dual-boot Linux/EFI safety and BitLocker status, and call submit_diagnosis_plan "
                "with ordered backup and repair steps so I can approve, skip, or abort each one.\\n\\n"
                + snapshot
            )
        elif low == "/diagnose" or not auto_diagnosed:
            problem_note = "" if low == "/diagnose" else f"User reported: {user_in}\\n\\n"
            print_dim("Checking system hardware, boot entries, and Windows logs (read-only)...")
            snapshot = run_full_diagnose()
            auto_diagnosed = True
            user_in = (
                f"{problem_note}"
                "Autonomously determine the root cause using this read-only system sweep. "
                "Inspect the Windows partition further if needed (read-only) and search the KB (including dual-boot and WinRE safety). "
                "Once you find the root cause, call submit_diagnosis_plan with ordered backup and repair steps "
                "so I can approve, skip, or abort each step myself. Do NOT execute destructive commands outside the plan.\\n\\n"
                + snapshot
            )
        elif low == "/triage":
            snapshot = run_fast_triage()
            user_in = (
                "Here is a quick read-only triage snapshot. Summarize disk/BitLocker/boot health, "
                "save key findings, and suggest the next step:\\n\\n" + snapshot
            )

        run_agent_turn(messages, user_in)

# ---------------- LOCAL OFFLINE WEB GUI (--gui) ----------------
GUI_LOCK = threading.Lock()
GUI_TOKEN = secrets.token_urlsafe(24)
GUI_WAIT_EVENT = threading.Event()
GUI_MESSAGES = [{"role": "system", "content": ""}]
GUI_AUTO_DIAGNOSED = False
GUI_STATE = {
    "os_name": OS_NAME,
    "os_key": CURRENT_OS_KEY,
    "ai_dir": str(AI_DIR),
    "session_log": SESSION_LOG.name,
    "active_model": ACTIVE_MODEL_NAME,
    "available_models": list_available_models(),
    "model_switching": False,
    "busy": False,
    "status_text": "Ready",
    "messages": [],
    "active_plan": None,
    "case_data": {"findings": [], "repairs": [], "pending_actions": []},
    "pending_here": 0,
}
_GUI_PLAN_RESULT = ""
_GUI_STANDALONE_PLAN = False

def _gui_refresh_case():
    data = load_case()
    pending = data.get("pending_actions", [])
    ready = [a for a in pending if str(a.get("target_os", "any")).lower() in ("any", CURRENT_OS_KEY)]
    GUI_STATE["case_data"] = data
    GUI_STATE["pending_here"] = len(ready)
    GUI_STATE["active_model"] = ACTIVE_MODEL_NAME
    GUI_STATE["available_models"] = list_available_models()

def _switch_llm_model_worker(filename: str):
    global ACTIVE_MODEL_NAME, ACTIVE_MODEL_PATH, MANAGED_LLM_PROC
    target = MODELS_DIR / filename
    try:
        # Strict validation: must exist inside AI_DIR/models and end with .gguf
        if not target.exists() or target.parent.resolve() != MODELS_DIR.resolve() or target.suffix.lower() != ".gguf":
            with GUI_LOCK:
                GUI_STATE["model_switching"] = False
                GUI_STATE["busy"] = False
                GUI_STATE["status_text"] = "Ready"
                GUI_STATE["messages"].append({"role": "assistant", "model": ACTIVE_MODEL_NAME, "content": f"Model file not found: {filename}"})
            return

        with GUI_LOCK:
            GUI_STATE["model_switching"] = True
            GUI_STATE["busy"] = True
            GUI_STATE["status_text"] = f"Switching to {filename}..."
        audit_log("MODEL_SWITCH_START", f"Target={filename}")

        if MANAGED_LLM_PROC is not None:
            try:
                MANAGED_LLM_PROC.terminate()
                MANAGED_LLM_PROC.wait(timeout=5)
            except Exception:
                pass
            MANAGED_LLM_PROC = None

        if IS_WINDOWS:
            run_cmd(["taskkill", "/F", "/IM", "llamafile.exe"])
            bin_path = str(AI_DIR / "bin" / "llamafile.exe")
            log_path = Path(os.environ.get("TEMP", str(BACKUP_ROOT))) / "llamafile.log"
        else:
            run_cmd(["pkill", "-f", "/tmp/llamafile"])
            staged = Path("/tmp/llamafile")
            bin_path = str(staged if staged.exists() else (AI_DIR / "bin" / "llamafile"))
            log_path = Path("/tmp/llamafile.log")
        time.sleep(1)

        cmd = [
            bin_path, "-m", str(target), "--server",
            "--host", "127.0.0.1", "--port", str(LLM_PORT),
            "--jinja", "-c", str(LLM_CTX), "-t", str(INFER_THREADS),
            "--flash-attn", LLM_FLASH_ATTN,
            "--gpu", LLM_GPU_FLAG,
        ]
        if LLM_KV_QUANT != "f16":
            cmd.extend(["--cache-type-k", LLM_KV_QUANT, "--cache-type-v", LLM_KV_QUANT])

        log_fh = open(log_path, "wb")
        MANAGED_LLM_PROC = subprocess.Popen(cmd, stdout=log_fh, stderr=subprocess.STDOUT)

        ready = False
        for _ in range(120):
            if MANAGED_LLM_PROC.poll() is not None:
                break
            try:
                with urllib.request.urlopen(HEALTH_URL, timeout=2) as r:
                    if r.status == 200:
                        ready = True
                        break
            except Exception:
                pass
            time.sleep(1)

        if ready:
            ACTIVE_MODEL_NAME = filename
            ACTIVE_MODEL_PATH = str(target)
            audit_log("MODEL_SWITCH_DONE", f"Active={filename}")
            with GUI_LOCK:
                GUI_STATE["active_model"] = ACTIVE_MODEL_NAME
                GUI_STATE["model_switching"] = False
                GUI_STATE["busy"] = False
                GUI_STATE["status_text"] = "Ready"
                GUI_STATE["messages"].append({
                    "role": "assistant",
                    "model": ACTIVE_MODEL_NAME,
                    "content": f"Switched active LLM to **{ACTIVE_MODEL_NAME}**. Your chat history and saved findings are preserved.",
                })
        else:
            audit_log("MODEL_SWITCH_FAILED", f"Target={filename}")
            with GUI_LOCK:
                GUI_STATE["model_switching"] = False
                GUI_STATE["busy"] = False
                GUI_STATE["status_text"] = "Model switch failed"
                GUI_STATE["messages"].append({
                    "role": "assistant",
                    "model": ACTIVE_MODEL_NAME,
                    "content": f"Failed to load **{filename}** (check {log_path}). You may not have enough free RAM for this model.",
                })
    except Exception as exc:
        with GUI_LOCK:
            GUI_STATE["model_switching"] = False
            GUI_STATE["busy"] = False
            GUI_STATE["status_text"] = "Ready"
            GUI_STATE["messages"].append({
                "role": "assistant",
                "model": ACTIVE_MODEL_NAME,
                "content": f"Error switching model: {exc}",
            })

def _gui_snapshot():
    with GUI_LOCK:
        _gui_refresh_case()
        return json.loads(json.dumps(GUI_STATE))

def _gui_prepare_plan_steps(actions):
    steps = []
    first_ready = -1
    for idx, act in enumerate(actions or []):
        cmd = str(act.get("command", "")).strip()
        target = str(act.get("target_os", "any")).lower()
        dangers = detect_danger(cmd)
        status = "pending"
        if target not in ("any", CURRENT_OS_KEY):
            status = "deferred"
        elif first_ready == -1:
            first_ready = idx
        steps.append({
            "title": act.get("title", f"Step {idx + 1}"),
            "target_os": target,
            "risk": str(act.get("risk", "high" if dangers else "medium")).lower(),
            "reason": act.get("reason", ""),
            "command": cmd,
            "dangers": dangers,
            "status": status,
            "output": "",
        })
    return steps, first_ready

def _gui_finalize_plan(aborted: bool):
    plan = GUI_STATE.get("active_plan")
    if not plan:
        return ""
    deferred = []
    summary = []
    for idx, st in enumerate(plan["steps"], start=1):
        if st["status"] == "deferred":
            deferred.append({
                "title": st["title"],
                "target_os": st["target_os"],
                "risk": st["risk"],
                "reason": st["reason"],
                "command": st["command"],
            })
            summary.append(f"Step {idx} ({st['title']}) -> SAVED for {st['target_os'].upper()} after reboot.")
        else:
            out_short = (st.get("output") or "")[:900]
            summary.append(f"Step {idx} ({st['title']}) -> {st['status'].upper()}\\n{out_short}".strip())
    case = load_case()
    if deferred:
        case["pending_actions"] = deferred
        GUI_STATE["status_text"] = f"Saved {len(deferred)} step(s) for the other OS after reboot"
    elif not aborted:
        case["pending_actions"] = []
        GUI_STATE["status_text"] = "Plan completed"
    save_case(case)
    _gui_refresh_case()
    plan["done"] = True
    plan["current_index"] = -1
    return "\\n\\n".join(summary)

def gui_request_plan(title, root_cause, confidence, evidence, dual_notes, actions, standalone=False):
    global _GUI_PLAN_RESULT, _GUI_STANDALONE_PLAN
    steps, first_ready = _gui_prepare_plan_steps(actions)
    if not steps:
        return "Plan had no actions."
    GUI_WAIT_EVENT.clear()
    _GUI_PLAN_RESULT = ""
    _GUI_STANDALONE_PLAN = standalone
    with GUI_LOCK:
        GUI_STATE["active_plan"] = {
            "title": title,
            "root_cause": root_cause,
            "confidence": confidence,
            "evidence": evidence,
            "dual_notes": dual_notes,
            "steps": steps,
            "current_index": first_ready,
            "done": first_ready == -1,
        }
        if first_ready == -1:
            _GUI_PLAN_RESULT = _gui_finalize_plan(aborted=False)
            return _GUI_PLAN_RESULT
        GUI_STATE["status_text"] = f"Waiting for your approval on step {first_ready + 1}"
    if standalone:
        return ""
    GUI_WAIT_EVENT.wait()
    return _GUI_PLAN_RESULT

def _gui_handle_plan_action(step_index: int, action: str, confirm_text: str):
    global _GUI_PLAN_RESULT
    with GUI_LOCK:
        plan = GUI_STATE.get("active_plan")
        if not plan or plan.get("done"):
            return
        if step_index < 0 or step_index >= len(plan["steps"]):
            return
        st = plan["steps"][step_index]
        if st["status"] != "pending":
            return

    if action == "abort":
        with GUI_LOCK:
            for i in range(step_index, len(plan["steps"])):
                if plan["steps"][i]["status"] == "pending":
                    plan["steps"][i]["status"] = "aborted"
            audit_log("PLAN_ABORTED", f"Stopped at {st['title']}")
            _GUI_PLAN_RESULT = _gui_finalize_plan(aborted=True)
            GUI_STATE["status_text"] = "Plan aborted by user"
            standalone = _GUI_STANDALONE_PLAN
        if not standalone:
            GUI_WAIT_EVENT.set()
        return

    if action == "skip":
        with GUI_LOCK:
            st["status"] = "skipped"
            audit_log("PLAN_STEP_SKIPPED", f"{st['title']}: {st['command']}")
    elif action == "run":
        if st.get("dangers") and confirm_text != "CONFIRM":
            with GUI_LOCK:
                st["status"] = "declined"
                audit_log("PLAN_STEP_DECLINED_HIGH_RISK", f"{st['title']}: {st['command']}")
        else:
            with GUI_LOCK:
                st["status"] = "running"
                GUI_STATE["busy"] = True
                GUI_STATE["status_text"] = f"Running step {step_index + 1}: {st['title']}"
            audit_log("PLAN_STEP_EXECUTED", f"{st['title']}\\nCommand: {st['command']}")
            out = run_cmd(st["command"], shell=True, timeout=1800)
            audit_log("PLAN_STEP_OUTPUT", out[:2000])
            case = load_case()
            case.setdefault("repairs", []).append({
                "time": time.strftime("%Y-%m-%d %H:%M:%S"),
                "os": OS_NAME,
                "command": st["command"],
                "reason": st["title"],
            })
            save_case(case)
            with GUI_LOCK:
                st["status"] = "executed"
                st["output"] = out[:4000]
                GUI_STATE["busy"] = False
                _gui_refresh_case()

    finished = False
    standalone = False
    with GUI_LOCK:
        nxt = -1
        for j in range(step_index + 1, len(plan["steps"])):
            if plan["steps"][j]["status"] == "pending":
                nxt = j
                break
        if nxt == -1:
            _GUI_PLAN_RESULT = _gui_finalize_plan(aborted=False)
            finished = True
            standalone = _GUI_STANDALONE_PLAN
            if standalone:
                GUI_STATE["messages"].append({
                    "role": "assistant",
                    "content": "Finished reviewing the saved repair plan.\\n\\n" + _GUI_PLAN_RESULT[:1800],
                })
        else:
            plan["current_index"] = nxt
            GUI_STATE["status_text"] = f"Waiting for your approval on step {nxt + 1}"
    if finished and not standalone:
        GUI_WAIT_EVENT.set()

def _gui_run_chat_worker(user_text: str, auto_diagnose: bool):
    global GUI_AUTO_DIAGNOSED
    try:
        display_text = user_text or "Run an automatic read-only system check and determine the root cause."
        with GUI_LOCK:
            GUI_STATE["busy"] = True
            GUI_STATE["messages"].append({"role": "user", "content": display_text})
            GUI_STATE["status_text"] = "Checking system hardware, boot entries, and logs..."

        prompt_for_llm = user_text
        if auto_diagnose or not GUI_AUTO_DIAGNOSED:
            snapshot = run_full_diagnose()
            GUI_AUTO_DIAGNOSED = True
            with GUI_LOCK:
                GUI_STATE["messages"].append({
                    "role": "tool",
                    "title": "Read-only system sweep completed",
                    "content": snapshot[:3000],
                })
                GUI_STATE["status_text"] = "Analyzing findings with local LLM..."
            problem_note = f"User reported: {user_text}\\n\\n" if user_text else ""
            prompt_for_llm = (
                f"{problem_note}"
                "Autonomously determine the root cause using this read-only system sweep. "
                "Inspect the Windows partition further if needed (read-only) and search the KB (including dual-boot and WinRE safety). "
                "Once you identify the root cause, call submit_diagnosis_plan with ordered backup and repair steps "
                "so the user can approve, skip, or abort each step in the GUI. Do NOT execute destructive commands outside the plan.\\n\\n"
                + snapshot
            )

        audit_log("USER_PROMPT", prompt_for_llm[:2000])
        GUI_MESSAGES.append({"role": "user", "content": prompt_for_llm})
        GUI_MESSAGES[0] = {"role": "system", "content": build_system_prompt()}

        steps = 0
        while steps < 10:
            steps += 1
            with GUI_LOCK:
                GUI_STATE["status_text"] = "Thinking..."
            resp = call_llm(GUI_MESSAGES)
            msg = resp["choices"][0]["message"]
            GUI_MESSAGES.append(msg)
            tool_calls = msg.get("tool_calls")
            if tool_calls:
                for tc in tool_calls:
                    fn = tc["function"]["name"]
                    args = parse_json_args(tc["function"].get("arguments", "{}"))
                    if not isinstance(args, dict):
                        result = f"ERROR: Tool arguments for '{fn}' must be a valid JSON object."
                    else:
                        with GUI_LOCK:
                            GUI_STATE["status_text"] = f"Running {fn}..."
                        audit_log("TOOL_CALL", f"{fn}({args})")
                        result = dispatch_tool(fn, args)
                        if fn not in ("submit_diagnosis_plan", "propose_repair"):
                            with GUI_LOCK:
                                GUI_STATE["messages"].append({
                                    "role": "tool",
                                    "title": f"Tool: {fn}",
                                    "content": str(result)[:2200],
                                })
                                _gui_refresh_case()
                    GUI_MESSAGES.append({
                        "role": "tool",
                        "tool_call_id": tc.get("id", fn),
                        "content": str(result),
                    })
            else:
                reply = (msg.get("content") or "").strip()
                audit_log("AI_RESPONSE", reply[:2000])
                with GUI_LOCK:
                    GUI_STATE["messages"].append({"role": "assistant", "model": ACTIVE_MODEL_NAME, "content": reply})
                break
        with GUI_LOCK:
            GUI_STATE["busy"] = False
            GUI_STATE["status_text"] = "Ready"
    except Exception as exc:
        with GUI_LOCK:
            GUI_STATE["busy"] = False
            GUI_STATE["status_text"] = "Error"
            GUI_STATE["messages"].append({"role": "assistant", "model": ACTIVE_MODEL_NAME, "content": f"Encountered an error: {exc}"})

class RescueGuiHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return

    def _send_json(self, code: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _check_auth(self) -> bool:
        return self.headers.get("X-Rescue-Token", "") == GUI_TOKEN

    def _read_body(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except Exception:
            return {}

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            if not GUI_HTML_PATH.exists():
                self.send_response(500)
                self.end_headers()
                self.wfile.write(b"gui.html not found in agent/ folder.")
                return
            html = GUI_HTML_PATH.read_text(encoding="utf-8", errors="replace")
            inject = f"<script>window.__RESCUE_GUI_TOKEN__ = {json.dumps(GUI_TOKEN)};</script>"
            html = html.replace("</head>", inject + "</head>", 1)
            body = html.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return

        if self.path == "/api/state":
            if not self._check_auth():
                self._send_json(403, {"error": "Unauthorized"})
                return
            self._send_json(200, _gui_snapshot())
            return

        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        global GUI_AUTO_DIAGNOSED, GUI_MESSAGES
        if not self._check_auth():
            self._send_json(403, {"error": "Unauthorized"})
            return
        data = self._read_body()

        if self.path == "/api/chat":
            if GUI_STATE.get("busy"):
                self._send_json(200, {"state": _gui_snapshot()})
                return
            threading.Thread(
                target=_gui_run_chat_worker,
                args=(str(data.get("text") or "").strip(), bool(data.get("auto_diagnose"))),
                daemon=True,
            ).start()
            self._send_json(200, {"state": _gui_snapshot()})
            return

        if self.path == "/api/plan/action":
            threading.Thread(
                target=_gui_handle_plan_action,
                args=(int(data.get("step_index", -1)), str(data.get("action", "")), str(data.get("confirm_text", ""))),
                daemon=True,
            ).start()
            time.sleep(0.05)
            self._send_json(200, {"state": _gui_snapshot()})
            return

        if self.path == "/api/plan/resume":
            pending = load_case().get("pending_actions", [])
            if pending:
                gui_request_plan(
                    title=f"Resuming Saved Repair Plan ({OS_NAME})",
                    root_cause="Pending repair steps saved from your previous boot session.",
                    confidence="",
                    evidence="",
                    dual_notes="",
                    actions=pending,
                    standalone=True,
                )
            self._send_json(200, {"state": _gui_snapshot()})
            return

        if self.path == "/api/model/switch":
            if GUI_STATE.get("busy") or GUI_STATE.get("model_switching"):
                self._send_json(200, {"state": _gui_snapshot()})
                return
            filename = str(data.get("filename") or "").strip()
            if not filename or filename == ACTIVE_MODEL_NAME:
                self._send_json(200, {"state": _gui_snapshot()})
                return
            threading.Thread(
                target=_switch_llm_model_worker,
                args=(filename,),
                daemon=True,
            ).start()
            time.sleep(0.05)
            self._send_json(200, {"state": _gui_snapshot()})
            return

        if self.path == "/api/export":
            report = export_case_report()
            self._send_json(200, {"path": str(report), "state": _gui_snapshot()})
            return

        if self.path == "/api/reset":
            if CASE_FILE.exists():
                CASE_FILE.unlink()
            GUI_MESSAGES = [{"role": "system", "content": build_system_prompt()}]
            GUI_AUTO_DIAGNOSED = False
            with GUI_LOCK:
                GUI_STATE["messages"] = []
                GUI_STATE["active_plan"] = None
                GUI_STATE["busy"] = False
                GUI_STATE["status_text"] = "Ready"
            self._send_json(200, {"state": _gui_snapshot()})
            return

        self.send_response(404)
        self.end_headers()

def start_gui_server():
    global GUI_AUTO_DIAGNOSED, GUI_MESSAGES
    audit_log("SESSION_START_GUI", f"OS={OS_NAME} AI_DIR={AI_DIR}")
    case_data = load_case()
    GUI_AUTO_DIAGNOSED = len(case_data.get("findings", [])) > 0
    GUI_MESSAGES = [{"role": "system", "content": build_system_prompt()}]
    _gui_refresh_case()

    # Auto-open pending steps saved before rebooting into this OS
    pending = case_data.get("pending_actions", [])
    ready = [a for a in pending if str(a.get("target_os", "any")).lower() in ("any", CURRENT_OS_KEY)]
    if ready:
        gui_request_plan(
            title=f"Resuming Saved Repair Plan ({OS_NAME})",
            root_cause="Saved steps from your previous boot session are ready for approval.",
            confidence="",
            evidence="",
            dual_notes="",
            actions=pending,
            standalone=True,
        )

    port = 8787
    server = None
    for candidate in range(8787, 8810):
        try:
            server = ThreadingHTTPServer(("127.0.0.1", candidate), RescueGuiHandler)
            port = candidate
            break
        except OSError:
            continue
    if server is None:
        print("[!] Could not bind local GUI port. Falling back to terminal mode.")
        main()
        return

    url = f"http://127.0.0.1:{port}/"
    print(f"[*] RescueDrive Agent GUI running at: {url}")
    print("[*] Keep this window open while using the GUI. Press Ctrl+C to quit.")
    try:
        webbrowser.open(url)
    except Exception:
        pass
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\\n[*] Shutting down GUI server...")
    finally:
        server.server_close()

if __name__ == "__main__":
    if GUI_MODE:
        start_gui_server()
    else:
        main()
`;
}

export function generateVerifyUsbPs1(
  config: ScriptConfig,
  components: KitComponent[],
  enabledIds: Record<string, boolean>,
): string {
  const models = components.filter((c) => c.category === 'model' && enabledIds[c.id]);
  const modelListPs = models.map((m) => `  "${m.shortLabel}"`).join(',\n');
  const expectWinPy = Boolean(enabledIds['win_python']);
  const expectDismIso = Boolean(enabledIds['win11_dism_copy']);
  const expectClamav = Boolean(enabledIds['clamav_db']);

  return `# RescueDrive Studio - USB Pre-Flight Checker (Windows PowerShell)
# Run from the root of your ${config.volumeLabel} partition before rebooting into the USB.
param([switch]$Hash)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$VolLabel = (Get-Volume -DriveLetter $Root.Substring(0,1) -ErrorAction SilentlyContinue).FileSystemLabel
$Errors = 0

function Check-Item($Label, $RelPath, [long]$MinBytes = 1) {
    $Full = Join-Path $Root $RelPath
    if (Test-Path $Full) {
        $Size = (Get-Item $Full).Length
        if ($Size -ge $MinBytes) {
            Write-Host "[OK]   $Label ($RelPath - $([math]::Round($Size/1MB, 1)) MB)" -ForegroundColor Green
            if ($Hash -and $Size -gt 10MB) {
                $Sha = (Get-FileHash -Path $Full -Algorithm SHA256).Hash
                Write-Host "       SHA256: $Sha" -ForegroundColor DarkGray
            }
        } else {
            Write-Host "[WARN] $Label looks too small/truncated ($Size bytes): $RelPath" -ForegroundColor Yellow
            $script:Errors++
        }
    } else {
        Write-Host "[MISS] $Label missing: $RelPath" -ForegroundColor Red
        $script:Errors++
    }
}

Write-Host "=== RescueDrive Pre-Flight Check ===" -ForegroundColor Cyan
Write-Host "Root: $Root"
if ($VolLabel -eq "${config.volumeLabel}") {
    Write-Host "[OK]   Volume label matches '${config.volumeLabel}'" -ForegroundColor Green
} else {
    Write-Host "[WARN] Volume label is '$VolLabel' (expected '${config.volumeLabel}')" -ForegroundColor Yellow
    $Errors++
}

Check-Item "Linux launcher" "launch.sh" 500
Check-Item "Windows PE launcher" "launch.bat" 500
Check-Item "AI agent script" "agent\\agent.py" 2000
Check-Item "AI agent web GUI" "agent\\gui.html" 2000
Check-Item "llamafile (Linux)" "bin\\llamafile" 10000000
Check-Item "llamafile.exe (WinPE)" "bin\\llamafile.exe" 10000000
${expectWinPy ? 'Check-Item "Python Embeddable" "bin\\win_python\\python.exe" 50000' : '# Python Embeddable disabled in Drive Planner'}
${expectDismIso ? 'Check-Item "Win11 ISO (DISM copy)" "isos\\Win11_x64.iso" 3000000000' : '# Duplicate Win11 ISO copy disabled in Drive Planner'}
${expectClamav ? 'Check-Item "ClamAV main.cvd" "db\\clamav\\main.cvd" 50000000' : '# Offline ClamAV DB disabled in Drive Planner'}

$Models = @(
${modelListPs || '  # (no models selected)'}
)
foreach ($m in $Models) {
    Check-Item "GGUF model" "models\\$m" 1000000000
}

$KbCount = (Get-ChildItem -Path (Join-Path $Root "agent\\kb") -Filter "*.md" -ErrorAction SilentlyContinue).Count
if ($KbCount -ge 1) {
    Write-Host "[OK]   Offline KB playbooks found: $KbCount markdown files" -ForegroundColor Green
} else {
    Write-Host "[MISS] No markdown files found in agent\\kb\\" -ForegroundColor Red
    $Errors++
}

Write-Host ""
if ($Errors -eq 0) {
    Write-Host "PASS: Your ${config.volumeLabel} partition is ready. Remember to verify ISOs on the Ventoy partition too." -ForegroundColor Green
} else {
    Write-Host "ISSUES FOUND: $Errors item(s) need attention before booting." -ForegroundColor Yellow
}
Write-Host "Tip: Run '.\\verify_usb.ps1 -Hash' to print SHA256 checksums for large files."
`;
}

export function generateVerifyUsbSh(
  config: ScriptConfig,
  components: KitComponent[],
  enabledIds: Record<string, boolean>,
): string {
  const models = components.filter((c) => c.category === 'model' && enabledIds[c.id]);
  const modelChecks = models
    .map((m) => `check_file "GGUF model" "models/${m.shortLabel}" 1000000000`)
    .join('\n');
  const expectWinPy = Boolean(enabledIds['win_python']);
  const expectDismIso = Boolean(enabledIds['win11_dism_copy']);
  const expectClamav = Boolean(enabledIds['clamav_db']);

  return `#!/usr/bin/env bash
# RescueDrive Studio - USB Pre-Flight Checker (Linux / macOS)
# Pass --hash to also print SHA256 checksums for large files.
set -u

ROOT="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
DO_HASH=0
[ "\${1:-}" = "--hash" ] && DO_HASH=1
ERRORS=0

check_file() {
    local label="$1"
    local rel="$2"
    local min_bytes="$3"
    local full="$ROOT/$rel"
    if [ -f "$full" ]; then
        local size
        size=$(wc -c < "$full" | tr -d ' ')
        if [ "$size" -ge "$min_bytes" ]; then
            echo "[OK]   $label ($rel - $((size / 1048576)) MB)"
            if [ "$DO_HASH" -eq 1 ] && [ "$size" -gt 10485760 ] && command -v sha256sum >/dev/null 2>&1; then
                echo "       SHA256: $(sha256sum "$full" | awk '{print $1}')"
            fi
        else
            echo "[WARN] $label looks too small ($size bytes): $rel"
            ERRORS=$((ERRORS + 1))
        fi
    else
        echo "[MISS] $label missing: $rel"
        ERRORS=$((ERRORS + 1))
    fi
}

echo "=== RescueDrive Pre-Flight Check (${config.volumeLabel}) ==="
echo "Root: $ROOT"

check_file "Linux launcher" "launch.sh" 500
check_file "Windows PE launcher" "launch.bat" 500
check_file "AI agent script" "agent/agent.py" 2000
check_file "AI agent web GUI" "agent/gui.html" 2000
check_file "llamafile (Linux)" "bin/llamafile" 10000000
check_file "llamafile.exe (WinPE)" "bin/llamafile.exe" 10000000
${expectWinPy ? 'check_file "Python Embeddable" "bin/win_python/python.exe" 50000' : '# Python Embeddable disabled in Drive Planner'}
${expectDismIso ? 'check_file "Win11 ISO (DISM copy)" "isos/Win11_x64.iso" 3000000000' : '# Duplicate Win11 ISO copy disabled in Drive Planner'}
${expectClamav ? 'check_file "ClamAV main.cvd" "db/clamav/main.cvd" 50000000' : '# Offline ClamAV DB disabled in Drive Planner'}
${modelChecks || '# (no models selected)'}

KB_COUNT=$(find "$ROOT/agent/kb" -maxdepth 1 -name '*.md' 2>/dev/null | wc -l | tr -d ' ')
if [ "$KB_COUNT" -ge 1 ]; then
    echo "[OK]   Offline KB playbooks found: $KB_COUNT markdown files"
else
    echo "[MISS] No markdown files found in agent/kb/"
    ERRORS=$((ERRORS + 1))
fi

echo ""
if [ "$ERRORS" -eq 0 ]; then
    echo "PASS: ${config.volumeLabel} partition is ready. Remember to verify ISOs on the Ventoy partition too."
else
    echo "ISSUES FOUND: $ERRORS item(s) need attention before booting."
fi
`;
}

export function generateStartHereTxt(
  config: ScriptConfig,
  math: PartitionMath,
  components: KitComponent[],
  enabledIds: Record<string, boolean>,
): string {
  const selected = components.filter((c) => enabledIds[c.id]);
  const ventoyList = selected.filter((c) => c.target === 'ventoy').map((c) => `  - ${c.shortLabel} (${c.sizeGB} GB)`).join('\n');
  const aiList = selected.filter((c) => c.target === 'ai_data').map((c) => `  - ${c.destPath} (${c.sizeGB} GB)`).join('\n');

  return `RESCUEDRIVE STUDIO - DEPLOYMENT GUIDE
======================================

Drive Configuration
-------------------
Target USB Nominal Size : ${math.nominalGB} GB (~${math.usableGB} GiB usable)
Partition Style         : ${config.partitionStyle}
Ventoy ISO Partition    : ~${math.ventoyPartitionGB} GB (exFAT)
Reserved Space (MB)     : ${math.aiDataPreserveMB} MB  <-- Enter this in Ventoy2Disk
Data Partition Label    : ${config.volumeLabel} (exFAT, ~${math.aiDataPartitionGB} GB)
Free Backup Space       : ~${math.aiDataFreeBackupGB} GB

Selected ISOs for Ventoy Partition
----------------------------------
${ventoyList || '  (none selected)'}

Selected Binaries & Models for ${config.volumeLabel} Partition
--------------------------------------------------------------
${aiList || '  (none selected)'}

Pre-Flight Verification (Run Before Rebooting)
----------------------------------------------
- Windows: Open PowerShell on ${config.volumeLabel} and run:  .\\verify_usb.ps1
  (Add -Hash to compute SHA256 checksums for large files.)
- Linux/macOS: Run:  bash verify_usb.sh  (add --hash for SHA256)

Quick Boot Instructions
-----------------------
1) Linux Mode (SystemRescue 13.04):
   - Boot USB -> Select SystemRescue -> Press 'e' (UEFI) or 'Tab' (BIOS)
   - Append 'copytoram' to the linux kernel line -> Boot
   - Run:
       mkdir -p /mnt/ai && mount /dev/disk/by-label/${config.volumeLabel} /mnt/ai
       bash /mnt/ai/launch.sh

2) Windows Mode (Hiren's BootCD PE x64 v2.0.3):
   - Boot USB -> Select HBCD_PE_x64_v2.0.3.iso
   - Open Command Prompt, locate ${config.volumeLabel} drive letter (e.g. D:)
   - Run:
       D:\\launch.bat

3) RAM Test (if seeing 0x50 / 0x1A crashes):
   - Boot USB -> Select memtest86plus.iso and run 1-2 full passes.

Safety Notes
------------
- Launchers open the local browser GUI automatically when a desktop is available (pass --cli to force terminal mode).
- agent.py saves a full audit log to ${config.volumeLabel}/backups/session_<date>.log.
- Destructive commands (diskpart clean, format, rm -rf, dd of=/dev/...) require typing CONFIRM.
`;
}

export function triggerFileDownload(content: string, filename: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportKitZip(
  config: ScriptConfig,
  math: PartitionMath,
  components: KitComponent[],
  enabledIds: Record<string, boolean>,
  kbDocs: KbDocument[],
): Promise<void> {
  const zip = new JSZip();

  // Unix LF for Linux shell scripts/Python/KB, Windows CRLF for batch/ps1/txt
  zip.file('launch.sh', generateLaunchSh(config).replace(/\r\n/g, '\n'));
  zip.file('launch.bat', generateLaunchBat(config).replace(/\r?\n/g, '\r\n'));
  zip.file('verify_usb.sh', generateVerifyUsbSh(config, components, enabledIds).replace(/\r\n/g, '\n'));
  zip.file('verify_usb.ps1', generateVerifyUsbPs1(config, components, enabledIds).replace(/\r?\n/g, '\r\n'));
  const enabledModels = components
    .filter((c) => c.category === 'model' && enabledIds[c.id])
    .map((c) => ({
      filename: c.shortLabel,
      sizeGB: c.sizeGB,
      bestFor: c.recommendedFor,
      description: c.description,
    }));
  zip.file('agent/agent.py', generateAgentPy(config).replace(/\r\n/g, '\n'));
  zip.file('agent/gui.html', generateAgentGuiHtml(config, enabledModels).replace(/\r\n/g, '\n'));
  zip.file('START_HERE.txt', generateStartHereTxt(config, math, components, enabledIds).replace(/\r?\n/g, '\r\n'));

  for (const doc of kbDocs) {
    const safeName = doc.filename.endsWith('.md') ? doc.filename : `${doc.filename}.md`;
    zip.file(`agent/kb/${safeName}`, doc.content.replace(/\r\n/g, '\n'));
  }

  // Scaffold folders with crisp placement reminders
  zip.file('bin/PUT_LLAMAFILE_HERE.txt', 'Place llamafile and a duplicate copy named llamafile.exe in this folder.\r\n');
  zip.file('bin/win_python/PUT_PYTHON_EMBED_HERE.txt', 'Extract python-3.13.12-embed-amd64.zip directly into this folder so python.exe sits at bin/win_python/python.exe.\r\n');
  zip.file('models/PUT_GGUF_MODELS_HERE.txt', 'Copy Qwen3.5-4B-Q4_K_M.gguf, Qwen3.5-9B-Q4_K_M.gguf, and Qwen3.5-35B-A3B-Q4_K_M.gguf into this folder.\r\n');
  zip.file('isos/PUT_WIN_ISO_COPY_HERE.txt', "Optional: place a copy of Win11_x64.iso here so Hiren's PE can mount it directly for offline DISM /RestoreHealth.\r\n");
  if (enabledIds['clamav_db']) {
    zip.file('db/clamav/PUT_CLAMAV_CVD_HERE.txt', 'Place main.cvd, daily.cvd, and bytecode.cvd here for offline clamscan inside SystemRescue.\r\n');
  }
  zip.file('backups/README.txt', 'agent.py automatically stores session audit logs, timestamped Windows Registry hive backups, user folder backups, and ddrescue images here.\r\n');

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${config.volumeLabel}_RescueKit_${math.nominalGB}GB.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Mirrors the section-level BM25 retrieval scorer from agent.py so users can test exact RAG hits.
 */
export function runKbSearch(
  query: string,
  kbDocs: KbDocument[],
): Array<{ doc: KbDocument; heading: string; score: number; matchedTerms: string[] }> {
  const tokenize = (s: string) => s.toLowerCase().match(/[a-z0-9_.-]{2,}/g) ?? [];
  const qTerms = tokenize(query);
  if (qTerms.length === 0) return [];

  interface Chunk {
    doc: KbDocument;
    heading: string;
    tokens: string[];
    titleTokens: string[];
  }

  const chunks: Chunk[] = [];
  for (const doc of kbDocs) {
    const parts = doc.content.split(/(?=^##\s+)/gm);
    for (const part of parts) {
      const text = part.trim();
      if (!text) continue;
      const heading = text.split('\n')[0].replace(/^#+\s*/, '').trim();
      chunks.push({
        doc,
        heading,
        tokens: tokenize(text),
        titleTokens: tokenize(heading),
      });
    }
  }
  if (chunks.length === 0) return [];

  const nDocs = chunks.length;
  const avgLen = Math.max(1, chunks.reduce((s, c) => s + c.tokens.length, 0) / nDocs);
  const uniqueQ = Array.from(new Set(qTerms));
  const df = new Map<string, number>();
  for (const t of uniqueQ) {
    df.set(t, chunks.filter((c) => c.tokens.includes(t)).length);
  }

  const k1 = 1.4;
  const b = 0.75;
  return chunks
    .map((c) => {
      const tfMap = new Map<string, number>();
      for (const t of c.tokens) tfMap.set(t, (tfMap.get(t) ?? 0) + 1);
      const docLen = Math.max(1, c.tokens.length);
      let score = 0;
      const matchedTerms: string[] = [];
      for (const term of uniqueQ) {
        const tf = tfMap.get(term) ?? 0;
        if (tf === 0) continue;
        matchedTerms.push(term);
        const idf = Math.log(1 + (nDocs - (df.get(term) ?? 0) + 0.5) / ((df.get(term) ?? 0) + 0.5));
        const denom = tf + k1 * (1 - b + b * (docLen / avgLen));
        score += idf * ((tf * (k1 + 1)) / denom);
        if (c.titleTokens.includes(term)) score += idf * 1.1;
      }
      return { doc: c.doc, heading: c.heading, score: Number(score.toFixed(2)), matchedTerms };
    })
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score);
}
