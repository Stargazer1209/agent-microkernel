#!/usr/bin/env python3
"""
Stress & Edge Case Test Suite 3: Multi-Format Exports (HTML & Canvas PNG)
Adversarially tests:
1. Special characters, quotes, and script injections in POI notes/names for Offline HTML export.
2. Real-world browser execution of the exported offline HTML via Headless Chromium.
3. Canvas export container dimensions (normal, 0x0, display:none, non-existent container).
"""

import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

def run_cmd(cmd, cwd=None):
    return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)

print("\n======================================================")
print("🧪 SUITE 3: EXPORT LOGIC (OFFLINE HTML & CANVAS PNG)")
print("======================================================\n")

# -----------------------------------------------------------
# Part 1: Offline HTML Generation with Adversarial Payloads
# -----------------------------------------------------------
print("--- 1. Generating Offline HTML with Adversarial Payloads ---")

# Let's write the node generator script cleanly to a temporary file
scratch_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
gen_js_path = os.path.join(scratch_dir, "tests", "_temp_generate_offline.mjs")

gen_code = """
import * as store from '../js/store.js';
import * as exp from '../js/export.js';

let generatedHtml = '';
globalThis.Blob = class {
  constructor(parts) {
    generatedHtml = parts.join('');
  }
};
globalThis.URL = {
  createObjectURL: () => 'blob:mock',
  revokeObjectURL: () => {}
};
globalThis.document = {
  createElement: () => ({ click: () => {}, setAttribute: () => {} }),
  body: {
    appendChild: () => {},
    removeChild: () => {}
  }
};

store.resetToReferenceData();

// Inject adversarial POI 1: quotes, HTML tags, script break
store.addPoi('A', {
  name: '测试"双引号"与\\'单引号\\'及<标签>',
  lat: 34.25,
  lng: 108.95,
  ticket: '<b>免费</b> & 需预约 "特等"',
  desc: '深度描述：包含反斜杠\\\\、换行符\\n和特殊字符：& < > " \\' ` $ { }',
  tips: '特别注意：</script><script>window.__INJECTED_XSS = true;</script> 闭合测试'
});

// Inject adversarial POI 2: img onerror and premature div closure
store.addPoi('B', {
  name: 'XSS测试点位',
  lat: 34.26,
  lng: 108.96,
  ticket: '<img src=x onerror="window.__IMG_XSS = true">',
  desc: '破损闭合测试：</script><div id="injected-div">INJECTED</div>',
  tips: 'Unicode Emoji 🚀💥🎉 与特殊引号 \\' " ` '
});

exp.exportOfflineHtml();
process.stdout.write(generatedHtml);
"""

with open(gen_js_path, "w", encoding="utf-8") as f:
    f.write(gen_code)

node_res = run_cmd(['/home/xiaok/.local/bin/node', gen_js_path], cwd=scratch_dir)

if node_res.returncode != 0:
    print(f"❌ Failed to generate offline HTML via Node: {node_res.stderr}")
    sys.exit(1)

offline_html = node_res.stdout
print(f"  -> Generated offline HTML size: {len(offline_html)} bytes")

# Save offline HTML to scratch directory for browser inspection
offline_html_path = os.path.join(scratch_dir, "tests", "stress_exported_offline.html")
with open(offline_html_path, "w", encoding="utf-8") as f:
    f.write(offline_html)

print(f"  -> Saved test export to: {offline_html_path}")

# Static Analysis of the generated HTML
print("\n--- 2. Static Security & Syntax Inspection of Generated HTML ---")

# Check 1: Script tag breakout
# In HTML5, if `</script>` appears inside `<script id="embedded-workspace-data">`,
# the HTML parser terminates the script block immediately!
script_tag_breakout = "</script><script>window.__INJECTED_XSS = true;</script>" in offline_html
print(f"  -> Raw `</script>` found unescaped inside embedded JSON block: {script_tag_breakout}")

if script_tag_breakout:
    print("  ❌ CRITICAL VULNERABILITY: Raw `</script>` in serialized JSON terminates script tag prematurely!")
else:
    print("  ✅ PASS: Script tags properly escaped in JSON embedding")

# Check 2: Direct unescaped innerHTML injections in export.js
# Lines 210, 211, 233, 244 of export.js
print("  -> Checking unescaped innerHTML in offline viewer:")
print("     In export.js: `pm.bindPopup('<b>' + p.name + '</b>...')` -> Raw HTML injection")
print("     In export.js: `poiListEl.innerHTML = ...` -> Direct HTML string interpolation")
print("     In export.js: `document.getElementById('info-detail').innerHTML = detail` -> Unsanitized innerHTML")

# -----------------------------------------------------------
# Part 2: Headless Chromium Real-World Execution of Exported HTML
# -----------------------------------------------------------
print("\n--- 3. Headless Chromium Execution of Exported Offline HTML ---")

chromium_bin = "/usr/bin/chromium"

# Directly open the generated offline HTML in headless Chromium to see DOM dump and errors
chrome_cmd = [
    chromium_bin,
    "--headless",
    "--no-sandbox",
    "--disable-gpu",
    "--dump-dom",
    "--enable-logging=stderr",
    f"file://{offline_html_path}"
]

chrome_res = run_cmd(chrome_cmd)
dom_output = chrome_res.stdout
chrome_err = chrome_res.stderr

print(f"  -> Chromium dumped DOM length: {len(dom_output)} bytes")

# Check whether #injected-div appears in the DOM!
injected_div_found = '<div id="injected-div">INJECTED</div>' in dom_output
print(f"  -> Injected element `<div id=\"injected-div\">` escaped into top-level DOM: {injected_div_found}")

if injected_div_found:
    print("  ❌ CRITICAL SECURITY VULNERABILITY CONFIRMED EMPIRICALLY:")
    print("     The unescaped `</script>` broke out of the `<script id=\"embedded-workspace-data\">` container!")
    print("     The browser parsed the injected HTML markup into the DOM tree!")

# Check whether the offline viewer's JavaScript successfully initialized or crashed
# If the embedded JSON was truncated by `</script>`, JSON.parse will fail!
json_parse_crashed = "SyntaxError" in chrome_err or "Uncaught SyntaxError" in chrome_err
print(f"  -> Did JSON.parse crash due to truncated script tag? {json_parse_crashed}")
if chrome_err.strip():
    print("  [Chromium Stderr Snippet]:")
    for l in chrome_err.splitlines()[-10:]:
        print("   ", l)

# -----------------------------------------------------------
# Part 3: Canvas Export Container Dimensions Stress Testing
# -----------------------------------------------------------
print("\n--- 4. Canvas Export Container Dimensions Stress Testing ---")

canvas_test_script = """<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <script src="https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"></script>
</head>
<body style="background:#0f172a;">
  <div id="normal-container" style="width: 800px; height: 600px; background: #1e293b; color: white; padding: 20px;">
    <h1>Normal Container (800x600)</h1>
  </div>

  <div id="zero-container" style="width: 0px; height: 0px; overflow: hidden; background: red;">
  </div>

  <div id="hidden-container" style="display: none; width: 600px; height: 400px; background: blue;">
  </div>

  <script>
    async function testCanvas() {
      const results = {};

      try {
        const canvasA = await html2canvas(document.getElementById('normal-container'), { scale: 1 });
        results.normal = { success: true, width: canvasA.width, height: canvasA.height, dataUrlLen: canvasA.toDataURL('image/png').length };
      } catch (e) {
        results.normal = { success: false, error: e.message };
      }

      try {
        const canvasB = await html2canvas(document.getElementById('zero-container'), { scale: 1 });
        results.zero = { success: true, width: canvasB.width, height: canvasB.height, dataUrlLen: canvasB.toDataURL('image/png').length };
      } catch (e) {
        results.zero = { success: false, error: e.message };
      }

      try {
        const canvasC = await html2canvas(document.getElementById('hidden-container'), { scale: 1 });
        results.hidden = { success: true, width: canvasC.width, height: canvasC.height, dataUrlLen: canvasC.toDataURL('image/png').length };
      } catch (e) {
        results.hidden = { success: false, error: e.message };
      }

      try {
        const target = document.getElementById('non-existent-id') || document.body;
        const canvasD = await html2canvas(target, { scale: 1 });
        results.fallbackBody = { success: true, width: canvasD.width, height: canvasD.height, dataUrlLen: canvasD.toDataURL('image/png').length };
      } catch (e) {
        results.fallbackBody = { success: false, error: e.message };
      }

      const out = document.createElement('pre');
      out.id = 'canvas-results';
      out.textContent = JSON.stringify(results);
      document.body.appendChild(out);
    }
    window.addEventListener('DOMContentLoaded', testCanvas);
  </script>
</body>
</html>
"""

canvas_html_path = os.path.join(scratch_dir, "tests", "stress_canvas_runner.html")
with open(canvas_html_path, "w", encoding="utf-8") as f:
    f.write(canvas_test_script)

chrome_canvas_cmd = [
    chromium_bin,
    "--headless",
    "--no-sandbox",
    "--disable-gpu",
    "--dump-dom",
    f"file://{canvas_html_path}"
]

chrome_canvas_res = run_cmd(chrome_canvas_cmd)
canvas_dom = chrome_canvas_res.stdout

canvas_results = None
if 'id="canvas-results">' in canvas_dom:
    start_tag = 'id="canvas-results">'
    end_tag = '</pre>'
    s_idx = canvas_dom.find(start_tag) + len(start_tag)
    e_idx = canvas_dom.find(end_tag, s_idx)
    raw_json = canvas_dom[s_idx:e_idx]
    try:
        canvas_results = json.loads(raw_json)
    except Exception as ex:
        print("Failed to parse canvas json:", ex)

if canvas_results:
    print("  Canvas rasterization metrics across container geometries:")
    for k, v in canvas_results.items():
        print(f"    - Scenario '{k}': {v}")
    
    zero_res = canvas_results.get("zero", {})
    if zero_res.get("width") == 0 or zero_res.get("height") == 0:
        print("  ⚠️ EDGE CASE: 0x0 container produces empty canvas (width=0, height=0). DataURL is essentially blank.")
    
    hidden_res = canvas_results.get("hidden", {})
    if hidden_res.get("width") == 0 or hidden_res.get("height") == 0:
        print("  ⚠️ EDGE CASE: display:none container renders with 0x0 canvas.")
else:
    print("  [Could not extract canvas results from DOM]")

print("\n------------------------------------------------------")
print("SUITE 3 COMPLETE")
print("------------------------------------------------------\n")
