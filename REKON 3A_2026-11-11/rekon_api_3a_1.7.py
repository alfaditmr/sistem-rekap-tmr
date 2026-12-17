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
# 1. Pastikan install: pip install pyinstaller flask flask-cors selenium
# 2. Perintah Build EXE: 
#    python -m PyInstaller --onefile --name "Server_Robot_3A_V1.6" --hidden-import="selenium.webdriver" --hidden-import="selenium.webdriver.chrome.webdriver" --hidden-import="flask" --hidden-import="flask_cors" rekon_api_3a_new.py
# ==============================================================================

app = Flask(__name__)
CORS(app) # Mengizinkan Tab Android (React) mengakses API ini

A3_LOGIN_URL = "https://3a-cms.ainosi.id/login"
A3_TRANS_URL = "https://3a-cms.ainosi.id/pwa-order-v2"
A3_EMAIL, A3_PASS = "yaninfotmr@gmail.com", "Y4nInfo_TMR2024!"

CHROME_PROFILE_PATH = r"C:\SeleniumChromeProfile"
if not os.path.exists(CHROME_PROFILE_PATH):
    try:
        os.makedirs(CHROME_PROFILE_PATH)
    except:
        if getattr(sys, 'frozen', False):
            app_path = os.path.dirname(sys.executable)
        else:
            app_path = os.path.dirname(os.path.abspath(__file__))
        CHROME_PROFILE_PATH = os.path.join(app_path, "ChromeProfile")
        os.makedirs(CHROME_PROFILE_PATH, exist_ok=True)

def clean_number(text: str) -> int:
    text = (text or "").strip()
    return int(re.sub(r"[^\d]", "", text)) if re.search(r"\d", text) else 0

# ==========================================
# DETEKSI KOLOM DINAMIS & PEMETAAN STSU (UPDATE V1.6)
# ==========================================
def cari_indeks_kolom_tiket(thead):
    """
    Mendeteksi posisi kolom 'Ticket', 'Total Ticket' (Qty), dan 'Total Nominal' secara dinamis.
    Semua kolom di sebelah kiri 'Ticket' dianggap sebagai kolom informasi/sumber (Merchant, Location, dll).
    """
    idx_ticket = None
    idx_qty = None
    idx_nominal = None

    for i, h in enumerate(thead):
        h_clean = h.strip().upper()
        if h_clean in ["TICKET", "TICKET NAME", "NAMA TIKET", "TIKET"]:
            idx_ticket = i
        elif ("TOTAL" in h_clean and "TICKET" in h_clean) or "QTY" in h_clean or "JUMLAH TIKET" in h_clean:
            idx_qty = i
        elif "NOMINAL" in h_clean or "AMOUNT" in h_clean or h_clean == "TOTAL":
            idx_nominal = i

    if idx_ticket is None or idx_qty is None or idx_nominal is None:
        print(f"⚠️ [PERINGATAN API] Ada perubahan nama header tabel: {thead}")
        if len(thead) >= 3:
            if idx_nominal is None: idx_nominal = len(thead) - 1
            if idx_qty is None: idx_qty = len(thead) - 2
            if idx_ticket is None: idx_ticket = len(thead) - 3
            print(f"   -> Menggunakan deteksi posisi otomatis: Kolom Ticket={idx_ticket}, Qty={idx_qty}, Nominal={idx_nominal}")
        else:
            return [], 0, 1, 2

    left_indices = [i for i in range(len(thead)) if i < idx_ticket and i not in (idx_qty, idx_nominal)]
    return left_indices, idx_ticket, idx_qty, idx_nominal


def petakan_ke_stsu(data_tiket, tanggal_rekon_str):
    # Menggunakan string untuk key (str(i)) agar valid menjadi format JSON di React
    stsu = {str(i): {"qty": 0, "nominal": 0} for i in range(1, 22)}
    tgl = datetime.strptime(tanggal_rekon_str, "%Y-%m-%d")
    is_weekend = tgl.weekday() >= 5 

    for item in data_tiket:
        info_kiri = str(item['left_info']).upper()
        tiket = str(item['ticket_name']).upper()
        qty = int(item['qty'])
        nominal = int(item['nominal'])
        gabungan = info_kiri + " " + tiket

        # 1. KENDARAAN / PARKIR (PERBAIKAN: Pisahkan dengan tegas GOL I, GOL II, dan GOL III)
        if "KENDARAAN" in gabungan or "PARKIR" in gabungan or "MOTOR" in tiket or "MOBIL" in tiket or "BUS" in tiket or "SEPEDA" in tiket:
            idx = 0
            # Cek berdasarkan kode Golongan secara spesifik terlebih dahulu (Urutan III -> II -> I agar tidak tumpang tindih)
            if re.search(r'\bGOL(?:ONGAN)?\s*III\b', tiket):
                idx = 19
            elif re.search(r'\bGOL(?:ONGAN)?\s*II\b', tiket):
                idx = 18
            elif re.search(r'\bGOL(?:ONGAN)?\s*I\b', tiket):
                idx = 17
            # Jika tidak ada tulisan Golongan I/II/III, cek berdasarkan kata kunci jenis kendaraan
            elif "BUS BESAR" in tiket or "TRUK BESAR" in tiket or "TRUCK BESAR" in tiket:
                idx = 17
            elif "BUS KECIL" in tiket or "TRUK KECIL" in tiket or "TRUCK KECIL" in tiket or "PICK UP BESAR" in tiket:
                idx = 18
            elif "MOBIL" in tiket or "MINIBUS" in tiket or "MINI BUS" in tiket or "SEDAN" in tiket or "PICK UP KECIL" in tiket:
                idx = 19
            elif "MOTOR" in tiket or "RODA TIGA" in tiket:
                idx = 20
            elif "SEPEDA" in tiket and "MOTOR" not in tiket:
                idx = 21
            
            if idx > 0:
                stsu[str(idx)]["qty"] += qty
                stsu[str(idx)]["nominal"] += nominal
            continue 

        # 2. WAHANA (Kuda, Unta, Gajah, TSA)
        idx = 0
        if "KUDA" in gabungan: idx = 5
        elif "UNTA" in gabungan: idx = 6
        elif "GAJAH" in gabungan: idx = 7
        elif "TAMAN SATWA ANAK" in gabungan or "TSA" in gabungan: idx = 8
        
        if idx > 0:
            stsu[str(idx)]["qty"] += qty
            stsu[str(idx)]["nominal"] += nominal
            continue

        # 3. PUSAT PRIMATA SCHMUTZER
        if "PRIMATA" in gabungan or "SCHMUTZER" in gabungan:
            is_holiday = any(k in tiket for k in ["WEEKEND", "HOLIDAY", "LIBUR"])
            is_weekday = "WEEKDAY" in tiket

            if is_holiday:
                libur = True
            elif is_weekday:
                libur = False
            else:
                libur = is_weekend
                
            idx = 0
            if "ROMBONGAN" in tiket or "REDUKSI" in tiket:
                if "DEWASA" in tiket: 
                    idx = 16 if libur else 11
                elif "ANAK" in tiket: 
                    idx = 15 if libur else 12
            else:
                if "DEWASA" in tiket: 
                    idx = 13 if libur else 9
                elif "ANAK" in tiket: 
                    idx = 14 if libur else 10
            
            if idx > 0:
                stsu[str(idx)]["qty"] += qty
                stsu[str(idx)]["nominal"] += nominal
            continue

        # 4. TIKET MASUK TMR PENGUNJUNG REGULER
        idx = 0
        if "ROMBONGAN" in tiket or "REDUKSI" in tiket:
            if "DEWASA" in tiket: idx = 3
            elif "ANAK" in tiket: idx = 4
        else:
            if "DEWASA" in tiket: idx = 1
            elif "ANAK" in tiket: idx = 2
            
        if idx > 0:
            stsu[str(idx)]["qty"] += qty
            stsu[str(idx)]["nominal"] += nominal

    return stsu

def buat_driver_chrome_3a(use_profile=True):
    options = Options()
    options.add_argument("--headless=new") # SEMBUNYIKAN BROWSER DI BACKGROUND
    options.add_argument("--window-size=1920,1080")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--disable-gpu")
    options.add_argument("--disable-extensions")
    options.add_argument("--remote-debugging-port=0")
    options.add_argument("--ignore-certificate-errors")
    options.set_capability("acceptInsecureCerts", True)

    if use_profile:
        for lock_name in ["SingletonLock", "SingletonCookie", "SingletonSocket"]:
            lock_file = os.path.join(CHROME_PROFILE_PATH, lock_name)
            if os.path.exists(lock_file):
                try:
                    os.remove(lock_file)
                except:
                    pass
        options.add_argument(f"--user-data-dir={CHROME_PROFILE_PATH}")

    return webdriver.Chrome(options=options)


def proses_tarik_data(tanggal_rekon_str):
    try:
        driver = buat_driver_chrome_3a(use_profile=True)
    except Exception:
        print("⚠️ [API 3A] Profil utama sedang digunakan proses lain, membuka sesi Chrome headless baru...")
        driver = buat_driver_chrome_3a(use_profile=False)

    wait = WebDriverWait(driver, 30)
    
    try:
        driver.get(A3_LOGIN_URL)
        try:
            email_input = WebDriverWait(driver, 5).until(EC.presence_of_element_located((By.NAME, "email")))
            email_input.send_keys(A3_EMAIL)
            driver.find_element(By.NAME, "password").send_keys(A3_PASS)
            driver.find_element(By.XPATH, "//button[@type='submit']").click()
            wait.until(EC.presence_of_element_located((By.XPATH, "//h1[contains(text(), 'Welcome')]")))
        except:
            pass
        
        driver.get(A3_TRANS_URL)
        wait.until(EC.presence_of_element_located((By.ID, "filter-form")))

        def SemuaTabelSelesai(_drv):
            try:
                ids = [
                    "orders-table_processing",
                    "summary-ticket-table_processing",
                    "summary-channel-order-table_processing"
                ]
                for proc_id in ids:
                    el = _drv.find_elements(By.ID, proc_id)
                    if el and "none" not in el[0].value_of_css_property("display").lower():
                        return False
                return True
            except:
                return False

        # Tunggu jQuery & pemuatan awal halaman pwa-order-v2 selesai sepenuhnya sebelum mengirim filter pertama
        # agar data awal (All Channels / tanggal hari ini) tidak tercampur masuk ke channel GATE!
        WebDriverWait(driver, 30).until(lambda _drv: _drv.execute_script(
            "return typeof window.$ !== 'undefined' && !!document.querySelector('#summary-ticket-table') && !!document.querySelector('#channel_type');"
        ))
        time.sleep(1.5)
        WebDriverWait(driver, 60).until(SemuaTabelSelesai)
        time.sleep(1.0)

        tgl_obj = datetime.strptime(tanggal_rekon_str, "%Y-%m-%d")
        h_min_7 = (tgl_obj - timedelta(days=7)).strftime("%Y-%m-%d")
        h_plus_1 = (tgl_obj + timedelta(days=1)).strftime("%Y-%m-%d")
        val_order = f"{h_min_7} 00:00:00 to {h_plus_1} 23:59:59"
        
        channels = ["GATE", "TVM", "MERCHANT_PAGE", "MPOS"]
        all_channels_data = {}
        channel_summaries = {}

        def channel_table_matches_expected(_channel_summary_data, expected_channel):
            """Pastikan Tabel Summary Channel Order hanya memuat channel yang diminta (bukan All Channels / channel lain)."""
            rows = _channel_summary_data.get('tbody', [])
            other_channels = [c for c in ["GATE", "TVM", "MERCHANT_PAGE", "MPOS"] if c != expected_channel]
            for r in rows:
                if not r:
                    continue
                first_cell = str(r[0]).strip().upper()
                if not first_cell or "TIDAK ADA DATA" in first_cell or "TOTAL" in first_cell:
                    continue
                for oc in other_channels:
                    if first_cell == oc or oc in first_cell:
                        return False, first_cell
            return True, ""
        
        for channel in channels:
            if channel == "MERCHANT_PAGE": disp = "TIKET ONLINE"
            elif channel == "TVM": disp = "TICKET VENDING MACHINE"
            elif channel == "GATE": disp = "NEW GATE"
            elif channel == "MPOS": disp = "MPOS"
            else: disp = channel.upper()

            print(f"🔄 [API] Memproses Channel: {disp} ({channel}) ...")
            raw_table_data = {'thead': [], 'tbody': [], 'tfoot': []}
            channel_summary_data = {'thead': [], 'tbody': [], 'tfoot': []}

            for attempt in range(1, 4):
                driver.execute_script(f"""
                    window.__tmrTicketDrawn = false;
                    window.__tmrChannelDrawn = false;
                    if (window.$) {{
                        $('#summary-ticket-table').off('draw.dt.tmr').on('draw.dt.tmr', function() {{
                            window.__tmrTicketDrawn = true;
                        }});
                        $('#summary-channel-order-table').off('draw.dt.tmr').on('draw.dt.tmr', function() {{
                            window.__tmrChannelDrawn = true;
                        }});
                    }}
                    document.getElementById('tanggal_order').value = '{val_order}';
                    document.getElementById('tanggal_paid').value = '{tanggal_rekon_str}';
                    document.getElementById('tanggal_visit').value = '';
                    $('#tanggal_order').trigger('change');
                    $('#tanggal_paid').trigger('change');
                    $('#status').val('paid').trigger('change');
                    $('#channel_type').val('{channel}').trigger('change');
                    $('#merchant').val('').trigger('change');
                    $('#partner').val('').trigger('change');
                    $('#filter-form').submit();
                """)

                # Tunggu DataTables benar-benar menerima respons AJAX baru (draw.dt) DAN semua spinner hilang
                try:
                    WebDriverWait(driver, 45).until(lambda _drv: _drv.execute_script(
                        "return window.__tmrTicketDrawn === true && window.__tmrChannelDrawn === true;"
                    ) and SemuaTabelSelesai(_drv))
                except Exception:
                    # Fallback jika salah satu tabel tidak memicu draw.dt (mis. tabel kosong)
                    WebDriverWait(driver, 60).until(SemuaTabelSelesai)

                time.sleep(1.5)
                WebDriverWait(driver, 60).until(SemuaTabelSelesai)

                driver.execute_script("let t = document.getElementById('toggleZero'); if(t && !t.checked) t.click();")
                time.sleep(1.2)
                WebDriverWait(driver, 60).until(SemuaTabelSelesai)

                raw_table_data = driver.execute_script("""
                    let table = document.querySelector('#summary-ticket-table');
                    if (!table) return { 'thead': [], 'tbody': [], 'tfoot': [] };
                    
                    let thead = Array.from(table.querySelectorAll('thead th')).map(th => th.textContent.trim());
                    let tbody = Array.from(table.querySelectorAll('tbody tr'))
                        .map(tr => Array.from(tr.querySelectorAll('td')).map(td => td.textContent.trim()));
                    let tfoot = Array.from(table.querySelectorAll('tfoot th, tfoot td')).map(td => td.textContent.trim());
                    return { 'thead': thead, 'tbody': tbody, 'tfoot': tfoot };
                """)

                # Ekstrak Tabel 2: Summary By Channel Order (Lembar K-2 / Transaction Qty)
                channel_summary_data = driver.execute_script("""
                    let targetTable = document.querySelector('#summary-channel-order-table');
                    if (!targetTable) {
                        for (let tbl of document.querySelectorAll('table')) {
                            if (tbl.textContent.includes('Channel Order') && tbl.textContent.includes('Transaction Qty')) {
                                targetTable = tbl;
                                break;
                            }
                        }
                    }
                    if (!targetTable) return { 'thead': [], 'tbody': [], 'tfoot': [] };
                    
                    let thead = Array.from(targetTable.querySelectorAll('thead th')).map(th => th.textContent.trim());
                    let tbody = Array.from(targetTable.querySelectorAll('tbody tr'))
                        .map(tr => Array.from(tr.querySelectorAll('td')).map(td => td.textContent.trim()));
                    let tfoot = Array.from(targetTable.querySelectorAll('tfoot th, tfoot td')).map(td => td.textContent.trim());
                    
                    return { 'thead': thead, 'tbody': tbody, 'tfoot': tfoot };
                """)

                is_pure, bad_channel = channel_table_matches_expected(channel_summary_data, channel)
                if is_pure:
                    break
                print(f"⚠️ [API] Percobaan {attempt}/3 untuk {disp}: terdeteksi data channel lain ({bad_channel}) masih tampil, mengulang filter...")
                time.sleep(1.5)
            
            thead_list = raw_table_data.get('thead', [])
            tbody_list = raw_table_data.get('tbody', [])
            
            left_indices, idx_ticket, idx_qty, idx_nominal = cari_indeks_kolom_tiket(thead_list)
            min_cols_needed = max([idx_ticket, idx_qty, idx_nominal] + left_indices) + 1 if thead_list else 4
            
            data_channel = []
            raw_ticket_rows = []
            for cols in tbody_list:
                if len(cols) >= min_cols_needed:
                    first_col_text = cols[0] if cols else ""
                    if not first_col_text or "tidak ada data" in first_col_text.lower() or "total" in first_col_text.lower():
                        continue
                    
                    left_info_str = " | ".join([cols[i] for i in left_indices if i < len(cols)])
                    ticket_name_str = cols[idx_ticket]
                    qty_val = clean_number(cols[idx_qty])
                    nominal_val = clean_number(cols[idx_nominal])
                    
                    raw_ticket_rows.append({
                        "merchant": cols[0] if len(cols) > 0 else "Taman Margasatwa Ragunan",
                        "location": cols[1] if len(cols) > 1 else left_info_str,
                        "ticket": ticket_name_str,
                        "qty": qty_val,
                        "nominal": nominal_val
                    })
                    
                    if qty_val > 0 or nominal_val > 0:
                        data_channel.append({
                            "left_info": left_info_str,
                            "ticket_name": ticket_name_str,
                            "qty": qty_val,
                            "nominal": nominal_val
                        })
            
            stsu_channel = petakan_ke_stsu(data_channel, tanggal_rekon_str)
            all_channels_data[channel] = stsu_channel

            # Hitung Transaction Qty & Total Nominal dari Summary By Channel Order (Lembar K-2)
            ch_thead = [h.upper() for h in channel_summary_data.get('thead', [])]
            idx_trx_col = -2
            idx_nom_col = -1
            for i_h, h_txt in enumerate(ch_thead):
                if "TRANSACTION" in h_txt or "QTY" in h_txt:
                    idx_trx_col = i_h
                elif "NOMINAL" in h_txt or "TOTAL" in h_txt:
                    idx_nom_col = i_h

            trx_qty = 0
            nom_summary = 0
            for row in channel_summary_data.get('tbody', []):
                if not row or len(row) < 2:
                    continue
                if any("tidak ada data" in c.lower() for c in row):
                    continue
                if "total" in row[0].lower():
                    continue
                col_trx = row[idx_trx_col] if abs(idx_trx_col) <= len(row) else row[-2]
                col_nom = row[idx_nom_col] if abs(idx_nom_col) <= len(row) else row[-1]
                trx_qty += clean_number(col_trx)
                nom_summary += clean_number(col_nom)

            ch_tfoot = channel_summary_data.get('tfoot', [])
            if trx_qty == 0 and len(ch_tfoot) >= 2:
                trx_qty = clean_number(ch_tfoot[-2])
                nom_summary = clean_number(ch_tfoot[-1])

            # Total Tiket Fisik dari Tabel 1 (#summary-ticket-table)
            total_tiket = sum(item["qty"] for item in data_channel)
            if total_tiket == 0:
                total_tiket = sum(item["qty"] for item in stsu_channel.values())
            total_nominal_stsu = sum(item["nominal"] for item in stsu_channel.values())
            final_nominal = total_nominal_stsu if total_nominal_stsu > 0 else nom_summary

            channel_summaries[channel] = {
                "channelName": disp,
                "transactionQty": trx_qty,
                "totalTiket": total_tiket,
                "totalNominal": final_nominal,
                "ticketRows": raw_ticket_rows
            }
            print(f"   ✅ [{disp}] Transaction Qty: {trx_qty} | Total Tiket: {total_tiket} | Nominal: Rp {final_nominal:,.0f}")

        return all_channels_data, channel_summaries
    finally:
        driver.quit()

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
@app.route('/api/tarik_rekon_3a', methods=['GET'])
def api_tarik_3a():
    tanggal = request.args.get('tanggal')
    if not tanggal:
        return jsonify({"status": "error", "message": "Tanggal wajib diisi"}), 400
    
    try:
        print(f"\n📡 Request masuk dari Web React untuk tanggal: {tanggal}")
        data, channel_summaries = proses_tarik_data(tanggal)
        print("✅ Data berhasil ditarik (Rekon Tiket + Lembar K-2 Transaction Qty) dan dikirim ke Web React!")
        return jsonify({
            "status": "success",
            "tanggal": tanggal,
            "rekon_data": data,
            "channel_summaries": channel_summaries
        })
    except Exception as e:
        print(f"❌ Terjadi kesalahan: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

if __name__ == '__main__':
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    if hasattr(sys.stderr, 'reconfigure'):
        sys.stderr.reconfigure(encoding='utf-8', errors='replace')
    local_ip = get_local_ip()
    print("\n" + "="*60)
    print(" 🤖 SERVER API ROBOT 3A V1.6 TELAH MENYALA AKTIF!")
    print("="*60)
    print(f" 👉 Buka Aplikasi React di Tablet Anda.")
    print(f" 👉 Masukkan IP Address ini di Menu Master/Settings:")
    print(f"    {local_ip}")
    print("="*60)
    print(" (Biarkan layar hitam ini terbuka selama jam kerja)\n")
    
    app.run(host='0.0.0.0', port=5000)