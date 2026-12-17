import { isHolidayOrWeekend } from '../utils/transitValidation.js';

// =======================================================================
// SERVICE ISOLASI LOGIKA BOT 3A & IWM
// UP TAMAN MARGASATWA RAGUNAN (SEKSI PELAYANAN & INFORMASI)
// Logika ini terkunci dan tidak boleh diubah tanpa pengujian menyeluruh.
// =======================================================================

/**
 * Deteksi label Hari Biasa / Weekend untuk tiket Pusat Primata Schmutzer.
 * Mengutamakan status tanggal (Hari Kerja Rp 6.000 vs Sabtu/Minggu/Tanggal Merah/Cuti Bersama Rp 7.500).
 */
export const getPrimataLabel = (amount, targetDate = '') => {
  if (!amount || amount <= 0) return "";
  if (targetDate && String(targetDate).trim()) {
    return isHolidayOrWeekend(targetDate) ? " (Weekend / Hari Besar)" : " (Hari Biasa)";
  }
  const isHariBiasa = amount % 6000 === 0;
  const isWeekend = amount % 7500 === 0;
  if (isHariBiasa && !isWeekend) return " (Hari Biasa)";
  if (isWeekend && !isHariBiasa) return " (Weekend / Hari Besar)";
  if (isHariBiasa && isWeekend) return " (Hari Biasa)";
  return "";
};

/**
 * Membersihkan nama bebas sekolah/instansi pada baris Rombongan IWM
 * (contoh: "[IWM] Rombongan Anak - KB TKI AL KAUTSAR" -> "[IWM] Rombongan Anak")
 * agar suku kata di dalam nama sekolah (seperti "kautsar" yang memuat "tsa", atau "TK Anak" pada baris Dewasa)
 * tidak mengganggu pencocokan kategori/sub-kategori tiket.
 */
export const extractCleanTicketHeader = (rawName = '') => {
  const str = String(rawName || '').trim();
  const rombMatch = str.match(/^(\[[^\]]+\]\s*rombongan\s+(?:anak|dewasa))\s*-\s*.+?(\s*\((?:primata|pusat\s*primata|schmutzer)[^)]*\))?$/i);
  if (rombMatch) {
    return `${rombMatch[1]}${rombMatch[2] || ''}`;
  }
  return str;
};

/**
 * Logika AI Smart Matcher: Menentukan Kategori dan Sub-Kategori otomatis
 * berdasarkan kata kunci dan algoritma scoring terbobot.
 */
export const smartMappingAI = (nameAPI, apiSource, targetDate, categories = [], itemAmount = 0, itemQty = 0) => {
  let guessCat = '';
  let guessItem = '';
  const lowerName = (nameAPI || '').toLowerCase();
  const cleanHeaderLower = extractCleanTicketHeader(nameAPI).toLowerCase();
  const qtyMatch = lowerName.match(/\(qty:\s*(\d+)\)/i);
  const resolvedQty = Number(itemQty) || (qtyMatch ? parseInt(qtyMatch[1], 10) : 0);
  const resolvedAmount = Number(itemAmount) || 0;
  
  if (apiSource === 'iwm') {
    const cat = categories.find(c => c.name.toLowerCase().includes('old gate') || c.name.toLowerCase().includes('iwm'));
    if (cat) guessCat = cat.id;
  } else {
    if (lowerName.includes('gate')) {
      const cat = categories.find(c => c.name.toLowerCase().includes('new gate'));
      if (cat) guessCat = cat.id;
    } else if (lowerName.includes('merchant_page') || lowerName.includes('online')) {
      const cat = categories.find(c => c.name.toLowerCase().includes('online'));
      if (cat) guessCat = cat.id;
    } else if (lowerName.includes('tvm') || lowerName.includes('vending')) {
      const cat = categories.find(c => c.name.toLowerCase().includes('tvm') || c.name.toLowerCase().includes('vending'));
      if (cat) guessCat = cat.id;
    }
  }

  if (guessCat) {
    const targetCat = categories.find(c => c.id === guessCat);
    if (targetCat && (!targetCat.items || targetCat.items.length === 0)) {
      guessItem = 'direct';
    } else if (targetCat && targetCat.items && targetCat.items.length > 0) {
      let bestScore = 0;
      
      targetCat.items.forEach(sub => {
        const subName = sub.name.toLowerCase();
        let score = 0;
        
        const normApiName = cleanHeaderLower
          .replace(/sepededa/g, 'sepeda')
          .replace(/gol(?:ongan)?\.?\s*iii\b/g, 'gol 3')
          .replace(/gol(?:ongan)?\.?\s*ii\b/g, 'gol 2')
          .replace(/gol(?:ongan)?\.?\s*i\b/g, 'gol 1')
          .replace(/gol(?:ongan)?\.?\s*3\b/g, 'gol 3')
          .replace(/gol(?:ongan)?\.?\s*2\b/g, 'gol 2')
          .replace(/gol(?:ongan)?\.?\s*1\b/g, 'gol 1');
          
        const normSubName = subName
          .replace(/sepededa/g, 'sepeda')
          .replace(/gol(?:ongan)?\.?\s*iii\b/g, 'gol 3')
          .replace(/gol(?:ongan)?\.?\s*ii\b/g, 'gol 2')
          .replace(/gol(?:ongan)?\.?\s*i\b/g, 'gol 1')
          .replace(/gol(?:ongan)?\.?\s*3\b/g, 'gol 3')
          .replace(/gol(?:ongan)?\.?\s*2\b/g, 'gol 2')
          .replace(/gol(?:ongan)?\.?\s*1\b/g, 'gol 1');
        
        const isTSA = /taman\s*satwa|satwa\s*anak|\bchildren\b|\btsa\b/i.test(normApiName);
        const isSubTSA = /taman\s*satwa|satwa\s*anak|\bchildren\b|\btsa\b/i.test(normSubName);
        const isRombongan = /\brombongan\b|\bromb\b|reduksi\s*25%/i.test(normApiName);
        const isSubRombongan = /\brombongan\b|\bromb\b|reduksi\s*25%/i.test(normSubName);
        const isPrimata = /primata|schmutzer/i.test(normApiName);
        const isSubPrimata = /primata|schmutzer/i.test(normSubName);

        const isDewasa = /\bdewasa\b|\bdws\b/i.test(normApiName);
        const isSubDewasa = /\bdewasa\b|\bdws\b/i.test(normSubName);
        const isAnak = (/\banak\b|3-12/i.test(normApiName)) && !isTSA;
        const isSubAnak = (/\banak\b|3-12/i.test(normSubName)) && !isSubTSA;

        // 1. Kesesuaian Rombongan vs Reguler (prioritas mutlak agar Rombongan tidak pernah masuk ke Reguler dan sebaliknya)
        if (isRombongan) {
          if (isSubRombongan) score += 150;
          else score -= 150;
        } else {
          if (isSubRombongan) score -= 150;
        }

        // 2. Kesesuaian Taman Satwa Anak (TSA)
        if (isTSA) {
          if (isSubTSA) score += 50;
          else score -= 50;
        } else {
          if (isSubTSA) score -= 50;
        }

        // 3. Kesesuaian Dewasa vs Anak (beri penalti jika berlawanan agar Rombongan Anak tidak pernah masuk ke Rombongan Dewasa)
        if (isDewasa && !isAnak) {
          if (isSubDewasa) score += 30;
          if (isSubAnak) score -= 30;
        } else if (isAnak && !isDewasa) {
          if (isSubAnak) score += 30;
          if (isSubDewasa) score -= 30;
        } else {
          if (isDewasa && isSubDewasa) score += 10;
          if (isAnak && isSubAnak) score += 10;
        }

        // 4. Kesesuaian Pusat Primata Schmutzer vs Pintu Masuk / Area Lain
        if (isPrimata) {
           if (isSubPrimata) score += 40;
           else score -= 40;
           
           const liburRe = /\bwe\b|weekend|holiday|libur|besar|sabtu|minggu|tanggal\s*merah|cuti\s*bersama/i;
           const kerjaRe = /\bwd\b|weekday|biasa|hari\s*kerja|selasa|rabu|kamis|jumat|jum'at/i;

           const rawApiLibur = liburRe.test(normApiName);
           const rawApiWd = kerjaRe.test(normApiName);
           const isApiLibur = rawApiLibur && !rawApiWd;
           const isApiWd = rawApiWd && !rawApiLibur;

           const isSubLibur = liburRe.test(normSubName) && !kerjaRe.test(normSubName);
           const isSubWd = kerjaRe.test(normSubName) && !liburRe.test(normSubName);

           // Jika item memiliki Qty & Nominal eksplisit dari 3A (misal: Qty 6, Rp 36.000 -> Rp 6.000/tiket),
           // tentukan Hari Biasa vs Hari Besar dari harga satuan aktual tiket tersebut (mendukung pembelian H+ lintas hari).
           let isTargetLibur;
           if (resolvedQty > 0 && resolvedAmount > 0) {
             const unitRp = Math.round(resolvedAmount / resolvedQty);
             if (unitRp === 6000 || unitRp === 4500) {
               isTargetLibur = false;
             } else if (unitRp === 7500 || unitRp === 5625) {
               isTargetLibur = true;
             }
           }

           if (typeof isTargetLibur !== 'boolean') {
             isTargetLibur = isApiLibur
               ? true
               : isApiWd
               ? false
               : isHolidayOrWeekend(targetDate);
           }
           
           if (isTargetLibur && isSubLibur) score += 100;
           else if (!isTargetLibur && isSubWd) score += 100;
           else if (isTargetLibur && isSubWd) score -= 100;
           else if (!isTargetLibur && isSubLibur) score -= 100;
        } else {
           if (isSubPrimata) score -= 40;
        }

        const isApiMotor = /motor|roda\s*2/i.test(normApiName);
        const isSubMotor = /motor|roda\s*2/i.test(normSubName);
        const isApiSepeda = /sepeda/i.test(normApiName) && !isApiMotor;
        const isSubSepeda = /sepeda/i.test(normSubName) && !isSubMotor;
        if (isApiMotor) {
          if (isSubMotor) score += 40;
          else if (isSubSepeda) score -= 40;
        }
        if (isApiSepeda) {
          if (isSubSepeda) score += 40;
          else if (isSubMotor) score -= 40;
        }

        const isApiGol1 = /\bgol\s*1\b|bus\s*besar|truk\s*besar/i.test(normApiName);
        const isSubGol1 = /\bgol\s*1\b|bus\s*besar|truk\s*besar/i.test(normSubName);
        if (isApiGol1 && isSubGol1) score += 40;

        const isApiGol2 = /\bgol\s*2\b|bus\s*kecil|truk\s*kecil/i.test(normApiName);
        const isSubGol2 = /\bgol\s*2\b|bus\s*kecil|truk\s*kecil/i.test(normSubName);
        if (isApiGol2 && isSubGol2) score += 40;
        
        const isApiMobilOrGol3 = /\bgol\s*3\b|mobil|sedan|minibus/i.test(normApiName);
        const isSubMobilOrGol3 = /\bgol\s*3\b|mobil|sedan|minibus/i.test(normSubName);
        if (isApiMobilOrGol3 && isSubMobilOrGol3) score += 40;

        if (score > bestScore) {
          bestScore = score;
          guessItem = sub.id;
        }
      });
    }
  }

  return { mappedCat: guessCat, mappedItem: guessItem };
};

/**
 * Memproses data mentah rekon 3A menjadi baris-baris grup STSU
 */
export const process3aData = (rekonData, targetDate) => {
  const stsuNames3A = {
    "1": "Tiket Dewasa",
    "2": "Tiket Anak (Usia 3-12 tahun)",
    "3": "Rombongan Dewasa Reduksi 25%",
    "4": "Rombongan Anak Reduksi 25%",
    "5": "Kuda Tunggang",
    "6": "Unta Tunggang",
    "7": "Gajah Tunggang",
    "8": "Taman Satwa Anak",
    "8_2": "Taman Satwa Anak (Anak Usia 3-12 tahun)",
    "9": "Pusat Primata Dewasa (Hari Biasa)",
    "10": "Pusat Primata Anak (Hari Biasa)",
    "11": "Schmutzer Rombongan Dewasa (Hari Biasa)",
    "12": "Schmutzer Rombongan Anak (Hari Biasa)",
    "13": "Pusat Primata Dewasa (Weekend / Holiday)",
    "13_2": "Pusat Primata Dewasa (Weekend)",
    "14": "Pusat Primata Anak (Weekend / Holiday)",
    "14_2": "Pusat Primata Anak (Weekend)",
    "15": "Schmutzer Rombongan Anak (Weekend)",
    "16": "Schmutzer Rombongan Dewasa (Weekend)",
    "17": "Kendaraan Gol I",
    "18": "Kendaraan Gol II",
    "19": "Kendaraan Gol III / Mobil",
    "20": "Sepeda Motor",
    "21": "Sepeda"
  };

  const grouped3A = {};
  const fetchedData = [];
  
  // CEK TANGGAL KALENDER (TERMASUK SABTU, MINGGU, TANGGAL MERAH & CUTI BERSAMA)
  const isCalendarWeekend = isHolidayOrWeekend(targetDate);

  Object.keys(rekonData).forEach(channel => {
    const channelData = rekonData[channel];
    Object.keys(channelData).forEach(idx => {
      const itemData = channelData[idx];
      const nominal = Number(itemData.nominal) || 0;
      const qty = Number(itemData.qty) || 0;
      
      if (nominal > 0) {
        let apiRawName = itemData.nama || itemData.name || '';
        
        if (!apiRawName || /^item\s*\d+/i.test(apiRawName.trim())) {
          apiRawName = stsuNames3A[idx] || `Item ${idx}`;
        }
        
        let groupKey = `${channel}_${idx}`;
        let groupName = `[${channel}] ${apiRawName}`;
        
        const lowerName = apiRawName.toLowerCase();
        const idStr = String(idx);

        // IDENTIFIKASI VARIABEL
        const isPrimata = /schmutzer|primata/i.test(lowerName) || ['9', '10', '11', '12', '13', '13_2', '14', '14_2', '15', '16'].includes(idStr);
        const isRombongan = /romb/i.test(lowerName) || ['3', '4', '11', '12', '15', '16'].includes(idStr);
        const isTsa = /taman\s*satwa|\btsa\b/i.test(lowerName) || ['8', '8_2'].includes(idStr);
        const isPintuMasuk = /tiket masuk|pintu masuk/i.test(lowerName) || ['1', '2'].includes(idStr);
        
        const isDewasa = /dewasa/i.test(lowerName) || ['1', '3', '9', '11', '13', '13_2', '16'].includes(idStr);
        const isAnak = /anak/i.test(lowerName) || lowerName.includes('3-12') || ['2', '4', '10', '12', '14', '14_2', '15'].includes(idStr);

        const isMotor = /motor/i.test(lowerName) || ['20'].includes(idStr);
        const isMobil = /mobil|gol 3|gol iii/i.test(lowerName) || ['19'].includes(idStr);
        const isGol2 = /gol 2|gol ii\b/i.test(lowerName) && !isMobil || ['18'].includes(idStr);
        const isGol1 = /gol 1|gol i\b/i.test(lowerName) && !isMobil && !isGol2 || ['17'].includes(idStr);
        const isSepeda = /sepeda/i.test(lowerName) && !isMotor || ['21'].includes(idStr);

        // PENGELOMPOKAN PAKSA & PENGGABUNGAN AGRESIF (MERGE)
        if (isTsa) {
          groupKey = `${channel}_tsa_all`;
          groupName = `[${channel}] Taman Satwa Anak (Total)`;
        } 
        else if (isPrimata && !isRombongan) {
          const isExplicitHoliday = /holiday|libur|besar|tanggal\s*merah|cuti\s*bersama/i.test(lowerName);
          const isExplicitWeekend = /\bwe\b|weekend|sabtu|minggu/i.test(lowerName);
          const isExplicitWeekday = /\bwd\b|weekday|biasa|hari\s*kerja|selasa|rabu|kamis|jumat|jum'at/i.test(lowerName);
          const isIdWeekend = ['13', '13_2', '14', '14_2'].includes(idStr);
          const isIdWeekday = ['9', '10'].includes(idStr);
          const unitRp = qty > 0 && nominal > 0 ? Math.round(nominal / qty) : 0;

          let libur = false;
          if (unitRp === 6000) {
            libur = false;
          } else if (unitRp === 7500) {
            libur = true;
          } else if (isIdWeekday || (isExplicitWeekday && !isExplicitWeekend && !isExplicitHoliday)) {
            libur = false;
          } else if (isIdWeekend || isExplicitHoliday || isExplicitWeekend) {
            libur = true;
          } else {
            libur = isCalendarWeekend; 
          }

          if (libur) {
            groupKey = `${channel}_prm_we_${isDewasa ? 'dws' : 'ank'}`;
            groupName = `[${channel}] Pusat Primata ${isDewasa ? 'Dewasa' : 'Anak'} (Weekend / Hari Besar)`;
          } else {
            groupKey = `${channel}_prm_wd_${isDewasa ? 'dws' : 'ank'}`;
            groupName = `[${channel}] Pusat Primata ${isDewasa ? 'Dewasa' : 'Anak'} (Hari Biasa)`;
          }
        }
        else if (isPintuMasuk && !isRombongan) {
          groupKey = `${channel}_gate_${isDewasa ? 'dws' : 'ank'}`;
          groupName = `[${channel}] Tiket Masuk ${isDewasa ? 'Dewasa' : 'Anak'} (Total)`;
        }
        else if (isMotor) {
          groupKey = `${channel}_kend_motor`;
          groupName = `[${channel}] Kendaraan Motor (Total)`;
        } else if (isMobil) {
          groupKey = `${channel}_kend_mobil`;
          groupName = `[${channel}] Kendaraan Gol 3 / Mobil (Total)`;
        } else if (isGol2) {
          groupKey = `${channel}_kend_gol2`;
          groupName = `[${channel}] Kendaraan Gol 2 (Total)`;
        } else if (isGol1) {
          groupKey = `${channel}_kend_gol1`;
          groupName = `[${channel}] Kendaraan Gol 1 (Total)`;
        } else if (isSepeda) {
          groupKey = `${channel}_kend_sepeda`;
          groupName = `[${channel}] Kendaraan Sepeda (Total)`;
        }

        // SIMPAN & GABUNGKAN NOMINAL JIKA KUNCINYA SAMA
        if (!grouped3A[groupKey]) {
          grouped3A[groupKey] = { id: groupKey, nameAPI: groupName, amount: 0, qty: 0 };
        }
        grouped3A[groupKey].amount += nominal;
        grouped3A[groupKey].qty += qty;
      }
    });
  });

  Object.values(grouped3A).forEach(g => {
    fetchedData.push({
      id: g.id,
      nameAPI: g.nameAPI.includes('(Qty:') || g.qty === 0 ? g.nameAPI : `${g.nameAPI} (Qty: ${g.qty})`,
      amount: g.amount,
      qty: g.qty
    });
  });

  return fetchedData;
};

/**
 * Menghubungi API Server Bot 3A (Port 5000) atau Mock Demo
 */
export const fetchBot3aData = async (ipAddress, targetDate) => {
  const ip = (ipAddress || '').trim().toLowerCase();

  if (ip === 'demo') {
    await new Promise(r => setTimeout(r, 1200)); 
    const mockRawData = {
      "MERCHANT_PAGE": {
        "1": {"nama": "Tiket Dewasa - Holiday", "qty": 600, "nominal": 2400000},
        "1_2": {"nama": "Tiket Dewasa - Weekend", "qty": 626, "nominal": 2504000},
        "2": {"nama": "Tiket Anak (Usia 3-12 tahun)", "qty": 244, "nominal": 732000},
        "13": {"nama": "Pusat Primata Schmutzer (Dewasa) - Holiday", "qty": 121, "nominal": 907500},
        "13_2": {"nama": "Pusat Primata Schmutzer (Dewasa) - Weekend", "qty": 55, "nominal": 412500},
        "14": {"nama": "Pusat Primata Schmutzer (Anak Usia 3-12 tahun) - Holiday", "qty": 23, "nominal": 172500},
        "14_2": {"nama": "Pusat Primata Schmutzer (Anak Usia 3-12 tahun) - Weekend", "qty": 15, "nominal": 112500},
        "8": {"nama": "Taman Satwa Anak", "qty": 229, "nominal": 572500},
        "8_2": {"nama": "Taman Satwa Anak", "qty": 83, "nominal": 207500},
        "17": {"nama": "Kendaraan Gol I", "qty": 4, "nominal": 60000},
        "18": {"nama": "Kendaraan Gol II", "qty": 1, "nominal": 12500},
        "19": {"nama": "Kendaraan Gol III", "qty": 118, "nominal": 708000},
        "20": {"nama": "Sepeda Motor", "qty": 201, "nominal": 603000},
        "21": {"nama": "Sepeda", "qty": 3, "nominal": 3000}
      }
    };
    const mockChannelSummaries = {
      GATE: { channelName: 'NEW GATE', transactionQty: 1326, totalTiket: 1326, totalNominal: 5142000 },
      TVM: { channelName: 'TICKET VENDING MACHINE', transactionQty: 249, totalTiket: 823, totalNominal: 3054500 },
      MERCHANT_PAGE: { channelName: 'TIKET ONLINE', transactionQty: 342, totalTiket: 1874, totalNominal: 7528500 }
    };
    return { fetchedData: process3aData(mockRawData, targetDate), diskonData: [], channelSummaries: mockChannelSummaries };
  }

  const baseUrl = ip.startsWith('http') ? ip : `http://${ip}:5000`;
  const endpoint = `${baseUrl}/api/tarik_rekon_3a?tanggal=${targetDate}`;
  const res = await fetch(endpoint);
  if (!res.ok) throw new Error(`HTTP Error ${res.status}`);
  const responseJson = await res.json();
  if (responseJson.status !== 'success') throw new Error(responseJson.message);
  
  if (responseJson.rekon_data) {
    const rawSummaries = responseJson.channel_summaries || responseJson.summary || null;
    let channelSummaries = null;
    if (rawSummaries && typeof rawSummaries === 'object') {
      channelSummaries = {};
      Object.keys(rawSummaries).forEach(chKey => {
        const s = rawSummaries[chKey];
        if (s && typeof s === 'object') {
          channelSummaries[chKey] = {
            channelName: s.channelName || chKey,
            transactionQty: Number(s.transactionQty) || 0,
            totalTiket: Number(s.totalTiket) || 0,
            totalNominal: Number(s.totalNominal) || 0,
            ...(Array.isArray(s.ticketRows) ? { ticketRows: s.ticketRows } : {})
          };
        }
      });
    }
    return { fetchedData: process3aData(responseJson.rekon_data, targetDate), diskonData: [], channelSummaries };
  }
  return { fetchedData: [], diskonData: [], channelSummaries: null };
};

/**
 * Menghubungi API Server Bot IWM (Port 5001) atau Mock Demo
 */
export const fetchBotIwmData = async (ipAddress, targetDate) => {
  const ip = (ipAddress || '').trim().toLowerCase();
  let diskonData = [];
  let fetchedData = [];

  if (ip === 'demo') {
    await new Promise(r => setTimeout(r, 1200)); 
    diskonData = [
      {
        no: 1, lokasi: 'Pusat Primata', pos: 'POS 2 Utama', kode_rombongan: '2026111203',
        nama_rombongan: 'Yayasan Al Anshaar Al Islami', tgl_kunjungan: '12-Nov-2026',
        terdaftar_anak: 91, terdaftar_dewasa: 0, masuk_anak: 90, masuk_dewasa: 0, pendapatan_rp: 405000
      },
      {
        no: 2, lokasi: 'Pintu Utara 3', pos: 'POS 1 Utama', kode_rombongan: '2026110602',
        nama_rombongan: 'SDIT Darul Abidin', tgl_kunjungan: '11-Nov-2026',
        terdaftar_anak: 100, terdaftar_dewasa: 0, masuk_anak: 176, masuk_dewasa: 0, pendapatan_rp: 396000
      },
      {
        no: 3, lokasi: 'Pintu Utara 3', pos: 'POS 1 Utama', kode_rombongan: '2026111104',
        nama_rombongan: 'SMP AL Hikam', tgl_kunjungan: '11-Nov-2026',
        terdaftar_anak: 0, terdaftar_dewasa: 67, masuk_anak: 0, masuk_dewasa: 67, pendapatan_rp: 201000
      },
      {
        no: 4, lokasi: 'Pintu Utara 3', pos: 'POS 1 Utama', kode_rombongan: '2026111103',
        nama_rombongan: 'SMK Nusa Bangsa', tgl_kunjungan: '11-Nov-2026',
        terdaftar_anak: 0, terdaftar_dewasa: 61, masuk_anak: 0, masuk_dewasa: 61, pendapatan_rp: 183000
      },
      {
        no: 5, lokasi: 'Pusat Primata', pos: 'POS 2 Utama', kode_rombongan: '2026110602',
        nama_rombongan: 'SDIT Darul Abidin (Primata)', tgl_kunjungan: '11-Nov-2026',
        terdaftar_anak: 100, terdaftar_dewasa: 0, masuk_anak: 176, masuk_dewasa: 0, pendapatan_rp: 792000
      }
    ];
    fetchedData = [
      { id: 'i1', nameAPI: '[IWM] Pusat Primata - Dewasa (Reguler) (Hari Biasa)', amount: 582000 },
      { id: 'i2', nameAPI: '[IWM] Pusat Primata - Anak (Reguler) (Hari Biasa)', amount: 24000 },
      { id: 'i3', nameAPI: '[IWM] Pintu Masuk - Dewasa (Reguler)', amount: 2528000 },
      { id: 'i4', nameAPI: '[IWM] Kendaraan Gol III', amount: 35000 }, 
      { id: 'i5', nameAPI: '[IWM] Kendaraan - Sepeda', amount: 15000 },
      { id: 'i6_ank', nameAPI: '[IWM] Rombongan Anak - SDIT Darul Abidin', amount: 396000, itemNote: 'SDIT Darul Abidin' },
      { id: 'i7_dws', nameAPI: '[IWM] Rombongan Dewasa - SMP AL Hikam', amount: 201000, itemNote: 'SMP AL Hikam' }
    ];
    const mockSettlement = {
      status: 'Total Transaksi Approve',
      jumlah_transaksi: 1280,
      pengunjung_anak: 3131,
      pengunjung_dewasa: 3972,
      jumlah_kendaraan: 771,
      nominal: 29444500
    };
    return { fetchedData, diskonData, settlement: mockSettlement };
  }

  const baseUrl = ip.startsWith('http') ? ip : `http://${ip}:5001`;
  const endpoint = `${baseUrl}/api/tarik_rekon_iwm?tanggal=${targetDate}`;
  const res = await fetch(endpoint);
  if (!res.ok) throw new Error(`HTTP Error ${res.status}`);
  const responseJson = await res.json();
  if (responseJson.status !== 'success') throw new Error(responseJson.message);
  
  const iData = responseJson.data;
  diskonData = iData.laporan_diskon || [];
  const settlement = iData.settlement || null;
  // Rincian asli Rekap Pendapatan Perlokasi IWM (untuk bukti cetak format DATA PENGUNJUNG Old Gate)
  const perlokasi = Array.isArray(iData.rekap_perlokasi) ? iData.rekap_perlokasi : [];
  
  let deductAlAnak = 0;
  let deductAlDewasa = 0;
  let deductPrmAnak = 0;
  let deductPrmDewasa = 0;
  
  diskonData.forEach(d => {
    const anak = Number(d.masuk_anak) || 0;
    const dewasa = Number(d.masuk_dewasa) || 0;
    const totalRp = Number(d.pendapatan_rp) || 0;
    
    const isPrimata = /primata|schmutzer/i.test(d.lokasi || '') || /primata|schmutzer/i.test(d.nama_rombongan || '');
    
    let calcAnak = 0;
    let calcDewasa = 0;

    if (anak > 0 && dewasa === 0) {
       calcAnak = totalRp;
       if (isPrimata) deductPrmAnak += totalRp; else deductAlAnak += totalRp;
    } else if (dewasa > 0 && anak === 0) {
       calcDewasa = totalRp;
       if (isPrimata) deductPrmDewasa += totalRp; else deductAlDewasa += totalRp;
    } else if (anak > 0 && dewasa > 0) {
       const porsiAnak = isPrimata ? anak * 1 : anak * 2250;
       const porsiDewasa = isPrimata ? dewasa * 1 : dewasa * 3000;
       const totalPorsi = porsiAnak + porsiDewasa;
       if (totalPorsi > 0) {
         calcAnak = Math.round((porsiAnak / totalPorsi) * totalRp);
         calcDewasa = totalRp - calcAnak; 
         if (isPrimata) {
             deductPrmAnak += calcAnak;
             deductPrmDewasa += calcDewasa;
         } else {
             deductAlAnak += calcAnak;
             deductAlDewasa += calcDewasa;
         }
       }
    }
    
    d._calcAnak = calcAnak;
    d._calcDewasa = calcDewasa;
    d._isPrimata = isPrimata;
  });

  // Pemulihan otomatis Rombongan Pintu Masuk yang belum terpisah dari Rekap Pendapatan Perlokasi (area_lainnya):
  // Apabila sebuah rombongan tercatat di Pusat Primata (misal SDN Pabuaran 03: 113 anak @ Rp 4.500 = Rp 508.500),
  // namun baris Pintu Masuk-nya (113 anak @ Rp 2.250 = Rp 254.250) masih tergabung di dalam Pintu Masuk - Anak (Reguler)
  // sehingga menyebabkan sisa pembagian Rp 3.000 (contoh: Rp 1.247.250 - Rp 254.250 = Rp 993.000 = 331 org @ Rp 3.000),
  // pisahkan secara otomatis ke dalam baris Rombongan Pintu Masuk.
  if (iData.area_lainnya) {
    const rawAlAnak = Number(iData.area_lainnya.anak) || 0;
    const rawAlDewasa = Number(iData.area_lainnya.dewasa) || 0;
    let remAnak = rawAlAnak - deductAlAnak;
    let remDewasa = rawAlDewasa - deductAlDewasa;

    if ((remAnak > 0 && remAnak % 3000 !== 0) || (remDewasa > 0 && remDewasa % 4000 !== 0)) {
      const normKey = (row) => `${String(row.kode_rombongan || '').trim().toLowerCase()}|${String(row.nama_rombongan || '').trim().toLowerCase().replace(/\s*\(primata\)\s*/gi, '')}`;
      const gateKeys = new Set(diskonData.filter(r => !r._isPrimata).map(normKey));
      const primataOnlyRows = diskonData.filter(r => r._isPrimata && !gateKeys.has(normKey(r)));

      primataOnlyRows.forEach(prmRow => {
        const pAnak = Number(prmRow.masuk_anak) || 0;
        const pDewasa = Number(prmRow.masuk_dewasa) || 0;
        const gateAnakRp = pAnak * 2250;
        const gateDewasaRp = pDewasa * 3000;

        const matchAnak = pAnak > 0 && remAnak % 3000 !== 0 && remAnak >= gateAnakRp && ((remAnak - gateAnakRp) % 3000 === 0);
        const matchDewasa = pDewasa > 0 && remDewasa % 4000 !== 0 && remDewasa >= gateDewasaRp && ((remDewasa - gateDewasaRp) % 4000 === 0);

        if (matchAnak || matchDewasa) {
          const recAnakRp = matchAnak ? gateAnakRp : 0;
          const recDewasaRp = matchDewasa ? gateDewasaRp : 0;
          if (recAnakRp > 0) {
            deductAlAnak += recAnakRp;
            remAnak -= recAnakRp;
          }
          if (recDewasaRp > 0) {
            deductAlDewasa += recDewasaRp;
            remDewasa -= recDewasaRp;
          }
          diskonData.push({
            ...prmRow,
            no: String(diskonData.length + 1),
            lokasi: 'Pintu Masuk',
            pos: 'POS 1 Utama',
            masuk_anak: matchAnak ? pAnak : 0,
            masuk_dewasa: matchDewasa ? pDewasa : 0,
            pendapatan_rp: recAnakRp + recDewasaRp,
            _calcAnak: recAnakRp,
            _calcDewasa: recDewasaRp,
            _isPrimata: false,
            _recoveredGateFromPrimata: true
          });
        }
      });
    }
  }

  if (iData.pusat_primata) {
    const netPrmDewasa = Math.max(0, (iData.pusat_primata.dewasa || 0) - deductPrmDewasa);
    const netPrmAnak = Math.max(0, (iData.pusat_primata.anak || 0) - deductPrmAnak);
    if (netPrmDewasa > 0) fetchedData.push({ id: 'prm_dws', nameAPI: `[IWM] Pusat Primata - Dewasa (Reguler)${getPrimataLabel(netPrmDewasa, targetDate)}`, amount: netPrmDewasa });
    if (netPrmAnak > 0) fetchedData.push({ id: 'prm_ank', nameAPI: `[IWM] Pusat Primata - Anak (Reguler)${getPrimataLabel(netPrmAnak, targetDate)}`, amount: netPrmAnak });
  }
  
  if (iData.children_zoo && iData.children_zoo.total > 0) {
    fetchedData.push({ id: 'cz_tot', nameAPI: '[IWM] Children Zoo (Total)', amount: iData.children_zoo.total });
  }

  if (iData.area_lainnya) {
    const al = iData.area_lainnya;
    const netDewasa = Math.max(0, (al.dewasa || 0) - deductAlDewasa);
    const netAnak = Math.max(0, (al.anak || 0) - deductAlAnak);

    if (netDewasa > 0) fetchedData.push({ id: 'al_dws', nameAPI: '[IWM] Pintu Masuk - Dewasa (Reguler)', amount: netDewasa });
    if (netAnak > 0) fetchedData.push({ id: 'al_ank', nameAPI: '[IWM] Pintu Masuk - Anak (Reguler)', amount: netAnak });
    if (al.gol_i > 0) fetchedData.push({ id: 'al_g1', nameAPI: '[IWM] Kendaraan Gol I', amount: al.gol_i });
    if (al.gol_ii > 0) fetchedData.push({ id: 'al_g2', nameAPI: '[IWM] Kendaraan Gol II', amount: al.gol_ii });
    if (al.gol_iii > 0) fetchedData.push({ id: 'al_g3', nameAPI: '[IWM] Kendaraan Gol III', amount: al.gol_iii });
    if (al.motor > 0) fetchedData.push({ id: 'al_mtr', nameAPI: '[IWM] Kendaraan - Motor', amount: al.motor });
    if (al.sepeda > 0) fetchedData.push({ id: 'al_spd', nameAPI: '[IWM] Kendaraan - Sepeda', amount: al.sepeda });
  }
  
  diskonData.forEach((d, idx) => {
    const isPrm = d._isPrimata;
    const rombName = d.nama_rombongan || d.lokasi || `Rombongan ${idx + 1}`;
    const prmLabel = isPrm ? ' (Primata)' : '';
    const finalNote = isPrm ? `${rombName} (Pusat Primata)` : rombName;
    
    if (d._calcDewasa > 0) {
      fetchedData.push({ 
        id: `iwm_romb_dws_${idx}`, 
        nameAPI: `[IWM] Rombongan Dewasa - ${rombName}${prmLabel}`, 
        amount: Math.abs(d._calcDewasa),
        itemNote: finalNote
      });
    }
    if (d._calcAnak > 0) {
      fetchedData.push({ 
        id: `iwm_romb_ank_${idx}`, 
        nameAPI: `[IWM] Rombongan Anak - ${rombName}${prmLabel}`, 
        amount: Math.abs(d._calcAnak),
        itemNote: finalNote
      });
    }
  });

  return { fetchedData, diskonData, settlement, perlokasi };
};
