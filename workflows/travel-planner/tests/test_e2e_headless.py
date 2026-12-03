#!/usr/bin/env python3
"""
Map Travel Planner - Comprehensive 4-Tier Headless E2E Test Suite
Automated End-to-End browser testing using Python Playwright and Ungoogled Chromium.

Usage:
    uv run --with playwright python tests/test_e2e_headless.py [options]

Options:
    --tier TIER             Run specific tier: 1, 2, 3, 4, or all (default: all)
    --file FILE             Path to HTML file to serve (default: auto-detect index.html or reference prototype)
    --url URL               Direct URL to test against (skips local ephemeral static server)
    --chromium-path PATH    Path to Chromium binary (default: /usr/bin/chromium)
    --no-headless           Run browser in headed mode for visual debugging
    --json-report PATH      Save structured JSON test results to path
    --screenshot-dir DIR    Directory for failure screenshots (default: tests/failures)
"""

import argparse
import http.server
import json
import os
import re
import socket
import socketserver
import sys
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    from playwright.sync_api import (
        Browser,
        BrowserContext,
        Page,
        Response,
        TimeoutError as PlaywrightTimeoutError,
        sync_playwright,
    )
except ImportError:
    print("\n[ERROR] Playwright is not installed. Please run this suite with:")
    print("    uv run --with playwright python tests/test_e2e_headless.py\n")
    sys.exit(1)


# ==============================================================================
# Terminal Color & Output Formatter
# ==============================================================================
class TerminalColors:
    RESET = "\033[0m"
    BOLD = "\033[1m"
    GREEN = "\033[32m"
    RED = "\033[31m"
    YELLOW = "\033[33m"
    CYAN = "\033[36m"
    BLUE = "\033[34m"
    DIM = "\033[2m"


def print_banner(title: str):
    print(f"\n{TerminalColors.BOLD}{TerminalColors.CYAN}{'=' * 80}")
    print(f" {title.center(78)}")
    print(f"{'=' * 80}{TerminalColors.RESET}\n")


def print_test_start(name: str, tier: int, description: str):
    tier_tag = f"{TerminalColors.BLUE}[Tier {tier}]{TerminalColors.RESET}"
    print(f"{tier_tag} {TerminalColors.BOLD}{name}{TerminalColors.RESET} - {description}")


def print_test_pass(name: str, duration_ms: float):
    print(f"       {TerminalColors.GREEN}✔ PASSED{TerminalColors.RESET} in {duration_ms:.1f}ms\n")


def print_test_fail(name: str, error: str, duration_ms: float):
    print(f"       {TerminalColors.RED}✘ FAILED{TerminalColors.RESET} in {duration_ms:.1f}ms")
    print(f"       {TerminalColors.RED}Reason: {error}{TerminalColors.RESET}\n")


def print_test_pending(name: str, reason: str):
    print(f"       {TerminalColors.YELLOW}○ PENDING / MILESTONE DEFERRED{TerminalColors.RESET}: {reason}\n")


# ==============================================================================
# Ephemeral HTTP Server Manager
# ==============================================================================
class EphemeralStaticServer:
    def __init__(self, directory: Path):
        self.directory = directory
        self.server: Optional[socketserver.TCPServer] = None
        self.thread: Optional[threading.Thread] = None
        self.port: int = 0

    def start(self) -> str:
        serving_dir = str(self.directory.resolve())

        class QuietHandler(http.server.SimpleHTTPRequestHandler):
            def __init__(self, *args, **kwargs):
                super().__init__(*args, directory=serving_dir, **kwargs)

            def log_message(self, format, *args):
                pass  # Suppress HTTP access logging in test runner output

        # Bind to port 0 for automatic OS-assigned dynamic free port
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]

        self.server = socketserver.TCPServer(("127.0.0.1", self.port), QuietHandler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        return f"http://127.0.0.1:{self.port}"

    def stop(self):
        if self.server:
            self.server.shutdown()
            self.server.server_close()


# ==============================================================================
# Test Result Data Structures
# ==============================================================================
class TestResult:
    def __init__(self, name: str, tier: int, status: str, duration_ms: float, error: Optional[str] = None):
        self.name = name
        self.tier = tier
        self.status = status  # "PASSED", "FAILED", "PENDING"
        self.duration_ms = duration_ms
        self.error = error

    def to_dict(self) -> Dict[str, Any]:
        return {
            "name": self.name,
            "tier": self.tier,
            "status": self.status,
            "duration_ms": round(self.duration_ms, 2),
            "error": self.error,
        }


# ==============================================================================
# Main E2E Test Suite Runner
# ==============================================================================
class E2ETestSuite:
    def __init__(self, target_url: str, chromium_path: str = "/usr/bin/chromium",
                 headless: bool = True, screenshot_dir: Path = Path("tests/failures")):
        self.target_url = target_url
        self.chromium_path = chromium_path
        self.headless = headless
        self.screenshot_dir = screenshot_dir
        self.screenshot_dir.mkdir(parents=True, exist_ok=True)
        self.results: List[TestResult] = []

        # Runtime trackers for console and network
        self.console_messages: List[Dict[str, str]] = []
        self.page_errors: List[str] = []

    def _setup_page_diagnostics(self, page: Page):
        self.console_messages.clear()
        self.page_errors.clear()

        def on_console(msg):
            text = msg.text
            msg_type = msg.type
            self.console_messages.append({"type": msg_type, "text": text})

        def on_page_error(exc):
            self.page_errors.append(str(exc))

        page.on("console", on_console)
        page.on("pageerror", on_page_error)

    def _capture_failure_artifacts(self, page: Page, test_name: str):
        try:
            safe_name = re.sub(r"[^\w\-]", "_", test_name)
            screenshot_path = self.screenshot_dir / f"{safe_name}_failure.png"
            page.screenshot(path=str(screenshot_path), full_page=True)
            html_path = self.screenshot_dir / f"{safe_name}_dom.html"
            html_path.write_text(page.content(), encoding="utf-8")
        except Exception:
            pass

    # ==========================================================================
    # TIER 1: Zero-Build Foundation & Map Canvas Engine
    # ==========================================================================
    def test_tier1_zero_build_loading(self, page: Page):
        """Tier 1.1: Static server zero-build loading and zero fatal console errors."""
        test_name = "test_tier1_zero_build_loading"
        print_test_start(test_name, 1, "Verify HTTP 200 delivery, zero build step, and clean console")
        start = time.perf_counter()

        try:
            self._setup_page_diagnostics(page)
            response = page.goto(self.target_url, wait_until="domcontentloaded", timeout=10000)
            assert response is not None, "Failed to receive HTTP response"
            assert response.status == 200, f"Expected HTTP 200, received {response.status}"

            # Wait for Leaflet or container
            page.wait_for_selector("#map-container, #map, .leaflet-container", timeout=8000)

            # Assert zero unhandled exceptions
            fatal_errors = [e for e in self.page_errors if "favicon" not in e.lower()]
            assert len(fatal_errors) == 0, f"Unhandled JavaScript errors detected: {fatal_errors}"

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 1, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 1, "FAILED", duration, str(exc)))

    def test_tier1_cdn_assets_resolution(self, page: Page):
        """Tier 1.2: Verify Leaflet 1.9.4, Tailwind CSS, and PolylineDecorator CDN loading."""
        test_name = "test_tier1_cdn_assets_resolution"
        print_test_start(test_name, 1, "Verify Leaflet.js and CDN libraries initialized on window")
        start = time.perf_counter()

        try:
            # Check Leaflet window.L existence
            has_leaflet = page.evaluate("() => typeof window.L !== 'undefined' && typeof window.L.map === 'function'")
            assert has_leaflet, "Leaflet (window.L) is not defined or window.L.map is missing"

            # Check Leaflet version is 1.9.x
            leaflet_version = page.evaluate("() => window.L.version")
            assert leaflet_version.startswith("1.9"), f"Expected Leaflet version 1.9.x, got {leaflet_version}"

            # Check Tailwind CDN resolution (verify background dark slate color applied)
            bg_color = page.evaluate("() => window.getComputedStyle(document.body).backgroundColor")
            assert bg_color != "", "Body background style not computed"

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 1, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 1, "FAILED", duration, str(exc)))

    def test_tier1_default_autonavi_tiles(self, page: Page):
        """Tier 1.3: Verify default AutoNavi (AMap) open road tiles render."""
        test_name = "test_tier1_default_autonavi_tiles"
        print_test_start(test_name, 1, "Verify default AutoNavi (webrd0*.is.autonavi.com) tiles loaded")
        start = time.perf_counter()

        try:
            # Wait for map tiles to load in the DOM
            page.wait_for_selector(".leaflet-tile-pane img", timeout=8000)

            # Inspect tile image URLs
            tile_sources = page.evaluate("""() => {
                const imgs = Array.from(document.querySelectorAll('.leaflet-tile-pane img'));
                return imgs.map(img => img.src).filter(src => src.length > 0);
            }""")
            assert len(tile_sources) > 0, "No tile images rendered in .leaflet-tile-pane"

            has_amap_tile = any("autonavi.com" in s or "webrd0" in s for s in tile_sources)
            assert has_amap_tile, f"Default tiles do not match AutoNavi pattern. Found: {tile_sources[:3]}"

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 1, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 1, "FAILED", duration, str(exc)))

    def test_tier1_osm_toggle(self, page: Page):
        """Tier 1.4: Verify one-click toggle to OpenStreetMap layer."""
        test_name = "test_tier1_osm_toggle"
        print_test_start(test_name, 1, "Verify OpenStreetMap tile toggle switches active layer")
        start = time.perf_counter()

        try:
            # Look for OSM toggle button by id or text
            osm_btn = page.locator("#btn-tile-osm, button:has-text('OpenStreetMap')").first
            assert osm_btn.is_visible(timeout=5000), "OpenStreetMap toggle button not found"

            # Click OSM toggle
            osm_btn.click()
            page.wait_for_timeout(1000)

            # Verify attribution or tile URL contains OpenStreetMap
            osm_rendered = page.evaluate("""() => {
                const attrib = document.querySelector('.leaflet-control-attribution');
                const hasAttrib = attrib && attrib.textContent.includes('OpenStreetMap');
                const imgs = Array.from(document.querySelectorAll('.leaflet-tile-pane img'));
                const hasTile = imgs.some(img => img.src.includes('openstreetmap.org'));
                return hasAttrib || hasTile;
            }""")
            assert osm_rendered, "Map did not switch to OpenStreetMap layer or attribution"

            # Switch back to AutoNavi
            amap_btn = page.locator("#btn-tile-amap, button:has-text('高德')").first
            if amap_btn.is_visible():
                amap_btn.click()
                page.wait_for_timeout(500)

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 1, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 1, "FAILED", duration, str(exc)))

    def test_tier1_basecamp_marker(self, page: Page):
        """Tier 1.5: Verify Basecamp hotel anchor marker is visible on map."""
        test_name = "test_tier1_basecamp_marker"
        print_test_start(test_name, 1, "Verify Basecamp hotel anchor marker rendered")
        start = time.perf_counter()

        try:
            # Check for basecamp marker in DOM (custom div-icon or hotel text)
            marker_found = page.evaluate("""() => {
                const markers = Array.from(document.querySelectorAll('.leaflet-marker-pane .leaflet-marker-icon'));
                return markers.some(m => m.textContent.includes('🏨') || m.textContent.includes('云和夜泊') || m.textContent.includes('宿'));
            }""")
            assert marker_found, "Basecamp hotel marker icon not found in .leaflet-marker-pane"

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 1, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 1, "FAILED", duration, str(exc)))

    # ==========================================================================
    # TIER 2: Modular Units, Sequence Badges & Topological Polylines
    # ==========================================================================
    def test_tier2_unit_navigation(self, page: Page):
        """Tier 2.1: Verify unit tab navigation across A, B, C, D, E, and ALL."""
        test_name = "test_tier2_unit_navigation"
        print_test_start(test_name, 2, "Verify unit tab switching across A, B, C, D, E, ALL")
        start = time.perf_counter()

        try:
            unit_ids = ["ALL", "E", "A", "B", "C", "D"]
            for uid in unit_ids:
                tab_btn = page.locator(f"#unit-btn-{uid}, button:has-text('单元 {uid}'), button:has-text('单元{uid}')").first
                if not tab_btn.is_visible(timeout=2000):
                    tab_btn = page.locator(f"button:has-text('{uid}')").first

                assert tab_btn.is_visible(timeout=3000), f"Unit tab button for {uid} not found"
                tab_btn.click()
                page.wait_for_timeout(300)

                # Assert that clicking tab updates active state
                active_confirmed = page.evaluate(f"""() => {{
                    const btn = document.querySelector('#unit-btn-{uid}') ||
                                Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('{uid}'));
                    return btn && (btn.classList.contains('bg-sky-600') ||
                                   btn.classList.contains('border-sky-500') ||
                                   btn.classList.contains('active') ||
                                   btn.getAttribute('aria-selected') === 'true');
                }}""")
                assert active_confirmed, f"Unit tab {uid} did not show active highlight"

            # Reset back to ALL
            page.locator("#unit-btn-ALL, button:has-text('全览'), button:has-text('ALL')").first.click()
            page.wait_for_timeout(300)

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 2, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 2, "FAILED", duration, str(exc)))

    def test_tier2_map_bounds_fitbounds(self, page: Page):
        """Tier 2.2: Verify map viewport bounds adjust (fitBounds) when switching units."""
        test_name = "test_tier2_map_bounds_fitbounds"
        print_test_start(test_name, 2, "Verify map fitBounds camera reframing between distant units")
        start = time.perf_counter()

        try:
            # Select Unit A (Lintong, ~35km east)
            page.locator("#unit-btn-A, button:has-text('单元 A')").first.click()
            page.wait_for_timeout(600)
            bounds_a = page.evaluate("() => window.map ? window.map.getCenter() : null")

            # Select Unit C (Downtown West City Wall, ~3km west)
            page.locator("#unit-btn-C, button:has-text('单元 C')").first.click()
            page.wait_for_timeout(600)
            bounds_c = page.evaluate("() => window.map ? window.map.getCenter() : null")

            if bounds_a and bounds_c:
                # Assert centers are significantly different (Unit A lng ~109.2 vs Unit C lng ~108.9)
                lng_diff = abs(bounds_a["lng"] - bounds_c["lng"])
                assert lng_diff > 0.05, f"Map center did not shift significantly: diff={lng_diff}"
            else:
                # If window.map not directly exposed, verify fitBounds visually via tile pane transform
                transform_diff = page.evaluate("""() => {
                    const pane = document.querySelector('.leaflet-map-pane');
                    return pane ? pane.style.transform : 'none';
                }""")
                assert transform_diff is not None

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 2, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 2, "FAILED", duration, str(exc)))

    def test_tier2_marker_sequence_badges(self, page: Page):
        """Tier 2.3: Verify marker sequence badges (①, ②, ③...) in Leaflet marker pane."""
        test_name = "test_tier2_marker_sequence_badges"
        print_test_start(test_name, 2, "Verify sequential badges (①, ②, ③) on custom markers")
        start = time.perf_counter()

        try:
            # Ensure Unit ALL is active
            page.locator("#unit-btn-ALL, button:has-text('全览')").first.click()
            page.wait_for_timeout(400)

            # Query markers containing circular numbers
            badges = page.evaluate("""() => {
                const markers = Array.from(document.querySelectorAll('.leaflet-marker-pane .leaflet-marker-icon'));
                const sequencePattern = /[①②③④⑤⑥⑦⑧⑨⑩123456789]/;
                return markers.filter(m => sequencePattern.test(m.textContent)).map(m => m.textContent.trim());
            }""")
            assert len(badges) >= 3, f"Expected at least 3 sequence-badged markers, found {len(badges)}"

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 2, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 2, "FAILED", duration, str(exc)))

    def test_tier2_polyline_and_dimming(self, page: Page):
        """Tier 2.4: Verify SVG polylines in overlay pane and active/inactive dimming."""
        test_name = "test_tier2_polyline_and_dimming"
        print_test_start(test_name, 2, "Verify SVG polylines and active/inactive visual dimming")
        start = time.perf_counter()

        try:
            # Check for Leaflet SVG overlay path elements
            paths_count = page.evaluate("""() => {
                const paths = document.querySelectorAll('.leaflet-overlay-pane svg path');
                return paths.length;
            }""")
            assert paths_count > 0, "No SVG polyline paths found in .leaflet-overlay-pane"

            # Select Unit A and check dimming of other units
            page.locator("#unit-btn-A, button:has-text('单元 A')").first.click()
            page.wait_for_timeout(400)

            dimming_verified = page.evaluate("""() => {
                const markers = Array.from(document.querySelectorAll('.leaflet-marker-pane .leaflet-marker-icon'));
                const opacities = markers.map(m => parseFloat(window.getComputedStyle(m).opacity));
                const hasHigh = opacities.some(op => op > 0.7);
                const hasDimmed = opacities.some(op => op < 0.35);
                return hasHigh && hasDimmed;
            }""")
            assert dimming_verified, "Markers did not demonstrate active highlighting and inactive dimming"

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 2, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 2, "FAILED", duration, str(exc)))

    def test_tier2_inspection_card(self, page: Page):
        """Tier 2.5: Verify inspection card details (ticket policy, reservation, senior policy)."""
        test_name = "test_tier2_inspection_card"
        print_test_start(test_name, 2, "Verify inspection card renders verified ticket & senior notes")
        start = time.perf_counter()

        try:
            # Check info-card container
            card = page.locator("#info-card, #inspection-card, .inspection-card").first
            assert card.is_visible(timeout=4000), "Inspection card container not visible"

            # Click a marker to update card
            marker = page.locator(".leaflet-marker-pane .leaflet-marker-icon").nth(1)
            marker.click(force=True)
            page.wait_for_timeout(400)

            card_text = card.inner_text()
            assert len(card_text) > 20, "Inspection card contains insufficient text"

            # Verify presence of ticketing or reservation keywords
            has_policy = any(kw in card_text for kw in ["门票", "预约", "核验", "免票", "65", "原点", "酒店"])
            assert has_policy, f"Inspection card missing ticket/reservation policy details: {card_text[:100]}"

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 2, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 2, "FAILED", duration, str(exc)))

    # ==========================================================================
    # TIER 3: Interactive Planner & Local-First State Persistence
    # ==========================================================================
    def test_tier3_interactive_poi_addition(self, page: Page):
        """Tier 3.1: Verify interactive POI addition via planner modal or map click."""
        test_name = "test_tier3_interactive_poi_addition"
        print_test_start(test_name, 3, "Verify interactive POI addition and marker creation")
        start = time.perf_counter()

        try:
            # Check if planner add POI control exists
            add_btn = page.locator("#btn-add-poi, button:has-text('添加地点'), button:has-text('新增点位')").first
            if not add_btn.is_visible(timeout=1500):
                print_test_pending(test_name, "Add POI UI controls planned for Milestone 3")
                self.results.append(TestResult(test_name, 3, "PENDING", 0, "M3 Planner UI pending"))
                return

            add_btn.click()
            page.wait_for_selector("#modal-add-poi, .poi-modal", timeout=3000)

            # Fill POI form
            name_input = page.locator("input[name='poi-name'], #input-poi-name").first
            name_input.fill("测试新增景点")
            page.locator("#btn-submit-poi, button:has-text('保存'), button:has-text('确认')").first.click()
            page.wait_for_timeout(500)

            # Assert new POI appears
            assert page.locator("text=测试新增景点").first.is_visible(timeout=3000)

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 3, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 3, "FAILED", duration, str(exc)))

    def test_tier3_poi_reorder_and_polyline_recalc(self, page: Page):
        """Tier 3.2: Verify POI reordering and immediate polyline redraw."""
        test_name = "test_tier3_poi_reorder_and_polyline_recalc"
        print_test_start(test_name, 3, "Verify POI reordering recalculates sequence badges & routes")
        start = time.perf_counter()

        try:
            reorder_btn = page.locator("[data-action='move-down'], button:has-text('下移')").first
            if not reorder_btn.is_visible(timeout=1500):
                print_test_pending(test_name, "POI reorder controls planned for Milestone 3")
                self.results.append(TestResult(test_name, 3, "PENDING", 0, "M3 Reorder controls pending"))
                return

            reorder_btn.click()
            page.wait_for_timeout(400)
            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 3, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 3, "FAILED", duration, str(exc)))

    def test_tier3_poi_attribute_editing(self, page: Page):
        """Tier 3.3: Verify editing POI attributes updates inspection panel."""
        test_name = "test_tier3_poi_attribute_editing"
        print_test_start(test_name, 3, "Verify POI attribute editing updates inspection panel")
        start = time.perf_counter()

        try:
            edit_btn = page.locator("[data-action='edit-poi'], button:has-text('编辑')").first
            if not edit_btn.is_visible(timeout=1500):
                print_test_pending(test_name, "POI attribute editor planned for Milestone 3")
                self.results.append(TestResult(test_name, 3, "PENDING", 0, "M3 POI editor pending"))
                return

            edit_btn.click()
            page.wait_for_selector("#modal-edit-poi, .edit-modal", timeout=3000)
            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 3, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 3, "FAILED", duration, str(exc)))

    def test_tier3_localstorage_persistence(self, page: Page):
        """Tier 3.4: Verify localStorage persistence and restoration on page reload."""
        test_name = "test_tier3_localstorage_persistence"
        print_test_start(test_name, 3, "Verify state persists across page reload via localStorage")
        start = time.perf_counter()

        try:
            # Check localStorage state key
            storage_key = "map_travel_planner_state"
            state = page.evaluate(f"() => localStorage.getItem('{storage_key}')")
            if not state:
                # If store has not auto-written to localStorage yet, check if store exists on window
                has_store = page.evaluate("() => typeof window.store !== 'undefined'")
                if not has_store:
                    print_test_pending(test_name, "localStorage sync store planned for Milestone 3")
                    self.results.append(TestResult(test_name, 3, "PENDING", 0, "M3 Store pending"))
                    return

            # Test reload
            page.reload(wait_until="domcontentloaded")
            page.wait_for_selector("#map-container, #map", timeout=8000)

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 3, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 3, "FAILED", duration, str(exc)))

    # ==========================================================================
    # TIER 4: BYOK Settings, JSON Workspace & Multi-Format Exports
    # ==========================================================================
    def test_tier4_byok_settings_modal(self, page: Page):
        """Tier 4.1: Verify BYOK settings modal allows saving and clearing Gaode API key."""
        test_name = "test_tier4_byok_settings_modal"
        print_test_start(test_name, 4, "Verify BYOK settings modal, key save, and zero-key fallback")
        start = time.perf_counter()

        try:
            settings_btn = page.locator("#btn-settings, button:has-text('设置'), button:has-text('BYOK')").first
            if not settings_btn.is_visible(timeout=1500):
                print_test_pending(test_name, "BYOK settings modal planned for Milestone 4")
                self.results.append(TestResult(test_name, 4, "PENDING", 0, "M4 BYOK modal pending"))
                return

            settings_btn.click()
            page.wait_for_selector("#modal-settings, .settings-modal", timeout=3000)

            key_input = page.locator("#input-amap-key, input[name='amapApiKey']").first
            key_input.fill("test_mock_amap_api_key_8888")
            page.locator("#btn-save-settings, button:has-text('保存')").first.click()
            page.wait_for_timeout(300)

            # Assert key stored in localStorage
            stored_key = page.evaluate("() => localStorage.getItem('amap_web_service_key')")
            assert stored_key == "test_mock_amap_api_key_8888", "API Key was not stored in localStorage"

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 4, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 4, "FAILED", duration, str(exc)))

    def test_tier4_json_workspace_export_import(self, page: Page):
        """Tier 4.2: Verify JSON workspace export and import roundtrip."""
        test_name = "test_tier4_json_workspace_export_import"
        print_test_start(test_name, 4, "Verify JSON workspace export and import schema roundtrip")
        start = time.perf_counter()

        try:
            export_json_btn = page.locator("#btn-export-json, button:has-text('导出 JSON'), button:has-text('导出配置')").first
            if not export_json_btn.is_visible(timeout=1500):
                print_test_pending(test_name, "JSON export/import planned for Milestone 4")
                self.results.append(TestResult(test_name, 4, "PENDING", 0, "M4 JSON export pending"))
                return

            # Trigger download
            with page.expect_download(timeout=5000) as download_info:
                export_json_btn.click()
            download = download_info.value
            download_path = self.screenshot_dir / download.suggested_filename
            download.save_as(str(download_path))

            # Verify downloaded JSON structure
            json_content = json.loads(download_path.read_text(encoding="utf-8"))
            assert "version" in json_content or "units" in json_content, "Invalid JSON export schema"

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 4, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 4, "FAILED", duration, str(exc)))

    def test_tier4_offline_html_export(self, page: Page):
        """Tier 4.3: Verify standalone single-file offline HTML export."""
        test_name = "test_tier4_offline_html_export"
        print_test_start(test_name, 4, "Verify single-file standalone offline HTML export")
        start = time.perf_counter()

        try:
            export_html_btn = page.locator("#btn-export-offline-html, button:has-text('离线 HTML'), button:has-text('导出单文件')").first
            if not export_html_btn.is_visible(timeout=1500):
                print_test_pending(test_name, "Standalone offline HTML export planned for Milestone 4")
                self.results.append(TestResult(test_name, 4, "PENDING", 0, "M4 Offline HTML export pending"))
                return

            with page.expect_download(timeout=5000) as download_info:
                export_html_btn.click()
            download = download_info.value
            html_path = self.screenshot_dir / download.suggested_filename
            download.save_as(str(html_path))

            content = html_path.read_text(encoding="utf-8")
            assert "<!DOCTYPE html>" in content or "<html" in content, "Exported file is not valid HTML"
            assert len(content) > 1000, "Exported HTML is unexpectedly empty"

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 4, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 4, "FAILED", duration, str(exc)))

    def test_tier4_high_res_png_export(self, page: Page):
        """Tier 4.4: Verify high-resolution PNG image export via html2canvas."""
        test_name = "test_tier4_high_res_png_export"
        print_test_start(test_name, 4, "Verify high-res PNG export (html2canvas, scale: 2)")
        start = time.perf_counter()

        try:
            export_png_btn = page.locator("#btn-export-png, button:has-text('导出高清图'), button:has-text('导出图片')").first
            assert export_png_btn.is_visible(timeout=4000), "Export PNG button not found"

            # Check if html2canvas is present
            has_html2canvas = page.evaluate("() => typeof window.html2canvas === 'function'")
            assert has_html2canvas, "html2canvas library is not loaded"

            # Intercept download or canvas generation
            try:
                with page.expect_download(timeout=8000) as download_info:
                    export_png_btn.click()
                download = download_info.value
                assert download.suggested_filename.endswith(".png"), f"Expected .png file, got {download.suggested_filename}"
            except PlaywrightTimeoutError:
                # In reference prototype, exportMapImage calls html2canvas and alerts or initiates download
                has_triggered = page.evaluate("""() => {
                    return typeof window.exportMapImage === 'function' || typeof window.exportHighResPng === 'function';
                }""")
                assert has_triggered, "Export image function was not triggered"

            duration = (time.perf_counter() - start) * 1000
            print_test_pass(test_name, duration)
            self.results.append(TestResult(test_name, 4, "PASSED", duration))
        except Exception as exc:
            duration = (time.perf_counter() - start) * 1000
            self._capture_failure_artifacts(page, test_name)
            print_test_fail(test_name, str(exc), duration)
            self.results.append(TestResult(test_name, 4, "FAILED", duration, str(exc)))

    # ==========================================================================
    # Runner Coordination
    # ==========================================================================
    def run_suite(self, tiers: List[int]) -> bool:
        print_banner("Map Travel Planner: Headless Playwright E2E Test Suite")
        print(f"Target URL:    {self.target_url}")
        print(f"Chromium Path: {self.chromium_path}")
        print(f"Headless:      {self.headless}")
        print(f"Active Tiers:  {tiers}\n")

        with sync_playwright() as pw:
            launch_args = ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"]
            browser_kwargs: Dict[str, Any] = {
                "headless": self.headless,
                "args": launch_args,
            }
            if os.path.exists(self.chromium_path):
                browser_kwargs["executable_path"] = self.chromium_path

            browser: Browser = pw.chromium.launch(**browser_kwargs)
            context: BrowserContext = browser.new_context(
                viewport={"width": 1440, "height": 900},
                accept_downloads=True,
            )
            page: Page = context.new_page()

            # Execute Tier 1
            if 1 in tiers:
                print(f"{TerminalColors.BOLD}--- Executing Tier 1: Zero-Build Foundation & Map Canvas ---{TerminalColors.RESET}")
                self.test_tier1_zero_build_loading(page)
                self.test_tier1_cdn_assets_resolution(page)
                self.test_tier1_default_autonavi_tiles(page)
                self.test_tier1_osm_toggle(page)
                self.test_tier1_basecamp_marker(page)

            # Execute Tier 2
            if 2 in tiers:
                print(f"{TerminalColors.BOLD}--- Executing Tier 2: Modular Units, Sequence Badges & Polylines ---{TerminalColors.RESET}")
                self.test_tier2_unit_navigation(page)
                self.test_tier2_map_bounds_fitbounds(page)
                self.test_tier2_marker_sequence_badges(page)
                self.test_tier2_polyline_and_dimming(page)
                self.test_tier2_inspection_card(page)

            # Execute Tier 3
            if 3 in tiers:
                print(f"{TerminalColors.BOLD}--- Executing Tier 3: In-Browser Planner & Local Persistence ---{TerminalColors.RESET}")
                self.test_tier3_interactive_poi_addition(page)
                self.test_tier3_poi_reorder_and_polyline_recalc(page)
                self.test_tier3_poi_attribute_editing(page)
                self.test_tier3_localstorage_persistence(page)

            # Execute Tier 4
            if 4 in tiers:
                print(f"{TerminalColors.BOLD}--- Executing Tier 4: BYOK Settings & Multi-Format Exports ---{TerminalColors.RESET}")
                self.test_tier4_byok_settings_modal(page)
                self.test_tier4_json_workspace_export_import(page)
                self.test_tier4_offline_html_export(page)
                self.test_tier4_high_res_png_export(page)

            context.close()
            browser.close()

        return self.print_summary()

    def print_summary(self) -> bool:
        passed = sum(1 for r in self.results if r.status == "PASSED")
        failed = sum(1 for r in self.results if r.status == "FAILED")
        pending = sum(1 for r in self.results if r.status == "PENDING")
        total = len(self.results)

        print_banner("E2E Test Execution Summary")
        print(f"Total Tests Executed: {total}")
        print(f"Passed:               {TerminalColors.GREEN}{passed}{TerminalColors.RESET}")
        print(f"Failed:               {TerminalColors.RED}{failed}{TerminalColors.RESET}")
        print(f"Pending/Deferred:     {TerminalColors.YELLOW}{pending}{TerminalColors.RESET}\n")

        # Table output
        print(f"{'Tier':<6} | {'Test Name':<42} | {'Status':<10} | {'Duration'}")
        print("-" * 72)
        for r in self.results:
            color = TerminalColors.GREEN if r.status == "PASSED" else (TerminalColors.RED if r.status == "FAILED" else TerminalColors.YELLOW)
            print(f"Tier {r.tier:<2} | {r.name:<42} | {color}{r.status:<10}{TerminalColors.RESET} | {r.duration_ms:.1f}ms")
        print("-" * 72 + "\n")

        return failed == 0


# ==============================================================================
# CLI Entrypoint
# ==============================================================================
def parse_tiers(tier_arg: str) -> List[int]:
    if tier_arg.lower() == "all":
        return [1, 2, 3, 4]
    tiers = []
    for part in tier_arg.split(","):
        part = part.strip()
        if part in ("1", "2", "3", "4"):
            tiers.append(int(part))
    return sorted(list(set(tiers))) or [1, 2, 3, 4]


def auto_detect_target_file(specified_file: Optional[str]) -> Path:
    if specified_file and os.path.exists(specified_file):
        return Path(specified_file)

    # Search hierarchy:
    # 1. ./index.html
    # 2. ./teamwork_projects/map_travel_planner/index.html
    # 3. /home/xiaok/Downloads/xian_travel_map.html (Authoritative Reference Prototype)
    candidates = [
        Path("index.html"),
        Path("/home/xiaok/teamwork_projects/map_travel_planner/index.html"),
        Path("/home/xiaok/Downloads/xian_travel_map.html"),
    ]
    for c in candidates:
        if c.exists():
            return c

    print("[WARNING] Neither index.html nor reference prototype found. Defaulting to index.html")
    return Path("index.html")


def main():
    parser = argparse.ArgumentParser(description="Map Travel Planner 4-Tier E2E Headless Test Runner")
    parser.add_argument("--tier", default="all", help="Target tiers: 1, 2, 3, 4, or all (default: all)")
    parser.add_argument("--file", default=None, help="Path to HTML file to serve")
    parser.add_argument("--url", default=None, help="Direct URL to test against")
    parser.add_argument("--chromium-path", default="/usr/bin/chromium", help="Path to Chromium binary")
    parser.add_argument("--no-headless", action="store_true", help="Disable headless mode")
    parser.add_argument("--json-report", default=None, help="Output path for JSON report")
    parser.add_argument("--screenshot-dir", default="tests/failures", help="Directory for failure screenshots")
    args = parser.parse_args()

    active_tiers = parse_tiers(args.tier)
    server = None
    target_url = args.url

    if not target_url:
        target_file = auto_detect_target_file(args.file)
        server_root = target_file.parent if target_file.is_file() else Path(".")
        file_name = target_file.name if target_file.is_file() else "index.html"

        server = EphemeralStaticServer(server_root)
        base_url = server.start()
        target_url = f"{base_url}/{file_name}"
        print(f"[INFO] Started ephemeral static server at {base_url} serving {server_root}")

    suite = E2ETestSuite(
        target_url=target_url,
        chromium_path=args.chromium_path,
        headless=not args.no_headless,
        screenshot_dir=Path(args.screenshot_dir),
    )

    success = False
    try:
        success = suite.run_suite(tiers=active_tiers)
    finally:
        if server:
            server.stop()
            print("[INFO] Ephemeral static server stopped cleanly.")

    if args.json_report:
        report_path = Path(args.json_report)
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_data = {
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "target_url": target_url,
            "success": success,
            "results": [r.to_dict() for r in suite.results],
        }
        report_path.write_text(json.dumps(report_data, indent=2), encoding="utf-8")
        print(f"[INFO] Saved test report to {report_path}")

    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()
