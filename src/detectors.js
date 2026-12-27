// What can sit at the drop output. Light power in W, current in A, time in us. Every sensor feeds the same current-to-voltage amplifier.
/** Straight lines between measured points on a log-log scale; below the first point the responsivity stays, above the last the slope stays. */
export const curve = pts => P => {
  if (P <= pts[0][0]) return P * pts[0][1] / pts[0][0];
  let i = 1; while (i < pts.length - 1 && P > pts[i][0]) i++; const [a, b] = [pts[i - 1], pts[i]];
  return a[1] * (P / a[0]) ** (Math.log(b[1] / a[1]) / Math.log(b[0] / a[0]));
};
// Going 2015, Fig. 7(b) at 1.5 V, read off the plot (about 5 %): uW, A/W
const NPN = [[5, 13.6], [10, 10], [25, 7.2], [45, 5], [90, 3.35], [180, 2.25], [375, 1.5]].map(([p, r]) => [p * 1e-6, p * r * 1e-6]);
/** PB25 data sheet, 1 x 1 mm: 8e5 V/W at the 2.4 um peak, 50 V over cell (0.8 MOhm) and 1 MOhm in series. dV = V Rd RL / (Rd + RL)^2 * dG/G.
 * At 1550 nm a photoconductor gives about 1550/2400 of its peak (equal photons, equal carriers): our estimate, not in the sheet. */
const RD = 0.8e6, RL = 1e6, V = 3.3; export const PBS_GAIN = 8e5 / (50 * RD * RL / (RD + RL) ** 2) * 1550 / 2400; // relative conductance per W
export const DETECTORS = {
  pd: { name: 'Fotodiyot', label: 'Fotodiyot', photo: P => 0.95 * P, dark: 6e-9, tau: 0, rf: 30, period: 10, shot: true,
    src: [['Fotodiyot: 0,95 A/W, 6 nA', 'Going ve ark., Opt. Express 23, 11975 (2015): 1550 nm, −1 V', 'https://doi.org/10.1364/OE.23.011975']], note: 'Akım ışıkla doğru orantılı, karanlıkta neredeyse sıfır.' },
  pt: { name: 'Fototransistör', label: 'Fototransistör', photo: curve(NPN), dark: 1.85e-4, tau: 0, rf: 5, period: 10, shot: true, range: [5e-6, 375e-6],
    src: [['Fototransistör: 5 µW\'ta 13,6 A/W, 90 µW\'ta 3,35 A/W, karanlıkta 0,185 mA', 'Going ve ark., Opt. Express 23, 11975 (2015): 8 µm, 1,5 V; değerler Şekil 7\'den okundu (yaklaşık %5)', 'https://doi.org/10.1364/OE.23.011975']], note: 'Akımı büyütür, ama ışık arttıkça kazancı düşer. Karanlık akımı büyüktür; bu yüzden yükselteç direnci 5 kΩ.' },
  pbs: { name: 'LDR, kızılötesi (PbS)', label: 'LDR (PbS)', photo: P => V / RD * PBS_GAIN * P, dark: V / RD, tau: 200, rf: 120, period: 100, ohm: RD,
    src: [['PbS hücre: 0,8 MΩ, 200 µs, 8·10⁵ V/W (2,4 µm)', 'Laser Components PB25 veri sayfası, 1 × 1 mm; 3,3 V besleme ve 1550 nm\'deki değer bizim hesabımız', 'https://lasercomponents.com/fileadmin/user_upload/home/Datasheets/lc-lead-salt/pbs-pb25-series.pdf']], note: 'Kurşun sülfür hücre: ışıkla direnci düşer. Isıtıcıdan 40 kat yavaştır; bu yüzden denetim adımı 100 µs. Direncin ışıkla doğrusal düştüğü varsayılır; gerçek hücre bu güçte daha az değişir.' },
  cds: { name: 'LDR, sıradan (CdS)', label: 'LDR (CdS)', photo: () => 0, dark: V / 1e6, tau: 0, rf: 120, period: 10, ohm: 1e6, blind: true,
    src: [['CdS hücre: karanlıkta 1 MΩ, en duyarlı 540 nm', 'Senba GL55 serisi (GL5528) veri sayfası; tepki eğrisi yaklaşık 800 nm\'de biter', 'https://cdn.shopify.com/s/files/1/0699/1344/4452/files/GL55_Series_Photoresistor.pdf']], note: 'Kadmiyum sülfür hücre görünür ışık içindir, 1550 nm\'yi görmez: devre çalışır ama kilitlenemez.' }
};
/** Largest resistor of the amplifier, kOhm, up to `want`, that keeps the brightest light 10 % below the supply (3 digits, rounded down). power: mW on the chip; peak: brightest share of it at a sensor. low: smallest resistor there is. */
export function fitRf(det, power, peak, want, low = 0.5, vdd = 3.3) { const top = 0.9 * vdd / (det.photo(power * 1e-3 * peak) + det.dark) / 1e3; if (want <= top) return want; const d = 10 ** (Math.floor(Math.log10(top)) - 2); return Math.max(low, +(Math.floor(top / d) * d).toPrecision(3)); }
