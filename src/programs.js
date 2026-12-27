// Ready programs for the processor. Third entry: only for these chips.
import { word, loaded, lang } from './lang.js';
export const PROGRAMS = {
  lock: ['Ara ve kilitle', `// Isıtıcıyı tarar, en parlak noktayı bulur,
// sonra küçük adımlarla o noktada kalır.
// Adım, çizginin darlığına göre kendini ayarlar.
// Tepenin yanı uçurumsa (dar halka, güçlü ışık) kenarda durur.
let mode, u, d, end, n, best, bestU, dark;
let step = 0.002, last = 0;
let ust, dusme = 0, hedef, yon, geri, sure, dustu;  // uçurum için

function ara() {                  // baştan tara
  mode = 'ara'; u = 0; d = 0.02; end = 3.3;
  n = -6; best = 0; dark = 9;
  writeDAC(0);
}

function setup() { ara(); }

function loop() {
  const v = readADC();            // yükselteç çıkışı, volt
  if (n++ < 0) return;            // ısıtıcı otursun

  if (mode === 'ara') {
    if (v > best) { best = v; bestU = u; }
    if (v < dark) dark = v;
    u += d;
    if (u <= end) { writeDAC(u); return; }
    if (best - dark < 0.01) {     // ışıkla değişen bir şey yok
      print('algılayıcı ışığı görmüyor');
      ara();
      return;
    }
    n = -6;
    if (d > 0.002) {              // tepenin çevresini daha ince tara
      u = Math.max(0, bestU - 2 * d);
      end = Math.min(3.3, bestU + 2 * d);
      d /= 5; best = 0;
    } else {
      u = bestU; mode = 'kilit'; last = 0; step = 0.002; ust = 0;
      print('tepe', best, 'V, karanlık', dark, 'V, ısıtıcı', bestU, 'V');
    }
    writeDAC(u);
    return;
  }

  // Isıtıcı ısınsın diye ilk ölçüm atlanır, ikincisi kullanılır.
  if (n < 2) return;
  n = 0;

  const tepe = best - dark;
  if (mode === 'kenar') { kenar(v); return; }
  ust = Math.max(ust, v);          // kilitliyken görülen en çok ışık
  dusme = Math.max(0, dusme - 0.01);
  if (last - v > 0.35 * (ust - dark) && ++dusme > 1.5) {  // ikinci ani düşüş: burası uçurum
    mode = 'kenar'; yon = -Math.sign(step); geri = 0; sure = 0;
    hedef = dark + 0.95 * (last - dark); last = v; dustu = true;
    print('uçurum var, kenarda duruluyor:', hedef, 'V');
    kenar(v);
    return;
  }
  if (v - dark < 0.08 * tepe) {    // ışık kayboldu: yeniden ara
    print('ışık kayboldu, yeniden aranıyor');
    ara();
    return;
  }
  if (v < last) {                 // kötüye gidiyorsa geri dön
    step = -step;
    if (last - v > 0.02 * tepe) step *= 0.6;   // çizgi dar: adımı küçült
  } else step *= 1.1;             // iyiye gidiyorsa adımı büyüt
  const buyuk = Math.min(0.012, Math.max(0.001, Math.abs(step)));
  step = Math.sign(step) * buyuk;
  last = v;
  u = Math.min(3.3, Math.max(0, u + step));
  writeDAC(u);
}

// Uçurumun güvenli yanında, sabit bir ışık düzeyinde kalır.
function kenar(v) {
  const tam = hedef - dark;
  if (!dustu && (last - v > 0.25 * tam || v - dark < 0.4 * tam)) {   // ışık birden azaldı
    dustu = true; geri = 0;
    if (sure > 10) hedef -= 0.03 * tam;     // uçuruma fazla yakınmış
  } else if (dustu && (v - last > 0.35 * (hedef - last) || hedef - v < 0.1 * tam)) {
    dustu = false; sure = 0;                // ışık geri geldi
  }
  last = v;
  if (dustu) {                    // güvenli yana çekil
    geri += 0.004; u += yon * 0.004;
    if (geri > 0.15) { print('ışık kayboldu, yeniden aranıyor'); dusme = 0; ara(); return; }
  } else {                        // az ışık: tepeye yaklaş, çok ışık: uzaklaş
    sure++;
    u += yon * Math.max(-0.002, Math.min(0.002, 0.02 * (v - hedef) / tam));
  }
  u = Math.min(3.3, Math.max(0, u));
  writeDAC(u);
}
`, 'ring mzi'],
  fixed: ['Sabit gerilim (kilit yok)', `// Isıtıcıya hep aynı gerilimi verir.
// Ortam sıcaklığını değiştirin: ışık kaybolur, program bunu düzeltmez.
function setup() {
  writeDAC(1.92);
}

function loop() {
}
`, 'ring'],
  swap: ['Işığı iki çıkış arasında çevir', `// Önce ısıtıcıyı tarar, en parlak ve en sönük gerilimi bulur.
// Sonra ışığı bir algılayıcıya, bir öteki çıkışa yollar.
let mode = 'ara', u = 0, n = 0;
let best = 0, bestU = 0, dark = 9, darkU = 0;

function loop() {
  const v = readADC();            // yükselteç çıkışı, volt

  if (mode === 'ara') {
    if (v > best) { best = v; bestU = u; }
    if (v < dark) { dark = v; darkU = u; }
    u += 0.02;
    if (u > 3.3) {
      if (best - dark < 0.01) {
        print('algılayıcı ışığı görmüyor');
        u = 0; best = 0; dark = 9;
      } else {
        mode = 'çevir';
        print('parlak', bestU, 'V, sönük', darkU, 'V');
      }
    }
    writeDAC(u);
    return;
  }

  // 100 adımda bir yön değiştir
  const on = Math.floor(n / 100) % 2 === 0;
  writeDAC(on ? bestU : darkU);
  n++;
}
`, 'mzi'],
  half: ['Sinyali yarıda tut', `// Sinyali en parlak ile en sönük arasındaki bir düzeyde tutar.
// Ortamı ısıtın: ısıtıcının gerilimi değişir, sinyal yerinde kalır.
const LEVEL = 0.5;                // 0 = en sönük, 1 = en parlak
let mode = 'ara', u = 0, n = 0;
let best = 0, bestU = 0, dark = 9, darkU = 0;

function loop() {
  const v = readADC();            // yükselteç çıkışı, volt

  if (mode === 'ara') {
    if (v > best) { best = v; bestU = u; }
    if (v < dark) { dark = v; darkU = u; }
    u += 0.02;
    if (u > 3.3) {
      if (best - dark < 0.01) {
        print('algılayıcı ışığı görmüyor');
        u = 0; best = 0; dark = 9;
      } else {
        mode = 'tut'; n = -6;
        u = (bestU + darkU) / 2;  // ikisinin ortasından başla
        print('hedef', dark + LEVEL * (best - dark), 'V');
      }
    }
    writeDAC(u);
    return;
  }

  // Isıtıcı ve algılayıcı yetişsin diye iki adımda bir düzelt.
  n++;
  if (n < 2) return;
  n = 0;

  const x = (v - dark) / (best - dark);       // 0 ile 1 arası
  u += 0.15 * (bestU - darkU) * (LEVEL - x);  // farkla orantılı düzelt
  u = Math.min(3.3, Math.max(0, u));
  writeDAC(u);
}
`, 'mzi'],
  fixedm: ['Sabit gerilim (denetim yok)', `// Isıtıcıya hep aynı gerilimi verir: ışık yarı yarıya bölünür.
// Ortam sıcaklığını değiştirin: bölünme kayar, program düzeltmez.
function setup() {
  writeDAC(2.23);
}

function loop() {
}
`, 'mzi'],
  pick: ['Seçilen çıkışa yolla ve tut', `// Üstteki düğmelerle çıkış seçin. Ortamı ısıtın: ışık yerinde kalır.
// Isıtıcı 0: üst çift mi, alt çift mi.  1: çıkış 0 / 1.  2: çıkış 2 / 3.
let part = 0, u = 0, n = 0, best = [0, 0], low = 9;
const V = [[0, 0], [0, 0], [0, 0]];   // her ısıtıcının iki gerilimi

// Isıtıcıları sırayla tarar; bitince true verir.
function tara() {
  if (n++ < 8) return false;          // ısıtıcı ve algılayıcı yetişsin
  const a = [readADC(0), readADC(1), readADC(2), readADC(3)];
  const x = part === 0 ? [a[0] + a[1], a[2] + a[3]]
          : part === 1 ? [a[0], a[1]] : [a[2], a[3]];
  for (const i of [0, 1]) {
    if (x[i] > best[i]) { best[i] = x[i]; V[part][i] = u; }
    if (x[i] < low) low = x[i];
  }
  u += 0.02;
  if (u <= 3.3) { writeDAC(part, u); return false; }

  if (Math.max(...best) - low < 0.01) {
    print('algılayıcılar ışığı görmüyor'); part = 0;
  } else {
    print('ısıtıcı', part, ':', V[part][0], 'V /', V[part][1], 'V');
    part++;
  }
  u = 0; n = 0; best = [0, 0]; low = 9;
  if (part > 0) writeDAC(part - 1, V[part - 1][0]);
  if (part < 3) writeDAC(part, 0);
  if (part === 1) writeDAC(0, V[0][0]);   // ışığı üst çifte ver
  if (part === 2) writeDAC(0, V[0][1]);   // ışığı alt çifte ver
  return part === 3;
}

// Işığı t numaralı çıkışa yollar.
function yolla(t) {
  const alt = t > 1 ? 1 : 0;
  writeDAC(0, V[0][alt]);
  writeDAC(1 + alt, V[1 + alt][t % 2]);
}
let ready = false, t = -1, h = 0, last = 0, dir = [0.012, 0.012];

function loop() {
  if (!ready) { ready = tara(); return; }

  if (readInput() !== t) {            // yeni çıkış seçildi
    t = readInput(); yolla(t); n = -8; last = 0;
    print('çıkış', t);
    return;
  }

  // Yoldaki iki ısıtıcıyı sırayla küçük adımlarla düzelt.
  n++;
  if (n < 3) return;
  n = 0;
  const v = readADC(t), alt = t > 1 ? 1 : 0;
  if (v < last) dir[h] = -dir[h];     // son adım kötüyse geri dön
  last = v;
  h = 1 - h;
  const k = h ? 1 + alt : 0, i = h ? t % 2 : alt;
  V[k][i] = Math.min(3.3, Math.max(0, V[k][i] + dir[h]));
  writeDAC(k, V[k][i]);
}
`, 'tree'],
  tour: ['Dört çıkışı sırayla gez', `// Işığı çıkış 0, 1, 2, 3 sırasıyla yollar.
// Isıtıcı 0: üst çift mi, alt çift mi.  1: çıkış 0 / 1.  2: çıkış 2 / 3.
let part = 0, u = 0, n = 0, best = [0, 0], low = 9;
const V = [[0, 0], [0, 0], [0, 0]];   // her ısıtıcının iki gerilimi

// Isıtıcıları sırayla tarar; bitince true verir.
function tara() {
  if (n++ < 8) return false;          // ısıtıcı ve algılayıcı yetişsin
  const a = [readADC(0), readADC(1), readADC(2), readADC(3)];
  const x = part === 0 ? [a[0] + a[1], a[2] + a[3]]
          : part === 1 ? [a[0], a[1]] : [a[2], a[3]];
  for (const i of [0, 1]) {
    if (x[i] > best[i]) { best[i] = x[i]; V[part][i] = u; }
    if (x[i] < low) low = x[i];
  }
  u += 0.02;
  if (u <= 3.3) { writeDAC(part, u); return false; }

  if (Math.max(...best) - low < 0.01) {
    print('algılayıcılar ışığı görmüyor'); part = 0;
  } else {
    print('ısıtıcı', part, ':', V[part][0], 'V /', V[part][1], 'V');
    part++;
  }
  u = 0; n = 0; best = [0, 0]; low = 9;
  if (part > 0) writeDAC(part - 1, V[part - 1][0]);
  if (part < 3) writeDAC(part, 0);
  if (part === 1) writeDAC(0, V[0][0]);   // ışığı üst çifte ver
  if (part === 2) writeDAC(0, V[0][1]);   // ışığı alt çifte ver
  return part === 3;
}

// Işığı t numaralı çıkışa yollar.
function yolla(t) {
  const alt = t > 1 ? 1 : 0;
  writeDAC(0, V[0][alt]);
  writeDAC(1 + alt, V[1 + alt][t % 2]);
}
let ready = false, t = 0;

function loop() {
  if (!ready) { ready = tara(); return; }
  if (n % 100 === 0) {                // 100 adımda bir sonraki çıkış
    yolla(t);
    t = (t + 1) % 4;
  }
  n++;
}
`, 'tree'],
  emptyt: ['Boş program', `// readADC(k)      k numaralı çıkışın yükselteci, 0 - 3,3 V (k = 0, 1, 2, 3)
// writeDAC(k, v)  k numaralı ısıtıcının gerilimi, 0 - 3,3 V (k = 0, 1, 2)
// readInput()     üstte seçilen çıkış, 0 - 3
// print(...)      aşağıya yazar
// micros()        geçen süre, mikrosaniye
// loop() her denetim adımında bir kez çalışır.
function loop() {
  const v = readADC(0);
  writeDAC(0, 1.0);
}
`, 'tree'],
  empty: ['Boş program', `// readADC()   yükselteç çıkışını okur, 0 - 3,3 V
// writeDAC(v) ısıtıcının gerilimini verir, 0 - 3,3 V
// print(...)  aşağıya yazar
// micros()    geçen süre, mikrosaniye
// loop() her denetim adımında bir kez çalışır.
function loop() {
  const v = readADC();
  writeDAC(1.0);
}
`, 'ring mzi'],
  colours: ['Üç rengi bul ve kilitle', `// Halkalar sırayla renk arar, bulduğunun üstünde kalır.
// Üretim halkaları kaydırdığı için gerilimler her çipte başkadır.
// Güçlü ışıkta tepenin sıcak yanı uçurumdur: oraya düşen halka
// soğuk yana çekilir ve tepeye yeniden tırmanır.
let esik = 0.01;                  // bundan küçük tepe renk sayılmaz, volt

// Bir halkanın kilidi. k: halkanın numarası (algılayıcı ve ısıtıcı aynı).
function halka(k) {
  let mode = 'bekle', u = 0, d, end, n, best, bestU, dark, step, last, az = 0;

  function ara() {                // baştan tara
    mode = 'ara'; u = 0; d = 0.02; end = 3.3;
    n = -6; best = 0; dark = 9;
    writeDAC(k, 0);
  }

  function adim() {
    const v = readADC(k);         // yükselteç çıkışı, volt
    if (mode === 'bekle' || n++ < 0) return;   // sırası gelmedi veya ısıtıcı oturuyor

    if (mode === 'ara') {
      if (v > best) { best = v; bestU = u; }
      if (v < dark) dark = v;
      u += d;
      const isikVar = best - dark > (k === 0 ? 0.01 : esik);
      if (isikVar && bestU === 0 && v < best) best = v;   // yamaçtan başladı: tepe değil
      // İlk tepeyi al: sinyal yarıya inince dur.
      // Önceki halkalar kendi renklerini kılavuzdan çoktan aldı.
      const gecti = isikVar && v - dark < 0.5 * (best - dark);
      if (u <= end && !(d > 0.002 && gecti)) { writeDAC(k, u); return; }
      if (!isikVar) {
        print('halka', k, 'renk bulamadı: ısıtıcı yetişmiyor');
        ara();
        return;
      }
      n = -6;
      if (d > 0.002) {            // tepenin çevresini daha ince tara
        u = Math.max(0, bestU - 2 * d);
        end = Math.min(3.3, bestU + 2 * d);
        d /= 5; best = 0;
      } else {
        u = bestU; mode = 'kilit'; last = 0; step = 0.002; az = 0;
        if (k === 0) esik = 0.3 * (best - dark);  // artık ışığı renk sanma
        print('halka', k, 'kilitli:', best, 'V, ısıtıcı', bestU, 'V');
      }
      writeDAC(k, u);
      return;
    }

    // Isıtıcı ısınsın diye ilk ölçüm atlanır, ikincisi kullanılır.
    if (n < 2) return;
    n = 0;
    const tepe = best - dark;
    if (v - dark < 0.08 * tepe) { // ışık kayboldu: yeniden ara
      print('halka', k, 'rengini kaybetti');
      mode = 'kayip';
      return;
    }
    az = v - dark < 0.8 * tepe ? az + 1 : 0;
    if (az > 25) {                // ışık uzun süredir az: uçurumun yanlış yanı
      print('halka', k, 'uçurumdan çekiliyor');
      u = Math.sqrt(Math.max(0, u * u - 0.2));   // 0,08 nm soğuk yana
      best = dark + 0.9 * tepe;   // ışık gerçekten azaldıysa ona alış
      n = -6; az = 0; last = 0; step = 0.002;
      writeDAC(k, u);
      return;
    }
    if (v < last) {               // kötüye gidiyorsa geri dön
      step = -step;
      if (last - v > 0.02 * tepe) step *= 0.6;
    } else step *= 1.1;           // iyiye gidiyorsa adımı büyüt
    const buyuk = Math.min(0.012, Math.max(0.001, Math.abs(step)));
    step = Math.sign(step) * buyuk;
    last = v;
    u = Math.min(3.3, Math.max(0, u + step));
    writeDAC(k, u);
  }

  // Rengin 0,8 nm yanına çekil (iki rengin ortası) veya geri dön.
  function cekil() {
    if (mode !== 'kilit') return;
    const yan = Math.sqrt(u * u + (u < 2.9 ? 2.07 : -2.07));
    mode = 'bekle';
    writeDAC(k, yan);
  }
  function don() {
    if (mode !== 'bekle') return;
    mode = 'kilit'; n = -6; last = 0; step = 0.002; az = 0;
    writeDAC(k, u);
  }

  // Sırasını beklesin: ısıtıcısı kapalı, renk aramıyor.
  function bekle() { mode = 'bekle'; writeDAC(k, 0); }

  return { ara, adim, cekil, don, bekle, dur: () => mode };
}

const halkalar = [halka(0), halka(1), halka(2)];

// Halkalar kılavuzdaki sırayla arar. Biri rengini kaybederse
// o ve sonrakiler yeniden arar; böylece renkler karışmaz.
function sirala() {
  for (const h of halkalar) h.adim();
  const kayip = halkalar.findIndex(h => h.dur() === 'kayip');
  if (kayip >= 0) baslat(kayip);
  if (sira < 2 && halkalar[sira].dur() === 'kilit') halkalar[++sira].ara();
}

let sira;                         // şu an arayan halka
function baslat(k) {
  sira = k;
  halkalar[k].ara();
}

function setup() { baslat(0); }
function loop() { sirala(); }
`, 'row'],
  one: ['Seçilen rengi al, ötekileri geçir', `// Önce üç halkanın rengini bulur. Sonra yalnızca üstteki
// düğmeyle seçilen halka rengini alır; ötekiler yana çekilir
// ve renkleri kılavuzun sonuna geçer.
let esik = 0.01;                  // bundan küçük tepe renk sayılmaz, volt

// Bir halkanın kilidi. k: halkanın numarası (algılayıcı ve ısıtıcı aynı).
function halka(k) {
  let mode = 'bekle', u = 0, d, end, n, best, bestU, dark, step, last, az = 0;

  function ara() {                // baştan tara
    if (k === 0) esik = 0.01;
    mode = 'ara'; u = 0; d = 0.02; end = 3.3;
    n = -6; best = 0; dark = 9;
    writeDAC(k, 0);
  }

  function adim() {
    const v = readADC(k);         // yükselteç çıkışı, volt
    if (mode === 'bekle' || n++ < 0) return;   // sırası gelmedi veya ısıtıcı oturuyor

    if (mode === 'ara') {
      if (v > best) { best = v; bestU = u; }
      if (v < dark) dark = v;
      u += d;
      const isikVar = best - dark > esik;
      if (isikVar && bestU === 0 && v < best) best = v;   // yamaçtan başladı: tepe değil
      // İlk tepeyi al: sinyal yarıya inince dur.
      // Önceki halkalar kendi renklerini kılavuzdan çoktan aldı.
      const gecti = isikVar && v - dark < 0.5 * (best - dark);
      if (u <= end && !(d > 0.002 && gecti)) { writeDAC(k, u); return; }
      if (!isikVar) {
        print('halka', k, 'renk bulamadı: ısıtıcı yetişmiyor');
        ara();
        return;
      }
      n = -6;
      if (d > 0.002) {            // tepenin çevresini daha ince tara
        u = Math.max(0, bestU - 2 * d);
        end = Math.min(3.3, bestU + 2 * d);
        d /= 5; best = 0;
      } else {
        u = bestU; mode = 'kilit'; last = 0; step = 0.002; az = 0;
        if (k === 0) esik = 0.3 * (best - dark);  // artık ışığı renk sanma
        print('halka', k, 'kilitli:', best, 'V, ısıtıcı', bestU, 'V');
      }
      writeDAC(k, u);
      return;
    }

    // Isıtıcı ısınsın diye ilk ölçüm atlanır, ikincisi kullanılır.
    if (n < 2) return;
    n = 0;
    const tepe = best - dark;
    if (v - dark < 0.08 * tepe) { // ışık kayboldu: yeniden ara
      print('halka', k, 'rengini kaybetti');
      mode = 'kayip';
      return;
    }
    az = v - dark < 0.8 * tepe ? az + 1 : 0;
    if (az > 25) {                // ışık uzun süredir az: uçurumun yanlış yanı
      print('halka', k, 'uçurumdan çekiliyor');
      u = Math.sqrt(Math.max(0, u * u - 0.2));   // 0,08 nm soğuk yana
      best = dark + 0.9 * tepe;   // ışık gerçekten azaldıysa ona alış
      n = -6; az = 0; last = 0; step = 0.002;
      writeDAC(k, u);
      return;
    }
    if (v < last) {               // kötüye gidiyorsa geri dön
      step = -step;
      if (last - v > 0.02 * tepe) step *= 0.6;
    } else step *= 1.1;           // iyiye gidiyorsa adımı büyüt
    const buyuk = Math.min(0.012, Math.max(0.001, Math.abs(step)));
    step = Math.sign(step) * buyuk;
    last = v;
    u = Math.min(3.3, Math.max(0, u + step));
    writeDAC(k, u);
  }

  // Rengin 0,8 nm yanına çekil (iki rengin ortası) veya geri dön.
  function cekil() {
    if (mode !== 'kilit') return;
    const yan = Math.sqrt(u * u + (u < 2.9 ? 2.07 : -2.07));
    mode = 'bekle';
    writeDAC(k, yan);
  }
  function don() {
    if (mode !== 'bekle') return;
    mode = 'kilit'; n = -6; last = 0; step = 0.002; az = 0;
    writeDAC(k, u);
  }

  // Sırasını beklesin: ısıtıcısı kapalı, renk aramıyor.
  function bekle() { mode = 'bekle'; writeDAC(k, 0); }

  return { ara, adim, cekil, don, bekle, dur: () => mode };
}

const halkalar = [halka(0), halka(1), halka(2)];

// Halkalar kılavuzdaki sırayla arar. Biri rengini kaybederse
// o ve sonrakiler yeniden arar; böylece renkler karışmaz.
function sirala() {
  for (const h of halkalar) h.adim();
  const kayip = halkalar.findIndex(h => h.dur() === 'kayip');
  if (kayip >= 0) baslat(kayip);
  if (sira < 2 && halkalar[sira].dur() === 'kilit') halkalar[++sira].ara();
}

let sira, hazir = false, secili = -1;
function baslat() {               // burada hep baştan aranır
  sira = 0; hazir = false; secili = -1;
  for (const h of halkalar) h.bekle();
  halkalar[0].ara();
}

function setup() { baslat(); }

function loop() {
  sirala();
  if (!hazir) {
    hazir = halkalar.every(h => h.dur() === 'kilit');
    return;
  }
  if (readInput() === secili) return;
  secili = readInput();
  print('seçilen halka', secili);
  halkalar.forEach((h, k) => { if (k === secili) h.don(); else h.cekil(); });
}
`, 'row']
};
/** Earlier texts of the ready programs, kept in the browser of a returning user -> the program that replaced them. */
export const OLDER = {
  [PROGRAMS.colours[1].replace("mode = 'ara'; u = 0;", w => 'if (k === 0) esik = 0.01;\n    ' + w).replace('(k === 0 ? 0.01 : esik)', 'esik')]: 'colours',
  [`// Isıtıcıyı tarar, en parlak noktayı bulur,
// sonra küçük adımlarla o noktada kalır.
// Adım, çizginin darlığına göre kendini ayarlar.
let mode, u, d, end, n, best, bestU, dark;
let step = 0.002, last = 0;

function ara() {                  // baştan tara
  mode = 'ara'; u = 0; d = 0.02; end = 3.3;
  n = -6; best = 0; dark = 9;
  writeDAC(0);
}

function setup() { ara(); }

function loop() {
  const v = readADC();            // yükselteç çıkışı, volt
  if (n++ < 0) return;            // ısıtıcı otursun

  if (mode === 'ara') {
    if (v > best) { best = v; bestU = u; }
    if (v < dark) dark = v;
    u += d;
    if (u <= end) { writeDAC(u); return; }
    if (best - dark < 0.01) {     // ışıkla değişen bir şey yok
      print('algılayıcı ışığı görmüyor');
      ara();
      return;
    }
    n = -6;
    if (d > 0.002) {              // tepenin çevresini daha ince tara
      u = Math.max(0, bestU - 2 * d);
      end = Math.min(3.3, bestU + 2 * d);
      d /= 5; best = 0;
    } else {
      u = bestU; mode = 'kilit'; last = 0; step = 0.002;
      print('tepe', best, 'V, karanlık', dark, 'V, ısıtıcı', bestU, 'V');
    }
    writeDAC(u);
    return;
  }

  // Isıtıcı ısınsın diye ilk ölçüm atlanır, ikincisi kullanılır.
  if (n < 2) return;
  n = 0;

  const tepe = best - dark;
  if (v - dark < 0.08 * tepe) {    // ışık kayboldu: yeniden ara
    print('ışık kayboldu, yeniden aranıyor');
    ara();
    return;
  }
  if (v < last) {                 // kötüye gidiyorsa geri dön
    step = -step;
    if (last - v > 0.02 * tepe) step *= 0.6;   // çizgi dar: adımı küçült
  } else step *= 1.1;             // iyiye gidiyorsa adımı büyüt
  const buyuk = Math.min(0.012, Math.max(0.001, Math.abs(step)));
  step = Math.sign(step) * buyuk;
  last = v;
  u = Math.min(3.3, Math.max(0, u + step));
  writeDAC(u);
}
`]: 'lock',
  [`// Isıtıcıyı tarar, en parlak noktayı bulur,
// sonra küçük adımlarla o noktada kalır.
// Karanlık seviyeyi de ölçer: her algılayıcıyla çalışır.
let mode = 'ara', u = 0, best = 0, bestU = 0;
let dark = 9, step = 0.012, last = 0, n = 0;

function loop() {
  const v = readADC();            // yükselteç çıkışı, volt

  if (mode === 'ara') {
    if (v > best) { best = v; bestU = u; }
    if (v < dark) dark = v;
    u += 0.02;
    if (u > 3.3) {
      if (best - dark < 0.01) {   // ışıkla değişen bir şey yok
        print('algılayıcı ışığı görmüyor');
        u = 0; best = 0; dark = 9;
      } else {
        u = bestU; mode = 'kilit'; n = -6; last = 0;
        print('tepe', best, 'V, karanlık', dark, 'V, ısıtıcı', bestU, 'V');
      }
    }
    writeDAC(u);
    return;
  }

  // Isıtıcı ısınsın diye ilk ölçüm atlanır, ikincisi kullanılır.
  n++;
  if (n < 2) return;
  n = 0;

  if (v - dark < 0.08 * (best - dark)) {   // ışık kayboldu: yeniden ara
    print('ışık kayboldu, yeniden aranıyor');
    mode = 'ara'; u = 0; best = 0; dark = 9; writeDAC(0);
    return;
  }
  if (v < last) step = -step;     // kötüye gidiyorsa geri dön
  last = v;
  u = Math.min(3.3, Math.max(0, u + step));
  writeDAC(u);
}
`]: 'lock',
  [PROGRAMS.fixed[1].replace('1.92', '2.37')]: 'fixed',
  [PROGRAMS.fixedm[1].replace('2.23', '2.02')]: 'fixedm',
  [PROGRAMS.fixedm[1].replace('2.23', '2.39')]: 'fixedm',
  [`// Isıtıcıyı tarar, en parlak noktayı bulur,
// sonra küçük adımlarla o noktada kalır.
let mode = 'ara', u = 0, best = 0, bestU = 0;
let step = 0.012, last = 0, sum = 0, n = 0;

function loop() {
  const v = readADC();            // yükselteç çıkışı, volt

  if (mode === 'ara') {
    if (v > best) { best = v; bestU = u; }
    u += 0.02;
    if (u > 3.3) {
      u = bestU; mode = 'kilit'; n = -6; sum = 0; last = 0;
      print('tepe', best, 'V, ısıtıcı', bestU, 'V');
    }
    writeDAC(u);
    return;
  }

  // Isıtıcı ısınsın diye ilk ölçüm atlanır, ikincisi kullanılır.
  n++;
  if (n < 2) return;
  n = 0;

  if (v < 0.08 * best) {          // ışık kayboldu: yeniden ara
    print('ışık kayboldu, yeniden aranıyor');
    mode = 'ara'; u = 0; best = 0; writeDAC(0);
    return;
  }
  if (v < last) step = -step;     // kötüye gidiyorsa geri dön
  last = v;
  u = Math.min(3.3, Math.max(0, u + step));
  writeDAC(u);
}
`]: 'lock',
[`// Her halka kendi rengini bulur ve üstünde kalır.
// Üç kilit aynı anda çalışır; ortamı ısıtınca renkler yerinde kalır.
// Güçlü ışıktaki uçurumu bilmez (tek halkanın programı bilir).
// Bir halkanın kilidi. k: halkanın numarası (algılayıcı ve ısıtıcı aynı).
function halka(k) {
  let mode, u, d, end, n, best, bestU, dark, step, last;

  function ara() {                // baştan tara
    mode = 'ara'; u = 0; d = 0.02; end = 3.3;
    n = -6; best = 0; dark = 9;
    writeDAC(k, 0);
  }

  function adim() {
    const v = readADC(k);         // yükselteç çıkışı, volt
    if (n++ < 0) return;          // ısıtıcı otursun

    if (mode === 'ara') {
      if (v > best) { best = v; bestU = u; }
      if (v < dark) dark = v;
      u += d;
      const isikVar = best - dark > 0.01;
      // İlk tepe halkanın kendi rengidir. Sinyal yarıya inince dur:
      // daha çok ısıtılırsa halka komşu rengi alır.
      const gecti = isikVar && v - dark < 0.5 * (best - dark);
      if (u <= end && !(d > 0.002 && gecti)) { writeDAC(k, u); return; }
      if (!isikVar) {
        print('halka', k, 'ışığı görmüyor');
        ara();
        return;
      }
      n = -6;
      if (d > 0.002) {            // tepenin çevresini daha ince tara
        u = Math.max(0, bestU - 2 * d);
        end = Math.min(3.3, bestU + 2 * d);
        d /= 5; best = 0;
      } else {
        u = bestU; mode = 'kilit'; last = 0; step = 0.002;
        print('halka', k, 'kilitli:', best, 'V, ısıtıcı', bestU, 'V');
      }
      writeDAC(k, u);
      return;
    }

    // Isıtıcı ısınsın diye ilk ölçüm atlanır, ikincisi kullanılır.
    if (n < 2) return;
    n = 0;
    const tepe = best - dark;
    if (v - dark < 0.08 * tepe) { // ışık kayboldu: yeniden ara
      print('halka', k, 'ışığı kaybetti, yeniden arıyor');
      ara();
      return;
    }
    if (v < last) {               // kötüye gidiyorsa geri dön
      step = -step;
      if (last - v > 0.02 * tepe) step *= 0.6;
    } else step *= 1.1;           // iyiye gidiyorsa adımı büyüt
    const buyuk = Math.min(0.012, Math.max(0.001, Math.abs(step)));
    step = Math.sign(step) * buyuk;
    last = v;
    u = Math.min(3.3, Math.max(0, u + step));
    writeDAC(k, u);
  }

  return { ara, adim };
}

const halkalar = [halka(0), halka(1), halka(2)];

function setup() {
  for (const h of halkalar) h.ara();
}

function loop() {
  for (const h of halkalar) h.adim();
}
`]: 'colours',
[`// Üstteki düğmelerle bir halka seçin: yalnızca onun rengi ayrılır.
// Öteki halkalar soğuk bekler; renkleri kılavuzun sonuna geçer.
// Ortam çok ısınırsa soğuk halka da kendi renginden pay alır.
// Bir halkanın kilidi. k: halkanın numarası (algılayıcı ve ısıtıcı aynı).
function halka(k) {
  let mode, u, d, end, n, best, bestU, dark, step, last;

  function ara() {                // baştan tara
    mode = 'ara'; u = 0; d = 0.02; end = 3.3;
    n = -6; best = 0; dark = 9;
    writeDAC(k, 0);
  }

  function adim() {
    const v = readADC(k);         // yükselteç çıkışı, volt
    if (n++ < 0) return;          // ısıtıcı otursun

    if (mode === 'ara') {
      if (v > best) { best = v; bestU = u; }
      if (v < dark) dark = v;
      u += d;
      const isikVar = best - dark > 0.01;
      // İlk tepe halkanın kendi rengidir. Sinyal yarıya inince dur:
      // daha çok ısıtılırsa halka komşu rengi alır.
      const gecti = isikVar && v - dark < 0.5 * (best - dark);
      if (u <= end && !(d > 0.002 && gecti)) { writeDAC(k, u); return; }
      if (!isikVar) {
        print('halka', k, 'ışığı görmüyor');
        ara();
        return;
      }
      n = -6;
      if (d > 0.002) {            // tepenin çevresini daha ince tara
        u = Math.max(0, bestU - 2 * d);
        end = Math.min(3.3, bestU + 2 * d);
        d /= 5; best = 0;
      } else {
        u = bestU; mode = 'kilit'; last = 0; step = 0.002;
        print('halka', k, 'kilitli:', best, 'V, ısıtıcı', bestU, 'V');
      }
      writeDAC(k, u);
      return;
    }

    // Isıtıcı ısınsın diye ilk ölçüm atlanır, ikincisi kullanılır.
    if (n < 2) return;
    n = 0;
    const tepe = best - dark;
    if (v - dark < 0.08 * tepe) { // ışık kayboldu: yeniden ara
      print('halka', k, 'ışığı kaybetti, yeniden arıyor');
      ara();
      return;
    }
    if (v < last) {               // kötüye gidiyorsa geri dön
      step = -step;
      if (last - v > 0.02 * tepe) step *= 0.6;
    } else step *= 1.1;           // iyiye gidiyorsa adımı büyüt
    const buyuk = Math.min(0.012, Math.max(0.001, Math.abs(step)));
    step = Math.sign(step) * buyuk;
    last = v;
    u = Math.min(3.3, Math.max(0, u + step));
    writeDAC(k, u);
  }

  return { ara, adim };
}

const halkalar = [halka(0), halka(1), halka(2)];
let secili = -1;

function loop() {
  if (readInput() !== secili) {
    secili = readInput();
    for (const k of [0, 1, 2]) writeDAC(k, 0);
    halkalar[secili].ara();
    print('seçilen halka', secili);
  }
  halkalar[secili].adim();
}
`]: 'one',
  [`// Halkalar sırayla renk arar, bulduğunun üstünde kalır.
// Üretim halkaları kaydırdığı için gerilimler her çipte başkadır.
// Güçlü ışıktaki uçurumu bilmez (tek halkanın programı bilir).
let esik = 0.01;                  // bundan küçük tepe renk sayılmaz, volt

// Bir halkanın kilidi. k: halkanın numarası (algılayıcı ve ısıtıcı aynı).
function halka(k) {
  let mode = 'bekle', u = 0, d, end, n, best, bestU, dark, step, last;

  function ara() {                // baştan tara
    if (k === 0) esik = 0.01;
    mode = 'ara'; u = 0; d = 0.02; end = 3.3;
    n = -6; best = 0; dark = 9;
    writeDAC(k, 0);
  }

  function adim() {
    const v = readADC(k);         // yükselteç çıkışı, volt
    if (mode === 'bekle' || n++ < 0) return;   // sırası gelmedi veya ısıtıcı oturuyor

    if (mode === 'ara') {
      if (v > best) { best = v; bestU = u; }
      if (v < dark) dark = v;
      u += d;
      const isikVar = best - dark > esik;
      if (isikVar && bestU === 0 && v < best) best = v;   // yamaçtan başladı: tepe değil
      // İlk tepeyi al: sinyal yarıya inince dur.
      // Önceki halkalar kendi renklerini kılavuzdan çoktan aldı.
      const gecti = isikVar && v - dark < 0.5 * (best - dark);
      if (u <= end && !(d > 0.002 && gecti)) { writeDAC(k, u); return; }
      if (!isikVar) {
        print('halka', k, 'renk bulamadı: ısıtıcı yetişmiyor');
        ara();
        return;
      }
      n = -6;
      if (d > 0.002) {            // tepenin çevresini daha ince tara
        u = Math.max(0, bestU - 2 * d);
        end = Math.min(3.3, bestU + 2 * d);
        d /= 5; best = 0;
      } else {
        u = bestU; mode = 'kilit'; last = 0; step = 0.002;
        if (k === 0) esik = 0.3 * (best - dark);  // artık ışığı renk sanma
        print('halka', k, 'kilitli:', best, 'V, ısıtıcı', bestU, 'V');
      }
      writeDAC(k, u);
      return;
    }

    // Isıtıcı ısınsın diye ilk ölçüm atlanır, ikincisi kullanılır.
    if (n < 2) return;
    n = 0;
    const tepe = best - dark;
    if (v - dark < 0.08 * tepe) { // ışık kayboldu: yeniden ara
      print('halka', k, 'rengini kaybetti');
      mode = 'kayip';
      return;
    }
    if (v < last) {               // kötüye gidiyorsa geri dön
      step = -step;
      if (last - v > 0.02 * tepe) step *= 0.6;
    } else step *= 1.1;           // iyiye gidiyorsa adımı büyüt
    const buyuk = Math.min(0.012, Math.max(0.001, Math.abs(step)));
    step = Math.sign(step) * buyuk;
    last = v;
    u = Math.min(3.3, Math.max(0, u + step));
    writeDAC(k, u);
  }

  // Rengin 0,8 nm yanına çekil (iki rengin ortası) veya geri dön.
  function cekil() {
    if (mode !== 'kilit') return;
    const yan = Math.sqrt(u * u + (u < 2.9 ? 2.07 : -2.07));
    mode = 'bekle';
    writeDAC(k, yan);
  }
  function don() {
    if (mode !== 'bekle') return;
    mode = 'kilit'; n = -6; last = 0; step = 0.002;
    writeDAC(k, u);
  }

  return { ara, adim, cekil, don, dur: () => mode };
}

const halkalar = [halka(0), halka(1), halka(2)];

// Halkalar kılavuzdaki sırayla arar. Biri rengini kaybederse
// o ve sonrakiler yeniden arar; böylece renkler karışmaz.
function sirala() {
  for (const h of halkalar) h.adim();
  const kayip = halkalar.findIndex(h => h.dur() === 'kayip');
  if (kayip >= 0) baslat(kayip);
  if (sira < 2 && halkalar[sira].dur() === 'kilit') halkalar[++sira].ara();
}

let sira;                         // şu an arayan halka
function baslat(k) {
  sira = k;
  halkalar[k].ara();
}

function setup() { baslat(0); }
function loop() { sirala(); }
`]: 'colours',
  [`// Önce üç halkanın rengini bulur. Sonra yalnızca üstteki
// düğmeyle seçilen halka rengini alır; ötekiler yana çekilir
// ve renkleri kılavuzun sonuna geçer.
let esik = 0.01;                  // bundan küçük tepe renk sayılmaz, volt

// Bir halkanın kilidi. k: halkanın numarası (algılayıcı ve ısıtıcı aynı).
function halka(k) {
  let mode = 'bekle', u = 0, d, end, n, best, bestU, dark, step, last;

  function ara() {                // baştan tara
    if (k === 0) esik = 0.01;
    mode = 'ara'; u = 0; d = 0.02; end = 3.3;
    n = -6; best = 0; dark = 9;
    writeDAC(k, 0);
  }

  function adim() {
    const v = readADC(k);         // yükselteç çıkışı, volt
    if (mode === 'bekle' || n++ < 0) return;   // sırası gelmedi veya ısıtıcı oturuyor

    if (mode === 'ara') {
      if (v > best) { best = v; bestU = u; }
      if (v < dark) dark = v;
      u += d;
      const isikVar = best - dark > esik;
      if (isikVar && bestU === 0 && v < best) best = v;   // yamaçtan başladı: tepe değil
      // İlk tepeyi al: sinyal yarıya inince dur.
      // Önceki halkalar kendi renklerini kılavuzdan çoktan aldı.
      const gecti = isikVar && v - dark < 0.5 * (best - dark);
      if (u <= end && !(d > 0.002 && gecti)) { writeDAC(k, u); return; }
      if (!isikVar) {
        print('halka', k, 'renk bulamadı: ısıtıcı yetişmiyor');
        ara();
        return;
      }
      n = -6;
      if (d > 0.002) {            // tepenin çevresini daha ince tara
        u = Math.max(0, bestU - 2 * d);
        end = Math.min(3.3, bestU + 2 * d);
        d /= 5; best = 0;
      } else {
        u = bestU; mode = 'kilit'; last = 0; step = 0.002;
        if (k === 0) esik = 0.3 * (best - dark);  // artık ışığı renk sanma
        print('halka', k, 'kilitli:', best, 'V, ısıtıcı', bestU, 'V');
      }
      writeDAC(k, u);
      return;
    }

    // Isıtıcı ısınsın diye ilk ölçüm atlanır, ikincisi kullanılır.
    if (n < 2) return;
    n = 0;
    const tepe = best - dark;
    if (v - dark < 0.08 * tepe) { // ışık kayboldu: yeniden ara
      print('halka', k, 'rengini kaybetti');
      mode = 'kayip';
      return;
    }
    if (v < last) {               // kötüye gidiyorsa geri dön
      step = -step;
      if (last - v > 0.02 * tepe) step *= 0.6;
    } else step *= 1.1;           // iyiye gidiyorsa adımı büyüt
    const buyuk = Math.min(0.012, Math.max(0.001, Math.abs(step)));
    step = Math.sign(step) * buyuk;
    last = v;
    u = Math.min(3.3, Math.max(0, u + step));
    writeDAC(k, u);
  }

  // Rengin 0,8 nm yanına çekil (iki rengin ortası) veya geri dön.
  function cekil() {
    if (mode !== 'kilit') return;
    const yan = Math.sqrt(u * u + (u < 2.9 ? 2.07 : -2.07));
    mode = 'bekle';
    writeDAC(k, yan);
  }
  function don() {
    if (mode !== 'bekle') return;
    mode = 'kilit'; n = -6; last = 0; step = 0.002;
    writeDAC(k, u);
  }

  return { ara, adim, cekil, don, dur: () => mode };
}

const halkalar = [halka(0), halka(1), halka(2)];

// Halkalar kılavuzdaki sırayla arar. Biri rengini kaybederse
// o ve sonrakiler yeniden arar; böylece renkler karışmaz.
function sirala() {
  for (const h of halkalar) h.adim();
  const kayip = halkalar.findIndex(h => h.dur() === 'kayip');
  if (kayip >= 0) baslat(kayip);
  if (sira < 2 && halkalar[sira].dur() === 'kilit') halkalar[++sira].ara();
}

let sira, hazir = false, secili = -1;
function baslat() {               // burada hep baştan aranır
  sira = 0; hazir = false; secili = -1;
  halkalar[0].ara();
}

function setup() { baslat(); }

function loop() {
  sirala();
  if (!hazir) {
    hazir = halkalar.every(h => h.dur() === 'kilit');
    return;
  }
  if (readInput() === secili) return;
  secili = readInput();
  print('seçilen halka', secili);
  halkalar.forEach((h, k) => { if (k === secili) h.don(); else h.cekil(); });
}
`]: 'one'
};

/* --- other languages: the code stays one; comments and printed words come from the list of the language, Turkish names in the code from here --- */
const NAMES = { ust: 'top', dusme: 'falls', hedef: 'goal', yon: 'way', geri: 'back', sure: 'held', dustu: 'fell', ara: 'search', kilit: 'lock', kenar: 'edge', tepe: 'peak', buyuk: 'size', tam: 'full', esik: 'least', halka: 'ring', az: 'weak', bekle: 'wait', adim: 'tick', isikVar: 'seen', gecti: 'passed', kayip: 'lost', cekil: 'stepAside', yan: 'beside', don: 'resume', dur: 'state', halkalar: 'rings', sirala: 'takeTurns', baslat: 'start', sira: 'turn', hazir: 'done', secili: 'chosen', tara: 'scan', yolla: 'send', alt: 'lower', 'çevir': 'flip', tut: 'hold' };
const own = (o, k) => Object.hasOwn(o, k) ? o[k] : undefined;
/** say: Turkish words -> words of the language. */
export function translate(src, say) {
  const out = []; let block = []; const flush = () => { if (!block.length) return; const pad = /^ */.exec(block[0])[0]; out.push(...say(block.map(l => l.trim().replace(/^\/\/ ?/, '')).join('\n')).split('\n').map(l => `${pad}// ${l}`)); block = []; };
  for (const l of src.split('\n')) {
    if (/^ *\/\//.test(l)) { block.push(l); continue; } flush(); const m = /^(.*?\S)( +)\/\/ (.*)$/.exec(l), code = (m?.[1] ?? l).replace(/print\('([^']*)'|'([^']*)'|[A-Za-z_$][\w$]*/g, (w, said, s) => said !== undefined ? `print('${say(said)}'` /* a word for the reader, not a name */ : s === undefined ? own(NAMES, w) ?? w : `'${own(NAMES, s) ?? say(s)}'`);
    out.push(m ? code.padEnd(Math.max(code.length + 2, m[1].length + m[2].length)) + '// ' + say(m[3]) : code);
  } flush(); return out.join('\n');
}
const text = (k, l) => l === 'tr' ? PROGRAMS[k][1] : translate(PROGRAMS[k][1], s => word(s, l));
/** A ready program in the language of the screen. */
export const program = k => text(k, lang());
/** Which ready program a text is, in any language loaded so far or in an earlier version; undefined: the user's own. */
export const known = t => t ? own(OLDER, t) ?? loaded().map(l => (made[l] ??= new Map(Object.keys(PROGRAMS).map(k => [text(k, l), k]))).get(t)).find(Boolean) : undefined;
const made = {}; // language -> texts of its ready programs
