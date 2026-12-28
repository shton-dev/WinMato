import csv
from comtypes import COMError
import json
import os
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright
from pywinauto import Desktop
from pywinauto.findwindows import ElementNotFoundError
from pywinauto.controls.hwndwrapper import InvalidWindowHandle
from PIL import ImageGrab

out = Path(os.environ.get("WINVIEW_GUI_RESULTS", "gui-test-results"))
out.mkdir(exist_ok=True)
results = []
sensitive_phase = False
sensitive_stage = "not started"
# Local CDP requests must not use runner HTTP proxies.
os.environ["NO_PROXY"] = ",".join(filter(None, [os.environ.get("NO_PROXY"), "127.0.0.1", "localhost"]))
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
env = os.environ.copy()
env["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = "--remote-debugging-port=9222 --remote-debugging-address=127.0.0.1"
env["WEBVIEW2_USER_DATA_FOLDER"] = str((out.parent / "gui-webview-profile").resolve())
log = (out / "application.log").open("wb")
packaged_pid = os.environ.get("WINVIEW_GUI_PACKAGED_PID")
if packaged_pid:
    import psutil

    class PackagedProcess:
        def __init__(self, pid):
            self.pid = pid
            self.process = psutil.Process(pid)

        def poll(self):
            return None if self.process.is_running() else 0

        def terminate(self):
            if self.process.is_running():
                self.process.terminate()

        def kill(self):
            if self.process.is_running():
                self.process.kill()

        def wait(self, timeout=None):
            try:
                return self.process.wait(timeout=timeout)
            except psutil.TimeoutExpired:
                raise subprocess.TimeoutExpired("packaged application", timeout) from None

    app = PackagedProcess(int(packaged_pid))
else:
    app = subprocess.Popen(["target/release/winview-app.exe"], env=env, stdout=log, stderr=subprocess.STDOUT)
page = None

def check(name, action):
    try:
        action()
        page.screenshot(path=str(out / (name + ".png")))
        results.append({"test": name, "status": "pass"})
    except Exception as exc:
        results.append({"test": name, "status": "fail", "error": str(exc)})
        if page:
            try:
                page.screenshot(path=str(out / (name + "-failed.png")), timeout=5000)
            except Exception:
                pass
        raise

def collect(category):
    page.locator(f'[data-category="{category}"]').click()
    page.locator("#collect-button").click()
    page.wait_for_function("!document.querySelector('#collect-button').disabled", timeout=120000)
    assert page.locator("#runtime-status").get_attribute("data-state") != "error"
    assert page.locator("#export-button").is_enabled()

def inventory():
    page.locator("#csv-mode").select_option("inventory")
    page.locator("#export-button").click()
    dialog = page.locator("#inventory-dialog")
    dialog.wait_for(state="visible")
    assert dialog.locator("input").evaluate_all("(els) => els.map(e => e.name)") == [
        "managementNumber", "company", "site", "department", "user", "location"
    ]
    for name, value in {
        "managementNumber": "TEST-001", "company": "テスト会社",
        "site": "本社", "department": "総務部", "user": "テスト使用者",
        "location": "事務室"
    }.items():
        dialog.locator(f'input[name="{name}"]').fill(value)

def cancel():
    page.locator('#inventory-dialog button[value="cancel"]').click()
    page.locator("#inventory-dialog").wait_for(state="hidden")
    assert page.locator("#export-button").is_enabled()

try:
    last_error = None
    for _ in range(0 if packaged_pid else 15):
        try:
            with opener.open("http://127.0.0.1:9222/json/version", timeout=2):
                break
        except OSError as exc:
            last_error = exc
            if app.poll() is not None:
                raise RuntimeError("Application exited before WebView was ready")
            time.sleep(1)
    else:
        # Native UI Automation does not depend on the WebView debugging port.
        window = Desktop(backend="uia").window(process=app.pid, title="WinView Tool")
        window.wait("visible", timeout=30)
        window.wrapper_object().maximize()
        time.sleep(1)
        print(f"Window bounds: {window.rectangle()}; desktop: {ImageGrab.grab().size}", flush=True)
        def native_capture(name):
            if sensitive_phase:
                return
            rect = window.rectangle()
            ImageGrab.grab(bbox=(rect.left, rect.top, rect.right, rect.bottom), all_screens=True).save(out / (name + ".png"))
        def native_check(name, action):
            try:
                action()
                native_capture(name)
                results.append({"test": name, "status": "pass", "backend": "uia"})
            except Exception as exc:
                error = f"{sensitive_stage}: {type(exc).__name__}" if sensitive_phase else str(exc)
                results.append({"test": name, "status": "fail", "backend": "uia", "error": error})
                if sensitive_phase:
                    raise RuntimeError(f"Sensitive permission test failed at {sensitive_stage}: {type(exc).__name__}") from None
                native_capture(name + "-failed")
                import contextlib
                with (out / (name + "-controls.txt")).open("w", encoding="utf-8") as stream:
                    with contextlib.redirect_stdout(stream):
                        window.print_control_identifiers()
                print((out / (name + "-controls.txt")).read_text(encoding="utf-8"), flush=True)
                raise
        def native_button(name):
            control = window.child_window(title=name, control_type="Button")
            control.wait("enabled", timeout=120)
            window.set_focus()
            control.wrapper_object().click_input()
        def native_collect(category):
            tab = window.child_window(title=category, control_type="TabItem")
            tab.wait("visible", timeout=30)
            window.set_focus()
            tab.wrapper_object().click_input()
            time.sleep(0.5)
            native_button("調査開始")
            time.sleep(1)
            native_capture("collection-started-" + category)
            deadline = time.monotonic() + 120
            while time.monotonic() < deadline:
                statuses = [control.window_text() for control in window.descendants()
                            if any(word in control.window_text() for word in ("調査中", "完了", "失敗", "Rustとの接続"))]
                if not sensitive_phase:
                    print(f"Collection status: {statuses[:12]}", flush=True)
                if any("失敗" in status for status in statuses):
                    raise RuntimeError(f"Application reported collection failure: {statuses[:12]}")
                if any("完了" in status and category in status for status in statuses):
                    return
                time.sleep(5)
            raise RuntimeError("Collection completion not detected")
        native_check("01-startup-native", lambda: None)
        for index, category in enumerate(["PC情報", "CPU", "Network"], 2):
            native_check(f"0{index}-native", lambda category=category: native_collect(category))
        def native_export_ready():
            # Switch to the smaller PC result table before locating footer controls.
            window.child_window(title="PC情報", control_type="TabItem").wrapper_object().click_input()
            export = window.child_window(auto_id="export-button", control_type="Button")
            export.wait("enabled", timeout=30)
        native_check("05-export-ready-native", native_export_ready)
        def native_mode(label):
            combo = window.child_window(auto_id="csv-mode", control_type="ComboBox")
            combo.wait("enabled", timeout=30)
            control = combo.wrapper_object()
            from pywinauto.keyboard import send_keys
            if control.iface_value.CurrentValue == label:
                return
            window.set_focus()
            rect = control.rectangle()
            print(f"CSV mode bounds: {rect}; offscreen: {control.element_info.element.CurrentIsOffscreen}", flush=True)
            control.iface_expand_collapse.Expand()
            time.sleep(0.5)
            native_capture("csv-mode-expanded")
            print(f"Expanded state: {control.iface_expand_collapse.CurrentExpandCollapseState}", flush=True)
            print(f"Expanded children: {[(x.friendly_class_name(), x.window_text()) for x in control.descendants()]}", flush=True)
            try:
                control.select(label)
            except (IndexError, COMError) as exc:
                print(f"UIA selection failed; using keyboard fallback: {exc!r}", flush=True)
            if combo.wrapper_object().iface_value.CurrentValue == label:
                return
            index = ["日本語CSV", "PC管理台帳CSV", "詳細CSV（従来形式）"].index(label)
            for attempt in range(1, 4):
                control = combo.wrapper_object()
                control.set_focus()
                if control.iface_expand_collapse.CurrentExpandCollapseState == 0:
                    control.iface_expand_collapse.Expand()
                time.sleep(0.3)
                send_keys("{HOME}" + "{DOWN}" * index + "{ENTER}", pause=0.2)
                time.sleep(0.5)
                selected = combo.wrapper_object().iface_value.CurrentValue
                print(f"CSV mode attempt {attempt}: {selected!r}", flush=True)
                if selected == label:
                    return
            raise AssertionError(f"CSV mode mismatch: expected {label}, got {selected}")
        def native_export_invoke():
            global sensitive_stage
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                if sensitive_phase:
                    sensitive_stage = "CSV export button detection"
                buttons = window.descendants(control_type="Button")
                export = next((button for button in buttons
                               if button.element_info.automation_id == "export-button"), None)
                if export is not None:
                    if sensitive_phase:
                        sensitive_stage = "CSV export button enabled"
                    if export.is_enabled() and export.window_text() == "CSV保存":
                        if sensitive_phase:
                            sensitive_stage = "CSV export button invocation"
                        export.invoke()
                        return
                time.sleep(0.5)
            raise RuntimeError("CSV export button not ready")
        def native_inventory():
            native_mode("PC管理台帳CSV")
            native_export_invoke()
            window.child_window(title="キャンセル", control_type="Button").wait("visible", timeout=30)
            fields = [("管理番号", "TEST-001"), ("会社名", "テスト会社"), ("拠点", "本社"),
                      ("所属部署", "総務部"), ("使用者", "テスト使用者"), ("設置場所", "事務室")]
            from pywinauto.keyboard import send_keys
            labels = [label for label, _ in fields]
            edits = [edit for edit in window.descendants(control_type="Edit")
                     if edit.window_text() in labels]
            assert [edit.window_text() for edit in sorted(edits, key=lambda edit: edit.rectangle().top)] == labels
            for label, value in fields:
                spec = window.child_window(title=label, control_type="Edit")
                actual = None
                for attempt in range(1, 4):
                    edit = spec.wrapper_object()
                    edit.click_input()
                    time.sleep(0.2)
                    edit = spec.wrapper_object()
                    if not edit.has_keyboard_focus():
                        edit.set_focus()
                        time.sleep(0.2)
                    if not spec.wrapper_object().has_keyboard_focus():
                        print(f"Inventory focus not acquired: {label}, attempt {attempt}", flush=True)
                        continue
                    send_keys("^a{BACKSPACE}", pause=0.1)
                    send_keys(value, with_spaces=True, vk_packet=True, pause=0.1)
                    deadline = time.monotonic() + 2
                    while time.monotonic() < deadline:
                        actual = spec.wrapper_object().get_value()
                        if actual == value:
                            break
                        time.sleep(0.2)
                    print(f"Inventory input: {label}, attempt {attempt}, value={actual!r}", flush=True)
                    if actual == value:
                        break
                assert actual == value, f"Inventory value mismatch: {label}: expected {value!r}, got {actual!r}"
            for label, value in fields:
                actual = window.child_window(title=label, control_type="Edit").wrapper_object().get_value()
                assert actual == value, f"Final inventory value mismatch: {label}: expected {value!r}, got {actual!r}"
        def native_cancel():
            window.child_window(title="キャンセル", control_type="Button").wrapper_object().invoke()
            window.child_window(title="キャンセル", control_type="Button").wait_not("visible", timeout=30)
            window.child_window(auto_id="export-button", control_type="Button").wait("enabled", timeout=30)
        native_check("06-inventory-input-native", native_inventory)
        native_check("07-inventory-cancel-native", native_cancel)
        native_check("08-japanese-mode-native", lambda: native_mode("日本語CSV"))
        native_check("09-detail-mode-native", lambda: native_mode("詳細CSV（従来形式）"))
        def native_save_csv(mode="PC管理台帳CSV", screenshot="10-save-dialog", output_name=None, *, mode_preselected=False, output_dir=None):
            global sensitive_stage
            if sensitive_phase:
                sensitive_stage = "CSV mode lookup"
            if mode == "PC管理台帳CSV":
                native_inventory()
                window.child_window(title="保存先を選択", control_type="Button").wrapper_object().click_input()
            else:
                if not mode_preselected:
                    native_mode(mode)
                if sensitive_phase:
                    sensitive_stage = "CSV export button"
                native_export_invoke()
            desktop = Desktop(backend="uia")
            deadline = time.monotonic() + 30
            dialog = None
            while time.monotonic() < deadline:
                candidates = [w for w in desktop.windows(process=app.pid)
                              if w.element_info.class_name == "#32770" and w.is_visible()]
                if candidates:
                    dialog = candidates[0]
                    break
                time.sleep(0.5)
            if sensitive_phase:
                sensitive_stage = "save dialog detection"
            assert dialog is not None, "Native save dialog not found"
            if not sensitive_phase:
                ImageGrab.grab(all_screens=True).save(out / (screenshot + ".png"))
            dialog = desktop.window(handle=dialog.handle)
            dialog.wait("visible enabled", timeout=30)
            if not sensitive_phase:
                dialog.print_control_identifiers()
            if sensitive_phase:
                sensitive_stage = "save filename input"
            filename_spec = dialog.child_window(auto_id="1001", control_type="Edit")
            filename_spec.wait("visible enabled", timeout=15)
            filename = filename_spec.wrapper_object()
            suggested = filename.get_value()
            print(f"Suggested CSV filename: {suggested!r}", flush=True)
            if mode == "PC管理台帳CSV":
                expected = f"テスト会社_テスト使用者_{os.environ['COMPUTERNAME']}"
                assert Path(suggested).stem == expected or suggested == expected, f"Unexpected filename: {suggested!r}"
            else:
                assert Path(suggested).stem == "WinView-Tool", f"Unexpected filename: {suggested!r}"
                expected = "japanese" if mode == "日本語CSV" else "detail"
            destination = ((output_dir or out) / ((output_name or expected) + ".csv")).resolve()
            assert not destination.exists()
            from pywinauto.keyboard import send_keys
            filename.click_input()
            send_keys("^a{BACKSPACE}", pause=0.1)
            send_keys(str(destination), with_spaces=True, vk_packet=True, pause=0.05)
            assert filename_spec.wrapper_object().get_value() == str(destination)
            if sensitive_phase:
                sensitive_stage = "save confirmation"
            save = dialog.child_window(auto_id="1", control_type="Button")
            save.wait("visible enabled", timeout=15)
            save.wrapper_object().click_input()
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline and not destination.exists():
                time.sleep(0.5)
            if sensitive_phase:
                sensitive_stage = "CSV file verification"
            assert destination.exists(), "CSV file was not saved"
            window.child_window(auto_id="export-button", control_type="Button").wait("enabled", timeout=30)
            raw = destination.read_bytes()
            assert raw.startswith(b"\xef\xbb\xbf"), "Missing UTF-8 BOM"
            assert b"\r\n" in raw, "Missing CRLF"
            with destination.open(encoding="utf-8-sig", newline="") as stream:
                rows = list(csv.reader(stream))
            if mode != "PC管理台帳CSV":
                assert len(rows) > 1 and all(len(row) == len(rows[0]) for row in rows), "Invalid CSV dimensions"
                if mode == "日本語CSV":
                    assert rows[0] == ["分類", "項目名", "対象", "取得値", "単位", "状態"]
                else:
                    assert rows[0] == ["Category", "ItemId", "ItemName", "InstanceId", "Value", "Unit", "Status", "Source", "CollectedAt", "ErrorCode", "ErrorMessage"]
                print(f"{mode}: {len(rows)-1} data rows, header={rows[0]!r}", flush=True)
                return
            assert len(rows) == 2 and all(len(row) == 18 for row in rows), "Invalid inventory CSV dimensions"
            assert rows[0][:7] == ["管理番号", "拠点", "会社名", "使用者", "所属部署", "設置場所", "PC名"]
            assert rows[1][:7] == ["TEST-001", "本社", "テスト会社", "テスト使用者", "総務部", "事務室", os.environ["COMPUTERNAME"]]
            print("Inventory CSV filename, encoding, dimensions and input values verified", flush=True)
        native_check("10-inventory-save-native", native_save_csv)
        native_check("11-japanese-save-native", lambda: native_save_csv("日本語CSV", "11-save-dialog"))
        native_check("12-detail-save-native", lambda: native_save_csv("詳細CSV（従来形式）", "12-save-dialog"))
        def native_cancel_save():
            native_mode("日本語CSV")
            before = {p.name: p.read_bytes() for p in out.glob("*.csv")}
            native_button("CSV保存")
            desktop = Desktop(backend="uia")
            deadline = time.monotonic() + 30
            dialog = None
            while time.monotonic() < deadline:
                candidates = [w for w in desktop.windows(process=app.pid)
                              if w.element_info.class_name == "#32770" and w.is_visible()]
                if candidates:
                    dialog = desktop.window(handle=candidates[0].handle)
                    break
                time.sleep(0.5)
            assert dialog is not None, "Native save dialog not found"
            dialog.wait("visible enabled", timeout=15)
            ImageGrab.grab(all_screens=True).save(out / "13-cancel-dialog.png")
            cancel = dialog.child_window(auto_id="2", control_type="Button")
            cancel.wait("visible enabled", timeout=15)
            import ctypes
            hwnd = dialog.wrapper_object().handle
            cancel.wrapper_object().click_input()
            deadline = time.monotonic() + 30
            while time.monotonic() < deadline:
                if not ctypes.windll.user32.IsWindow(hwnd):
                    break
                if not ctypes.windll.user32.IsWindowVisible(hwnd):
                    break
                time.sleep(0.2)
            else:
                raise AssertionError("Native save dialog remained visible after cancellation")
            window.child_window(auto_id="export-button", control_type="Button").wait("enabled", timeout=30)
            assert {p.name: p.read_bytes() for p in out.glob("*.csv")} == before
            print("Native save dialog cancelled; existing test CSV files unchanged", flush=True)
        native_check("13-save-cancel-native", native_cancel_save)
        def native_no_overwrite():
            native_mode("日本語CSV")
            destination = (out / "overwrite-probe.csv").resolve()
            with destination.open("xb") as stream:
                stream.write(b"WINVIEW-OVERWRITE-PROBE")
            before = destination.read_bytes()
            native_button("CSV保存")
            desktop = Desktop(backend="uia")
            deadline = time.monotonic() + 30
            dialog = None
            while time.monotonic() < deadline:
                candidates = [w for w in desktop.windows(process=app.pid)
                              if w.element_info.class_name == "#32770" and w.is_visible()]
                if candidates:
                    dialog = desktop.window(handle=candidates[0].handle)
                    break
                time.sleep(0.5)
            assert dialog is not None, "Native save dialog not found"
            dialog.wait("visible enabled", timeout=15)
            filename = dialog.child_window(auto_id="1001", control_type="Edit")
            filename.wait("visible enabled", timeout=15)
            from pywinauto.keyboard import send_keys
            filename.wrapper_object().click_input()
            send_keys("^a{BACKSPACE}", pause=0.1)
            send_keys(str(destination), with_spaces=True, vk_packet=True, pause=0.05)
            assert filename.wrapper_object().get_value() == str(destination)
            dialog.child_window(auto_id="1", control_type="Button").wrapper_object().click_input()
            deadline = time.monotonic() + 30
            confirmed = False
            while time.monotonic() < deadline:
                statuses = [w.window_text() for w in window.descendants()
                            if "既存ファイルは上書きしません" in w.window_text()]
                if statuses:
                    print("Application rejected existing file", flush=True)
                    break
                if not confirmed:
                    prompts = [w for w in desktop.windows(process=app.pid)
                               if w.is_visible() and w.element_info.class_name == "#32770"]
                    for candidate in prompts:
                        print(f"Overwrite dialog candidate: {candidate.window_text()!r}", flush=True)
                        buttons = candidate.descendants(control_type="Button")
                        yes = next((b for b in buttons if b.window_text() in ("Yes", "&Yes", "はい", "はい(&Y)")), None)
                        if yes is not None:
                            ImageGrab.grab(all_screens=True).save(out / "14-overwrite-confirm.png")
                            yes.click_input()
                            confirmed = True
                            break
                time.sleep(0.5)
            else:
                raise AssertionError("Application overwrite rejection not detected")
            window.child_window(auto_id="export-button", control_type="Button").wait("enabled", timeout=30)
            assert destination.read_bytes() == before, "Existing CSV was modified"
            statuses = [w.window_text() for w in window.descendants()
                        if "既存ファイルは上書きしません" in w.window_text()]
            assert statuses, "Application did not report overwrite rejection"
            print("Existing test CSV preserved after overwrite confirmation", flush=True)
        native_check("14-no-overwrite-native", native_no_overwrite)
        def native_collect_all():
            import re
            native_mode("日本語CSV")
            window.child_window(title="PC情報", control_type="TabItem").wrapper_object().click_input()
            native_button("一括調査")
            deadline = time.monotonic() + 180
            while time.monotonic() < deadline:
                statuses = [w.window_text() for w in window.descendants()
                            if "一括調査 完了" in w.window_text() or "を調査中" in w.window_text()]
                print(f"Batch collection status: {statuses[:12]}", flush=True)
                for status in statuses:
                    if "一括調査 完了" not in status:
                        continue
                    assert "失敗" not in status, status
                    match = re.search(r"完了\s+(\d+)\s*件（エラー・一部取得など\s+(\d+)\s*件）", status)
                    assert match is not None, status
                    assert int(match.group(1)) > 0, status
                    window.child_window(auto_id="collect-all", control_type="Button").wait("enabled", timeout=30)
                    window.child_window(auto_id="export-button", control_type="Button").wait("enabled", timeout=30)
                    print(f"Batch collection completed: {match.group(1)} rows, {match.group(2)} incomplete", flush=True)
                    return
                time.sleep(2)
            raise AssertionError("Batch collection completion not detected")
        native_check("15-collect-all-native", native_collect_all)
        def native_permissions_default():
            window.child_window(title="Network", control_type="TabItem").wrapper_object().click_input()
            labels = ["このPCのIPv4・IPv6", "DNSサーバー", "ゲートウェイ",
                      "DHCPサーバー（IPv4）", "ルート宛先・次ホップ",
                      "プロキシ接続先・除外先・PAC URL", "NICのGUID", "MACアドレス"]
            for label in labels:
                spec = window.child_window(title=label, control_type="CheckBox")
                spec.wait("exists", timeout=15)
                assert spec.wrapper_object().get_toggle_state() == 0, f"Unexpected default permission: {label}"
            print("All eight network permissions default to unchecked", flush=True)
        native_check("16-permissions-default-native", native_permissions_default)
        def native_permissions_revoke():
            spec = window.child_window(title="このPCのIPv4・IPv6", control_type="CheckBox")
            spec.wait("enabled", timeout=15)
            spec.wrapper_object().toggle()
            assert spec.wrapper_object().get_toggle_state() == 1
            window.child_window(title="PC情報", control_type="TabItem").wrapper_object().click_input()
            native_permissions_default()
            print("Network permission reset on tab change", flush=True)
        native_check("17-permissions-revoke-native", native_permissions_revoke)
        def native_permissions_csv():
            sensitive_ids = {"ipv4_address", "ipv6_address", "dns_server_address",
                             "ipv4_gateway", "ipv6_gateway", "gateway_address",
                             "dhcp_server_ipv4", "route_destination", "route_next_hop",
                             "proxy_winhttp_server", "proxy_winhttp_bypass",
                             "proxy_user_server", "proxy_user_bypass", "proxy_pac_url",
                             "network_adapter_guid", "network_adapter_mac"}
            native_permissions_default()
            native_collect("Network")
            window.child_window(title="PC情報", control_type="TabItem").wrapper_object().click_input()
            native_save_csv("詳細CSV（従来形式）", "18-permissions-save-dialog", "permissions-default")
            with (out / "permissions-default.csv").open(encoding="utf-8-sig", newline="") as stream:
                rows = list(csv.DictReader(stream))
            assert rows, "Empty permission test CSV"
            assert not ({row["ItemId"] for row in rows} & sensitive_ids), "Unapproved sensitive item exported"
            print("Default detailed CSV excludes all sixteen sensitive item IDs", flush=True)
        native_check("18-permissions-csv-native", native_permissions_csv)
        def native_collection_level(label):
            # Select from the smaller PC table before returning to Network.
            window.child_window(title="PC情報", control_type="TabItem").wrapper_object().click_input()
            level = window.child_window(auto_id="collection-level", control_type="ComboBox")
            level.wait("enabled", timeout=30)
            from pywinauto.keyboard import send_keys
            for attempt in range(3):
                control = level.wrapper_object()
                if control.iface_value.CurrentValue == label:
                    return
                window.set_focus()
                control.set_focus()
                try:
                    control.select(label)
                except (IndexError, COMError):
                    pass
                time.sleep(0.5)
                control = level.wrapper_object()
                if control.iface_value.CurrentValue == label:
                    return
                control.set_focus()
                if control.iface_expand_collapse.CurrentExpandCollapseState == 0:
                    control.iface_expand_collapse.Expand()
                time.sleep(0.3)
                keys = "{END}" if label == "Full" else "{HOME}{DOWN}"
                send_keys(keys + "{ENTER}", pause=0.2)
                time.sleep(0.5)
                if level.wrapper_object().iface_value.CurrentValue == label:
                    return
            raise AssertionError("Collection level selection failed: " + label)
        def native_permissions_full():
            native_collection_level("Full")
            native_permissions_default()
            native_collect("Network")
            native_permissions_default()
            window.child_window(title="PC情報", control_type="TabItem").wrapper_object().click_input()
            native_save_csv("詳細CSV（従来形式）", "19-full-save-dialog", "permissions-full")
            with (out / "permissions-full.csv").open(encoding="utf-8-sig", newline="") as stream:
                rows = list(csv.DictReader(stream))
            sensitive_ids = {"ipv4_address", "ipv6_address", "dns_server_address",
                             "ipv4_gateway", "ipv6_gateway", "gateway_address",
                             "dhcp_server_ipv4", "route_destination", "route_next_hop",
                             "proxy_winhttp_server", "proxy_winhttp_bypass",
                             "proxy_user_server", "proxy_user_bypass", "proxy_pac_url",
                             "network_adapter_guid", "network_adapter_mac"}
            assert any(row["Category"] == "network" for row in rows), "No network results in Full CSV"
            assert not ({row["ItemId"] for row in rows} & sensitive_ids), "Full exported unapproved sensitive items"
            print("Full detailed CSV excludes all sixteen sensitive item IDs", flush=True)
        native_check("19-permissions-full-native", native_permissions_full)
        def native_permission_revocation_csv():
            global sensitive_phase, sensitive_stage
            native_collection_level("Standard")
            native_mode("詳細CSV（従来形式）")
            native_permissions_default()
            sensitive_phase = True
            sensitive_stage = "permission opt-in"
            spec = window.child_window(title="このPCのIPv4・IPv6", control_type="CheckBox")
            spec.wait("enabled", timeout=15)
            spec.wrapper_object().toggle()
            assert spec.wrapper_object().get_toggle_state() == 1
            sensitive_stage = "network collection"
            native_collect("Network")
            # Keep Network selected: changing tabs would revoke permission.
            ids = {"ipv4_address", "ipv6_address"}
            from tempfile import TemporaryDirectory
            with TemporaryDirectory(prefix="winview-permission-") as temporary:
                private_dir = Path(temporary)
                native_save_csv("詳細CSV（従来形式）", "20-permitted-save-dialog", "permissions-opt-in",
                                mode_preselected=True, output_dir=private_dir)
                sensitive_stage = "permitted CSV contents"
                with (private_dir / "permissions-opt-in.csv").open(encoding="utf-8-sig", newline="") as stream:
                    rows = list(csv.DictReader(stream))
                assert any(row["ItemId"] in ids and row["Status"] == "Success" and row["Value"] for row in rows), "No permitted address collected"
            sensitive_stage = "permission revocation"
            spec.wrapper_object().toggle()
            assert spec.wrapper_object().get_toggle_state() == 0
            with TemporaryDirectory(prefix="winview-revocation-") as temporary:
                private_dir = Path(temporary)
                native_save_csv("詳細CSV（従来形式）", "20-revoked-save-dialog", "permissions-revoked",
                                mode_preselected=True, output_dir=private_dir)
                sensitive_stage = "revoked CSV contents"
                with (private_dir / "permissions-revoked.csv").open(encoding="utf-8-sig", newline="") as stream:
                    rows = list(csv.DictReader(stream))
                assert any(row["Category"] == "network" for row in rows)
                assert not ({row["ItemId"] for row in rows} & ids), "Revoked address remained in CSV"
            print("Permitted addresses collected and excluded after revocation without recollection", flush=True)
            sensitive_phase = False
        native_check("20-permission-revocation-native", native_permission_revocation_csv)
        # Native suite is complete; do not enter the unavailable CDP backend.
        raise SystemExit(0)
    with sync_playwright() as p:
        browser = p.chromium.connect_over_cdp("http://127.0.0.1:9222", timeout=15000)
        page = browser.contexts[0].pages[0]
        page.wait_for_function("document.querySelector('#runtime-status')?.dataset.state === 'success'", timeout=60000)
        check("01-startup", lambda: None)
        for index, category in enumerate(["pc", "cpu", "network"], 2):
            check(f"0{index}-{category}", lambda category=category: collect(category))
        check("05-inventory-input", inventory)
        check("06-inventory-cancel", cancel)
        check("07-japanese-mode", lambda: page.locator("#csv-mode").select_option("japanese"))
        check("08-detail-mode", lambda: page.locator("#csv-mode").select_option("detail"))
        raise RuntimeError("CDP backend does not yet cover the complete native CSV suite")
except Exception as exc:
    results.append({"test": "suite", "status": "fail", "error": f"{sensitive_stage}: {type(exc).__name__}" if sensitive_phase else str(exc)})
    if sensitive_phase:
        raise RuntimeError(f"Sensitive test failed at {sensitive_stage}: {results[-2]['error'] if len(results) >= 2 else type(exc).__name__}; diagnostics suppressed") from None
    with (out / "diagnostics.txt").open("w", encoding="utf-8") as diagnostic:
        diagnostic.write(f"Application PID: {app.pid}; exit: {app.poll()}\n")
        for command in [["tasklist", "/FI", "IMAGENAME eq msedgewebview2.exe"], ["netstat", "-ano"]]:
            result = subprocess.run(command, capture_output=True, text=True, errors="replace", timeout=15)
            diagnostic.write(result.stdout + result.stderr)
            if command[0] == "tasklist":
                print(result.stdout, flush=True)
            else:
                print("\n".join(line for line in result.stdout.splitlines() if ":9222" in line), flush=True)
    try:
        if not sensitive_phase:
            ImageGrab.grab(all_screens=True).save(out / "desktop-failed.png")
    except Exception as capture_error:
        results.append({"test": "desktop-capture", "status": "fail", "error": str(capture_error)})
    raise
finally:
    (out / "results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    app.terminate()
    try:
        app.wait(timeout=10)
    except subprocess.TimeoutExpired:
        app.kill()
        app.wait()
    log.close()
