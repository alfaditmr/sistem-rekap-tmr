import re
import time
import os
import sys
import socket
from datetime import datetime, timedelta
from flask import Flask, request, jsonify
from flask_cors import CORS
from selenium import webdriver
import selenium.webdriver.chrome.webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

# ==============================================================================
# INSTRUKSI PENGGUNAAN & COMPILE:
# 1. Pastikan install: pip install flask flask-cors selenium
# 2. Perintah Build EXE: 
#    python -m PyInstaller --onefile --name "Server_Robot_IWM" --hidden-import="selenium.webdriver" --hidden-import="flask" --hidden-import="flask_cors" bot_rekon_iwm.py
# ==============================================================================

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}}) # Mengizinkan PC lain / Tab Android / Web React di 1 jaringan mengakses API ini


@app.after_request
def add_lan_cors_headers(response):
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "*"
    response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response

IWM_PRIMARY_BASE = "https://202.129.187.146:6997/ragunan_iwm/index.php"
IWM_FAILOVER_BASE = "https://172.16.25.1/ragunan_iwm/index.php"

IWM_LOGIN_URL = IWM_PRIMARY_BASE
IWM_PERLOKASI_URL = f"{IWM_PRIMARY_BASE}?mod=laporan.rekap.perlokasi&sub=rekapPerlokasi&act=view&typ=html"
IWM_DISKON_URL = f"{IWM_PRIMARY_BASE}?mod=laporan.rekap.diskon&sub=rekapDiskon&act=view&typ=html"
IWM_SETTLEMENT_URL = f"{IWM_PRIMARY_BASE}?mod=laporan.rekap.settlement&sub=rekapSettlement&act=view&typ=html"

IWM_ENDPOINTS = [
    {
        "name": "Utama (202.129.187.146:6997)",
        "host": "202.129.187.146",
        "port": 6997,
        "base_url": IWM_PRIMARY_BASE,
        "login_url": IWM_PRIMARY_BASE,
        "perlokasi_url": f"{IWM_PRIMARY_BASE}?mod=laporan.rekap.perlokasi&sub=rekapPerlokasi&act=view&typ=html",
        "diskon_url": f"{IWM_PRIMARY_BASE}?mod=laporan.rekap.diskon&sub=rekapDiskon&act=view&typ=html",
        "settlement_url": f"{IWM_PRIMARY_BASE}?mod=laporan.rekap.settlement&sub=rekapSettlement&act=view&typ=html",
    },
    {
        "name": "Failover (172.16.25.1)",
        "host": "172.16.25.1",
        "port": 443,
        "base_url": IWM_FAILOVER_BASE,
        "login_url": (
            "https://172.16.25.1/ragunan_iwm/index.php"
            "?mod=core.login&sub=login&act=view&typ=html&login_first=1"
            "&back_to=https%3A%2F%2F172.16.25.1%2Fragunan_iwm%2Findex.php"
            "%3Fmod%3Ddashboard.executive%26sub%3DdashboardExecutive%26act%3Dview%26typ%3Dhtml"
        ),
        "perlokasi_url": f"{IWM_FAILOVER_BASE}?mod=laporan.rekap.perlokasi&sub=rekapPerlokasi&act=view&typ=html",
        "diskon_url": f"{IWM_FAILOVER_BASE}?mod=laporan.rekap.diskon&sub=rekapDiskon&act=view&typ=html",
        "settlement_url": f"{IWM_FAILOVER_BASE}?mod=laporan.rekap.settlement&sub=rekapSettlement&act=view&typ=html",
    },
]

IWM_USER = "admintmriwm"
IWM_PASS = "tmriwm2015"

CHROME_PROFILE_PATH = r"C:\SeleniumChromeProfile_IWM"
if not os.path.exists(CHROME_PROFILE_PATH):
    try:
        os.makedirs(CHROME_PROFILE_PATH, exist_ok=True)
    except:
        pass


def clean_number(text: str) -> int:
    text = (text or "").strip()
    return int(re.sub(r"[^\d]", "", text)) if re.search(r"\d", text) else 0


def buat_driver_chrome_iwm(use_profile=True):
    options = Options()
    # Berjalan di background (Headless Mode) tanpa membuka jendela browser
    options.add_argument("--headless=new")
    options.add_argument("--window-size=1920,1080")
    
    # --- TAMBAHAN ANTI-CRASH CHROME ---
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--disable-gpu")
    options.add_argument("--disable-extensions")
    options.add_argument("--remote-debugging-port=0")
    # ----------------------------------
    
    if use_profile:
        for lock_name in ["SingletonLock", "SingletonCookie", "SingletonSocket"]:
            lock_file = os.path.join(CHROME_PROFILE_PATH, lock_name)
            if os.path.exists(lock_file):
                try:
                    os.remove(lock_file)
                except:
                    pass
        options.add_argument(f"--user-data-dir={CHROME_PROFILE_PATH}")

    options.add_argument("--ignore-certificate-errors")
    options.set_capability("acceptInsecureCerts", True)
    
    # Penyamaran Anti-Bot
    options.add_argument("--disable-blink-features=AutomationControlled")
    options.add_experimental_option("excludeSwitches", ["enable-automation"])
    options.add_experimental_option('useAutomationExtension', False)

    driver = webdriver.Chrome(options=options)
    driver.set_page_load_timeout(35)
    driver.set_script_timeout(35)
    return driver


def cek_koneksi_tcp(host: str, port: int, timeout: float = 5.0) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except Exception:
        return False


def pastikan_halaman_iwm_sehat(driver, tahap: str = "halaman"):
    curr_url = (driver.current_url or "").strip()
    lower_url = curr_url.lower()
    if not curr_url or lower_url.startswith("chrome-error://") or lower_url == "about:blank":
        raise RuntimeError(f"Gagal memuat {tahap} (URL: {curr_url or 'kosong'})")

    info = driver.execute_script("""
        const title = (document.title || '').trim();
        const bodyText = (document.body ? (document.body.innerText || '') : '').trim();
        return {
            title: title,
            snippet: bodyText.slice(0, 600),
            bodyLen: bodyText.length,
            hasIwmDom: Boolean(
                document.querySelector('input[name="username"], #form_search, table') ||
                window.location.href.toLowerCase().includes('ragunan_iwm')
            )
        };
    """) or {}

    combined = f"{info.get('title', '')} {info.get('snippet', '')}".lower()
    error_markers = [
        "err_connection_refused",
        "err_connection_timed_out",
        "err_connection_reset",
        "err_timed_out",
        "err_address_unreachable",
        "err_name_not_resolved",
        "err_empty_response",
        "err_network_changed",
        "err_ssl_",
        "this site can’t be reached",
        "this site can't be reached",
        "situs ini tidak dapat dijangkau",
        "502 bad gateway",
        "503 service unavailable",
        "504 gateway timeout",
        "500 internal server error",
    ]
    for marker in error_markers:
        if marker in combined:
            raise RuntimeError(f"Server IWM error pada {tahap} ({marker})")

    if "404 not found" in combined and not info.get("hasIwmDom"):
        raise RuntimeError(f"Halaman tidak ditemukan (404) pada {tahap}")

    if info.get("bodyLen", 0) == 0 and not info.get("hasIwmDom"):
        raise RuntimeError(f"Halaman kosong saat memuat {tahap}")


def lakukan_login_jika_diperlukan(driver, timeout: int = 5) -> bool:
    try:
        user_input = WebDriverWait(driver, timeout).until(
            EC.presence_of_element_located((By.NAME, "username"))
        )
    except Exception:
        return False

    print("🔑 [IWM] Form login ditemukan, mengisi kredensial...")
    user_input.clear()
    user_input.send_keys(IWM_USER)

    try:
        pass_input = driver.find_element(By.ID, "regularInput")
    except Exception:
        pass_input = driver.find_element(By.CSS_SELECTOR, "input[type='password']")
    pass_input.clear()
    pass_input.send_keys(IWM_PASS)

    try:
        submit_btn = driver.find_element(By.XPATH, "//button[@type='submit']")
    except Exception:
        submit_btn = driver.find_element(By.CSS_SELECTOR, "input[type='submit']")
    submit_btn.click()
    time.sleep(3)
    return True


def _ekstrak_data_dari_endpoint(tanggal_target, endpoint):
    try:
        driver = buat_driver_chrome_iwm(use_profile=True)
    except Exception as e_prof:
        print(f"⚠️ [IWM] Profil utama sedang digunakan proses lain atau terkunci ({e_prof}), membuka sesi Chrome headless baru...")
        driver = buat_driver_chrome_iwm(use_profile=False)

    # Hapus jejak webdriver
    driver.execute_cdp_cmd("Page.addScriptToEvaluateOnNewDocument", {
        "source": "Object.defineProperty(navigator, 'webdriver', {get: () => undefined})"
    })

    # Struktur JSON yang akan dikirim ke aplikasi STSU
    hasil_scraping = {
        "pusat_primata": {"dewasa": 0, "anak": 0},
        "children_zoo": {"total": 0},
        "area_lainnya": {
            "dewasa": 0, "anak": 0,
            "gol_i": 0, "gol_ii": 0, "gol_iii": 0,
            "motor": 0, "sepeda": 0
        },
        "laporan_diskon": [],
        # Rincian asli 'Rekap Pendapatan Perlokasi' per baris lokasi (format DATA PENGUNJUNG IWM)
        "rekap_perlokasi": [],
        "settlement": {
            "status": "Total Transaksi Approve",
            "jumlah_transaksi": 0,
            "pengunjung_anak": 0,
            "pengunjung_dewasa": 0,
            "jumlah_kendaraan": 0,
            "nominal": 0
        }
    }

    try:
        print(f"\n🚀 [IWM] Membuka web portal IWM [{endpoint['name']}]...")
        driver.get(endpoint["login_url"])
        pastikan_halaman_iwm_sehat(driver, f"portal login {endpoint['name']}")

        if lakukan_login_jika_diperlukan(driver, timeout=5):
            pastikan_halaman_iwm_sehat(driver, f"setelah login {endpoint['name']}")
        else:
            if "ragunan_iwm" not in (driver.current_url or "").lower():
                raise RuntimeError(f"Halaman portal IWM tidak dikenali pada {endpoint['name']} ({driver.current_url})")
            print("✅ [IWM] Sesi sudah tersimpan (sudah login), lanjut!")

        # -------------------------------------------------------------------------
        # TAHAP 1: REKAP PENDAPATAN PERLOKASI (TIKET REGULER - 1 PARAMETER TANGGAL)
        # -------------------------------------------------------------------------
        print(f"🧭 [IWM] Melompat langsung ke URL Laporan -> Rekap Pendapatan Perlokasi ({endpoint['name']})...")
        driver.get(endpoint["perlokasi_url"])
        time.sleep(3)
        pastikan_halaman_iwm_sehat(driver, "Rekap Pendapatan Perlokasi")
        if lakukan_login_jika_diperlukan(driver, timeout=2):
            driver.get(endpoint["perlokasi_url"])
            time.sleep(3)
            pastikan_halaman_iwm_sehat(driver, "Rekap Pendapatan Perlokasi (pasca login ulang)")
        
        print(f"📅 [IWM] Mengubah 'Tampilan' menjadi Pendapatan dan Mengisi Tanggal ke: {tanggal_target}")
        
        driver.execute_script(f"""
            let formSearch = document.getElementById('form_search');
            let container = formSearch ? formSearch : document;
            
            // 1. Ubah Dropdown 'Tampilan' menjadi 'Pendapatan (Rp)'
            let selects = container.querySelectorAll('select');
            for(let s of selects) {{
                for(let opt of s.options) {{
                    if(opt.text.toLowerCase().includes('pendapatan')) {{
                        s.value = opt.value;
                        s.dispatchEvent(new Event('change'));
                        break;
                    }}
                }}
            }}
            
            // 2. Isi parameter tanggal pencarian
            let inputs = container.querySelectorAll('input[type="text"], input[type="date"]');
            for(let inp of inputs) {{
                let attr = (inp.name + ' ' + inp.id + ' ' + inp.className).toLowerCase();
                let isDate = attr.includes('tgl') || attr.includes('tanggal') || attr.includes('date') || /^\\d{{4}}-\\d{{2}}-\\d{{2}}$/.test(inp.value);
                
                if(isDate) {{
                    inp.value = '{tanggal_target}';
                }}
            }}
            
            // 3. Submit data untuk merefresh tabel
            if(formSearch) formSearch.submit();
            else {{
               let cariBtn = Array.from(document.querySelectorAll('button, input[type="button"], input[type="submit"]'))
                  .find(el => el.value.toLowerCase().includes('cari') || el.innerText.toLowerCase().includes('cari'));
               if(cariBtn) cariBtn.click();
            }}
        """)
        
        print("⏳ [IWM] Menunggu data Perlokasi dimuat (Mode Pendapatan Rupiah)...")
        time.sleep(8)
        pastikan_halaman_iwm_sehat(driver, "hasil Rekap Pendapatan Perlokasi")

        perlokasi_result = driver.execute_script("""
            const tables = document.querySelectorAll('table');
            let targetTable = null;
            for (let t of tables) {
                if (t.textContent.includes('Lokasi') && t.textContent.includes('Karcis Masuk')) {
                    targetTable = t;
                    break;
                }
            }
            if (!targetTable) return { found: false, rows: [] };
            
            const rows = Array.from(targetTable.querySelectorAll('tbody tr'));
            return {
                found: true,
                rows: rows.map(r => Array.from(r.querySelectorAll('td')).map(td => {
                    const i = td.querySelector('input'); return (i ? i.value : td.textContent).trim();
                }))
            };
        """) or {"found": False, "rows": []}

        if not perlokasi_result.get("found"):
            raise RuntimeError(f"Tabel Rekap Pendapatan Perlokasi tidak ditemukan pada {endpoint['name']}")

        matrix_perlokasi = perlokasi_result.get("rows") or []

        print(f"📊 [IWM] Menyusun {len(matrix_perlokasi)} baris data pendapatan...")
        for raw_row in matrix_perlokasi:
            cells = [c.strip() for c in raw_row]
            if len(cells) < 10: continue
            if "total" in cells[0].lower() or "total" in cells[1].lower(): continue 
            
            lokasi = cells[1].lower()
            anak_rp = clean_number(cells[2])
            dewasa_rp = clean_number(cells[3])
            g1_rp = clean_number(cells[4])
            g2_rp = clean_number(cells[5])
            g3_rp = clean_number(cells[6])
            motor_rp = clean_number(cells[7])
            sepeda_rp = clean_number(cells[8])

            # Simpan rincian asli per lokasi (termasuk baris bernilai 0) untuk bukti cetak Old Gate
            hasil_scraping["rekap_perlokasi"].append({
                "no": cells[0],
                "lokasi": cells[1],
                "anak": anak_rp,
                "dewasa": dewasa_rp,
                "gol_i": g1_rp,
                "gol_ii": g2_rp,
                "gol_iii": g3_rp,
                "motor": motor_rp,
                "sepeda": sepeda_rp,
                "total": clean_number(cells[9]) if len(cells) > 9 else (anak_rp + dewasa_rp + g1_rp + g2_rp + g3_rp + motor_rp + sepeda_rp)
            })

            if "primata" in lokasi or "schmutzer" in lokasi:
                hasil_scraping["pusat_primata"]["anak"] += anak_rp
                hasil_scraping["pusat_primata"]["dewasa"] += dewasa_rp
            elif "children" in lokasi:
                hasil_scraping["children_zoo"]["total"] += (anak_rp + dewasa_rp)
            else:
                hasil_scraping["area_lainnya"]["anak"] += anak_rp
                hasil_scraping["area_lainnya"]["dewasa"] += dewasa_rp
                hasil_scraping["area_lainnya"]["gol_i"] += g1_rp
                hasil_scraping["area_lainnya"]["gol_ii"] += g2_rp
                hasil_scraping["area_lainnya"]["gol_iii"] += g3_rp
                hasil_scraping["area_lainnya"]["motor"] += motor_rp
                hasil_scraping["area_lainnya"]["sepeda"] += sepeda_rp

        # -------------------------------------------------------------------------
        # TAHAP 2: REKAP PENDAPATAN ROMBONGAN (FULL 11 KOLOM STANDAR)
        # -------------------------------------------------------------------------
        print(f"🧭 [IWM] Melompat ke URL Laporan -> Rekap Pendapatan Rombongan ({endpoint['name']})...")
        driver.get(endpoint["diskon_url"])
        time.sleep(3)
        pastikan_halaman_iwm_sehat(driver, "Rekap Pendapatan Rombongan")
        
        print(f"📅 [IWM] Mengatur rentang tanggal rombongan ke: {tanggal_target}")
        
        driver.execute_script(f"""
            let formSearch = document.getElementById('form_search');
            let container = formSearch ? formSearch : document;
            let inputs = container.querySelectorAll('input[type="text"], input[type="date"]');
            
            for(let inp of inputs) {{
                let attr = (inp.name + ' ' + inp.id + ' ' + inp.className).toLowerCase();
                let isDate = attr.includes('tgl') || attr.includes('tanggal') || attr.includes('date') || /^\\d{{4}}-\\d{{2}}-\\d{{2}}$/.test(inp.value);
                
                if(isDate) {{
                    inp.value = '{tanggal_target}';
                }}
            }}
            
            let cariBtn = Array.from(document.querySelectorAll('button, input[type="button"], input[type="submit"]'))
                .find(el => el.value.toLowerCase().includes('cari') || el.innerText.toLowerCase().includes('cari'));
                
            if(cariBtn) cariBtn.click();
            else if(formSearch) formSearch.submit();
        """)
        
        print("⏳ [IWM] Menunggu data Rombongan dimuat...")
        time.sleep(6)
        pastikan_halaman_iwm_sehat(driver, "hasil Rekap Pendapatan Rombongan")

        try:
            changed_size = driver.execute_script("""
                let changed = false;
                let selects = document.querySelectorAll('select');
                for(let s of selects) {
                    let opts = Array.from(s.options || []);
                    let maxOpt = opts.find(o => o.value === '100' || o.text.includes('100') || o.value === 'all' || o.text.toLowerCase().includes('semua'));
                    if(maxOpt && s.value !== maxOpt.value) {
                        s.value = maxOpt.value;
                        if (typeof window.jQuery !== 'undefined') {
                            window.jQuery(s).trigger('change');
                        } else {
                            s.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                        if (typeof s.onchange === 'function') s.onchange();
                        changed = true;
                    }
                }
                return changed;
            """)
            if changed_size:
                time.sleep(4)
        except: pass

        matrix_rombongan = []
        visited_page_sigs = set()
        for page_idx in range(1, 15):
            page_rows = driver.execute_script("""
                const tables = document.querySelectorAll('table');
                let targetTable = null;
                for (let t of tables) {
                    if (t.textContent.includes('Kode Rombongan') && t.textContent.includes('Nama Rombongan')) {
                        targetTable = t;
                        break;
                    }
                }
                if (!targetTable) return [];
                
                const rows = Array.from(targetTable.querySelectorAll('tbody tr'));
                return rows.map(r => Array.from(r.querySelectorAll('td')).map(td => td.textContent.trim()));
            """)
            sig = str(page_rows)
            if not page_rows or sig in visited_page_sigs:
                break
            visited_page_sigs.add(sig)
            matrix_rombongan.extend(page_rows)

            next_page_str = str(page_idx + 1)
            clicked_next = driver.execute_script(f"""
                const links = Array.from(document.querySelectorAll('a, button'));
                let nextEl = links.find(el => {{
                    const t = (el.textContent || '').trim();
                    return t === '{next_page_str}' || t.toLowerCase() === 'next' || t === '>' || t === '›';
                }});
                if (nextEl && !nextEl.classList.contains('disabled') && !nextEl.hasAttribute('disabled')) {{
                    nextEl.click();
                    return true;
                }}
                return false;
            """)
            if not clicked_next:
                break
            time.sleep(3)

        print(f"🚌 [IWM] Ditemukan {len(matrix_rombongan)} baris data rombongan...")
        seen_romb_keys = set()
        for raw_row in matrix_rombongan:
            cells = [c.strip() for c in raw_row]
            if len(cells) < 11: continue
            first_digit = re.sub(r"[^\d]", "", cells[0])
            if "total" in cells[0].lower() or "total" in cells[1].lower() or not first_digit: continue
            
            no_str = first_digit
            lokasi = cells[1]
            pos = cells[2]
            kode = cells[3]
            nama = cells[4]
            tgl_kunj = cells[5]
            ter_anak = clean_number(cells[6])
            ter_dewasa = clean_number(cells[7])
            masuk_anak = clean_number(cells[8])
            masuk_dewasa = clean_number(cells[9])
            pendapatan = clean_number(cells[10])
            
            dedup_key = f"{lokasi}|{pos}|{kode}|{nama}|{tgl_kunj}|{masuk_anak}|{masuk_dewasa}|{pendapatan}"
            if dedup_key in seen_romb_keys:
                continue
            seen_romb_keys.add(dedup_key)

            if pendapatan > 0:
                hasil_scraping["laporan_diskon"].append({
                    "no": no_str,
                    "lokasi": lokasi,
                    "pos": pos,
                    "kode_rombongan": kode,
                    "nama_rombongan": nama,
                    "tgl_kunjungan": tgl_kunj,
                    "terdaftar_anak": ter_anak,
                    "terdaftar_dewasa": ter_dewasa,
                    "masuk_anak": masuk_anak,
                    "masuk_dewasa": masuk_dewasa,
                    "pendapatan_rp": pendapatan
                })

        # -------------------------------------------------------------------------
        # TAHAP 3: REKAP SETTLEMENT BERJALAN (JUMLAH TRANSAKSI & TAPING GATE/POS)
        # -------------------------------------------------------------------------
        print("🧭 [IWM] Melompat ke menu Laporan -> Rekap Settlement Berjalan...")
        # Coba klik link di menu jika ada, atau direct get
        settle_href = driver.execute_script("""
            let links = Array.from(document.querySelectorAll('a'));
            let target = links.find(a => a.textContent.trim().toLowerCase().includes('settlement'));
            return target ? target.href : null;
        """)
        
        if settle_href and endpoint["host"] in settle_href:
            driver.get(settle_href)
        else:
            driver.get(endpoint["settlement_url"])
        time.sleep(3)
        pastikan_halaman_iwm_sehat(driver, "Rekap Settlement Berjalan")

        print(f"📅 [IWM] Mengatur filter tanggal settlement ke: {tanggal_target}")
        driver.execute_script(f"""
            let formSearch = document.getElementById('form_search');
            let container = formSearch ? formSearch : document;

            // 1. Pilih 'Tanggal Transaksi' pada dropdown Berdasarkan
            let selects = container.querySelectorAll('select');
            for(let s of selects) {{
                for(let opt of s.options) {{
                    if(opt.text.toLowerCase().includes('transaksi') || opt.value.toLowerCase().includes('transaksi')) {{
                        s.value = opt.value;
                        s.dispatchEvent(new Event('change'));
                        break;
                    }}
                }}
            }}

            // 2. Isi rentang tanggal pencarian
            let inputs = container.querySelectorAll('input[type="text"], input[type="date"]');
            for(let inp of inputs) {{
                let attr = (inp.name + ' ' + inp.id + ' ' + inp.className).toLowerCase();
                let isDate = attr.includes('tgl') || attr.includes('tanggal') || attr.includes('date') || /^\\d{{4}}-\\d{{2}}-\\d{{2}}$/.test(inp.value);
                if(isDate) {{
                    inp.value = '{tanggal_target}';
                }}
            }}

            // 3. Klik tombol Cari
            let cariBtn = Array.from(document.querySelectorAll('button, input[type="button"], input[type="submit"]'))
                .find(el => el.value.toLowerCase().includes('cari') || el.innerText.toLowerCase().includes('cari'));
            if(cariBtn) cariBtn.click();
            else if(formSearch) formSearch.submit();
        """)

        print("⏳ [IWM] Menunggu data Settlement Transaksi dimuat...")
        time.sleep(6)
        pastikan_halaman_iwm_sehat(driver, "hasil Rekap Settlement Berjalan")

        settlement_matrix = driver.execute_script("""
            const tables = document.querySelectorAll('table');
            let targetTable = null;
            for (let t of tables) {
                if (t.textContent.includes('RINGKASAN SETTLEMENT') || t.textContent.includes('Total Transaksi Approve') || t.textContent.includes('Jumlah Transaksi')) {
                    targetTable = t;
                    break;
                }
            }
            if (!targetTable) return [];
            const rows = Array.from(targetTable.querySelectorAll('tr'));
            return rows.map(r => Array.from(r.querySelectorAll('th, td')).map(c => c.textContent.trim()));
        """)

        print(f"💳 [IWM] Memproses {len(settlement_matrix)} baris ringkasan settlement...")
        for row in settlement_matrix:
            if not row or len(row) < 5: continue
            row_text = " ".join(row).lower()

            # Tangkap baris 'Total Transaksi Approve' (prioritas utama) atau 'Total Transaksi Bank'
            if "total transaksi approve" in row_text or "approve" in row[0].lower():
                cells = row
                jml_trx = clean_number(cells[1])
                p_anak = clean_number(cells[2])
                p_dws = clean_number(cells[3])
                kdr = clean_number(cells[4])
                nom = clean_number(cells[5]) if len(cells) >= 6 else 0

                hasil_scraping["settlement"] = {
                    "status": "Total Transaksi Approve",
                    "jumlah_transaksi": jml_trx,
                    "pengunjung_anak": p_anak,
                    "pengunjung_dewasa": p_dws,
                    "jumlah_kendaraan": kdr,
                    "nominal": nom
                }
                print(f"✅ [IWM] Berhasil mengekstrak Settlement: {jml_trx} Transaksi, {p_anak + p_dws} Pengunjung, {kdr} Kendaraan, Rp {nom:,.0f}")
                break

        print(f"✅ [IWM] Semua tahapan ekstraksi data IWM selesai dengan sukses melalui {endpoint['name']}! (PDF diunduh/dicetak langsung melalui Web App)")
        return hasil_scraping

    except Exception as e:
        print(f"❌ [IWM] Error pada {endpoint['name']}: {e}")
        raise e
    finally:
        try:
            driver.quit()
        except Exception:
            pass


def proses_tarik_data_iwm(tanggal_target):
    endpoints_to_try = list(IWM_ENDPOINTS)

    # Pre-check TCP cepat: jika server utama (202) tidak merespons namun failover (172.16.25.1) aktif,
    # langsung dahulukan server failover agar tidak menunggu timeout panjang di browser.
    if len(endpoints_to_try) >= 2:
        primary_ep = endpoints_to_try[0]
        failover_ep = endpoints_to_try[1]
        primary_ok = cek_koneksi_tcp(primary_ep["host"], primary_ep["port"], timeout=5.0)
        if not primary_ok:
            print(f"⚠️ [IWM] Koneksi TCP ke {primary_ep['name']} gagal/timeout, mengecek {failover_ep['name']}...")
            if cek_koneksi_tcp(failover_ep["host"], failover_ep["port"], timeout=5.0):
                print(f"🔄 [IWM] {failover_ep['name']} merespons! Langsung beralih ke server failover...")
                endpoints_to_try = [failover_ep, primary_ep]

    errors = []
    for idx, endpoint in enumerate(endpoints_to_try):
        try:
            hasil = _ekstrak_data_dari_endpoint(tanggal_target, endpoint)
            return hasil, endpoint["name"]
        except Exception as e:
            errors.append(f"{endpoint['name']}: {e}")
            if idx + 1 < len(endpoints_to_try):
                next_ep = endpoints_to_try[idx + 1]
                print(f"🔄 [IWM] Gagal melalui {endpoint['name']}, mencoba failover ke {next_ep['name']}...")

    raise RuntimeError("Semua server IWM gagal diakses -> " + " | ".join(errors))


def get_local_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except:
        return "127.0.0.1"


# === ENDPOINT API YANG DIPANGGIL OLEH APLIKASI REACT ===
@app.route('/api/tarik_rekon_iwm', methods=['GET'])
def api_tarik_iwm():
    tanggal = request.args.get('tanggal')
    if not tanggal:
        return jsonify({"status": "error", "message": "Tanggal wajib diisi (format YYYY-MM-DD)"}), 400
    
    try:
        print(f"\n📡 Request IWM masuk dari Web React untuk tanggal: {tanggal}")
        data, sumber_server = proses_tarik_data_iwm(tanggal)
        print(f"✅ Data IWM berhasil ditarik ({sumber_server}) dan dikirim ke Web React!")
        return jsonify({
            "status": "success",
            "tanggal": tanggal,
            "sumber_server": sumber_server,
            "data": data
        })
    except Exception as e:
        print(f"❌ Terjadi kesalahan: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500


if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    if hasattr(sys.stderr, 'reconfigure'):
        sys.stderr.reconfigure(encoding='utf-8', errors='replace')

    # Buka akses port 5001 pada Windows Firewall secara otomatis (jika dijalankan sebagai Administrator)
    try:
        import subprocess
        subprocess.run(
            ["netsh", "advfirewall", "firewall", "add", "rule", "name=Server_Robot_IWM_5001", "dir=in", "action=allow", "protocol=TCP", "localport=5001"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL
        )
    except Exception:
        pass

    local_ip = get_local_ip()
    print("\n" + "="*60)
    print(" 🤖 SERVER API ROBOT IWM (OLD GATE) TELAH MENYALA AKTIF!")
    print("="*60)
    print(f" 👉 Buka Aplikasi React di PC Lain / Tablet dalam 1 Jaringan.")
    print(f" 👉 Pastikan IP Address ini sudah dimasukkan di Menu Master/Settings:")
    print(f"    {local_ip}")
    print(f" 👉 API ini berjalan di PORT 5001 (http://{local_ip}:5001)")
    print(f" 👉 Server IWM Utama   : {IWM_PRIMARY_BASE}")
    print(f" 👉 Server IWM Failover: {IWM_FAILOVER_BASE}")
    print("="*60)
    print(" (Biarkan layar hitam ini terbuka selama Anda merekap IWM)\n")
    
    app.run(host='0.0.0.0', port=5001, threaded=True)
