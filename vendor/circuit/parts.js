/* Block library: parameters, physics (expand) and symbol of every part. Labels are [en, tr]. */
(function (root) {
  'use strict';
  const { smat, delay } = root.PCL.engine;
  const rad = Math.PI / 180, amp = db => Math.pow(10, -db / 20);
  const num = (key, label, unit, def, min, max, step, log) => ({ key, label, unit, def, min, max, step, log: !!log });
  const LAM = num('lam', ['Wavelength', 'Dalga boyu'], 'nm', 1550, 1450, 1650, 0.001);
  const NEFF = d => num('neff', ['Effective index at 1550 nm', 'Etkin indis (1550 nm)'], '', d, 1, 4, 0.0001);
  const NG = d => num('ng', ['Group index', 'Grup indisi'], '', d, 1, 6, 0.001);
  const LOSS = num('loss', ['Excess loss', 'Ek kayıp'], 'dB', 0, 0, 20, 0.01);
  const BITS = d => ({ key: 'bits', label: ['Bits, repeated', 'Bitler, tekrarlı'], def: d, bits: true });
  const JITTER = num('jitter', ['Timing jitter (rms)', 'Zamanlama seğirmesi (rms)'], 'ps', 0, 0, 1000, 0.01);
  const RATE = (d) => num('rate', ['Bit rate', 'Bit hızı'], 'Gb/s', d, 0.001, 1000, 0.001, true);
  const cut = s => s.length > 10 ? s.slice(0, 9) + '…' : s;
  const fmt = v => String(+(+v).toPrecision(6));
  const two = (S) => ({ prims: [S], ext: [[0, 0], [0, 1]] });

  function coupler(k, loss) {
    const a = amp(loss), t = a * Math.sqrt(1 - k), x = a * Math.sqrt(k); /* ports: W1 W2 E1 E2 */
    return smat(4, [[0, 2, t, 0], [1, 3, t, 0], [0, 3, 0, -x], [1, 2, 0, -x]]);
  }
  const box = (w, h) => `<rect class="body" x="${-w}" y="${-h}" width="${2 * w}" height="${2 * h}" rx="6"/>`;
  const lead = (x0, x1, y) => `<path class="lead" d="M${x0} ${y || 0}H${x1}"/>`;

  const PARTS = {
    laser: {
      name: ['Laser', 'Lazer'], tag: 'LD', w: 30, h: 20, ports: [[40, 0, 0]],
      params: [LAM, num('power', ['Power', 'Güç'], 'mW', 1, 0.001, 1000, 0.001, true), num('rise', ['Switch-on time', 'Açılma süresi'], 'ps', 1, 0, 10000, 0.1)],
      note: ['Single wavelength. Light coming back into the laser is absorbed. In the time view it switches on at t = 0.', 'Tek dalga boyu. Lazere geri dönen ışık soğurulur. Zaman görünümünde t = 0 anında açılır.'],
      short: p => +(+p.lam).toFixed(3) + ' nm',
      expand: p => ({ prims: [{ kind: 'src', n: 1, shape: 'cw', lam: p.lam * 1e-9, power: p.power * 1e-3, rise: p.rise * 1e-12 }], ext: [[0, 0]] }),
      svg: () => box(30, 20) + lead(30, 40) + '<path class="ink" d="M-14 -9V9L4 0ZM6 -9V9"/><path class="ray" d="M12 0H24M19 -4L24 0L19 4"/>'
    },
    pulse: {
      name: ['Pulse source', 'Darbe kaynağı'], tag: 'PL', w: 30, h: 20, ports: [[40, 0, 0]],
      params: [LAM, num('power', ['Peak power', 'Tepe gücü'], 'mW', 1, 0.001, 100000, 0.001, true), num('fwhm', ['Pulse width (FWHM)', 'Darbe genişliği (FWHM)'], 'ps', 1, 0.05, 10000, 0.01, true), num('period', ['Repetition (0 = single)', 'Tekrar aralığı (0 = tek)'], 'ps', 0, 0, 100000, 1)],
      note: ['Gaussian pulse without chirp. The steady view uses its peak power as if it were continuous.', 'Cıvıltısız Gauss darbesi. Durağan görünümde tepe gücü sürekliymiş gibi kullanılır.'],
      short: p => fmt(p.fwhm) + ' ps',
      expand: p => ({ prims: [{ kind: 'src', n: 1, shape: 'pulse', lam: p.lam * 1e-9, power: p.power * 1e-3, fwhm: p.fwhm * 1e-12, period: p.period * 1e-12, t0: 2 * p.fwhm * 1e-12 }], ext: [[0, 0]] }),
      svg: () => box(30, 20) + lead(30, 40) + '<path class="ray" d="M-22 9H-14C-6 9 -6 -11 0 -11S6 9 14 9H22"/>'
    },
    bits: {
      name: ['Bit source', 'Bit kaynağı'], tag: 'IN', w: 30, h: 20, ports: [[40, 0, 0]],
      params: [BITS('0011'), RATE(10), num('power', ['Power of a 1', '1 bitinin gücü'], 'mW', 1, 0.001, 1000, 0.001, true), JITTER, LAM],
      note: ['A laser that sends the given bits over and over. The steady view uses the first bit. Timing jitter shifts every edge by a random amount.', 'Verilen bitleri tekrar tekrar gönderen lazer. Durağan görünümde ilk bit kullanılır. Zamanlama seğirmesi her kenarı rastgele kaydırır.'],
      short: p => cut(p.bits),
      expand: p => ({ prims: [{ kind: 'src', n: 1, shape: 'bits', jitter: p.jitter * 1e-12, bits: p.bits, rate: p.rate * 1e9, lam: p.lam * 1e-9, power: p.power * 1e-3 }], ext: [[0, 0]] }),
      svg: () => box(30, 20) + lead(30, 40) + '<path class="ray" d="M-22 8H-14V-8H-4V8H4V-8H14V8H22"/>'
    },
    wg: {
      name: ['Waveguide', 'Dalga kılavuzu'], tag: 'WG', w: 50, h: 20, ports: [[-60, 0, 2], [60, 0, 0]],
      params: [num('L', ['Length', 'Uzunluk'], 'µm', 100, 0.1, 1e6, 0.1, true), NEFF(2.44), NG(4.2), num('loss', ['Loss', 'Kayıp'], 'dB/cm', 2, 0, 100, 0.01)],
      note: ['Defaults resemble a 500 × 220 nm silicon strip. Group index is constant: pulse spreading by dispersion is not included.', 'Varsayılan değerler 500 × 220 nm silisyum şeride benzer. Grup indisi sabittir: dağılmadan gelen darbe yayılması hesaplanmaz.'],
      short: p => fmt(p.L) + ' µm',
      expand: p => two(delay(p.L * 1e-6, p.neff, p.ng, p.loss * p.L * 1e-4)),
      svg: () => box(50, 12) + lead(-60, -50) + lead(50, 60), strip: { x0: -46, x1: 46, prim: 0 }
    },
    fiber: {
      name: ['Fiber', 'Fiber'], tag: 'FB', w: 50, h: 20, ports: [[-60, 0, 2], [60, 0, 0]],
      params: [num('L', ['Length', 'Uzunluk'], 'm', 1, 0.0001, 100000, 0.0001, true), num('loss', ['Loss', 'Kayıp'], 'dB/km', 0.2, 0, 1000, 0.01)],
      note: ['Single-mode fiber with n = 1.447 and group index 1.468. Dispersion, polarization and nonlinearity are not included.', 'Tek modlu fiber: n = 1,447, grup indisi 1,468. Dağılma, polarizasyon ve doğrusal olmayan etkiler yoktur.'],
      short: p => fmt(p.L) + ' m',
      expand: p => two(delay(p.L, 1.447, 1.468, p.loss * p.L * 1e-3)),
      svg: () => box(50, 12) + lead(-60, -50) + lead(50, 60) + '<path class="ink dim" d="M-12 -12a8 6 0 1 1 1 0M2 -12a8 6 0 1 1 1 0M16 -12a8 6 0 1 1 1 0"/>', strip: { x0: -46, x1: 46, prim: 0 }
    },
    coupler: {
      name: ['Coupler 2×2', 'Kuplör 2×2'], tag: 'DC', w: 50, h: 30, ports: [[-60, -20, 2], [-60, 20, 2], [60, -20, 0], [60, 20, 0]],
      params: [num('k', ['Power to the other arm', 'Karşı kola geçen güç'], '%', 50, 0, 100, 0.01), LOSS],
      note: ['The crossing light lags by 90°. Coupling does not change with wavelength.', 'Karşıya geçen ışık 90° geri kalır. Kuplaj dalga boyuyla değişmez.'],
      short: p => fmt(100 - p.k) + ' / ' + fmt(p.k),
      expand: p => ({ prims: [coupler(p.k / 100, p.loss)], ext: [[0, 0], [0, 1], [0, 2], [0, 3]] }),
      svg: () => box(50, 30) + '<path class="lead" d="M-60 -20H-42C-28 -20 -28 -4 -14 -4H14C28 -4 28 -20 42 -20H60M-60 20H-42C-28 20 -28 4 -14 4H14C28 4 28 20 42 20H60"/>'
    },
    split: {
      name: ['Y splitter', 'Y ayırıcı'], tag: 'Y', w: 30, h: 30, ports: [[-40, 0, 2], [40, -20, 0], [40, 20, 0]],
      params: [LOSS],
      note: ['Equal split. Used backwards it combines; the part arriving out of phase radiates away.', 'Eşit böler. Tersten birleştirir; zıt fazda gelen kısım dışarı ışır.'],
      short: () => '50 / 50',
      expand: p => { const a = amp(p.loss) * Math.SQRT1_2; return { prims: [smat(3, [[0, 1, a, 0], [0, 2, a, 0]])], ext: [[0, 0], [0, 1], [0, 2]] }; },
      svg: () => box(30, 30) + '<path class="lead" d="M-40 0H-14C2 0 2 -20 20 -20H40M-14 0C2 0 2 20 20 20H40"/>'
    },
    phase: {
      name: ['Phase shifter', 'Faz kaydırıcı'], tag: 'PS', w: 30, h: 20, ports: [[-40, 0, 2], [40, 0, 0]],
      params: [num('phi', ['Phase', 'Faz'], '°', 90, -360, 360, 0.1), LOSS],
      note: ['Ideal delay of the carrier phase, for example a heater. It has no length of its own.', 'Taşıyıcı fazını geciktirir, örneğin bir ısıtıcı. Kendi uzunluğu yoktur.'],
      short: p => fmt(p.phi) + '°',
      expand: p => two(smat(2, [[0, 1, amp(p.loss) * Math.cos(p.phi * rad), -amp(p.loss) * Math.sin(p.phi * rad)]])),
      svg: () => box(30, 16) + '<path class="lead" d="M-40 0H40"/><path class="ink" d="M-16 -6h6v-5h6v5h6v-5h6v5h6"/><text class="glyph" x="0" y="13">φ</text>'
    },
    ring: {
      name: ['Ring resonator', 'Halka rezonatör'], tag: 'RR', w: 50, h: 50, ports: [[-60, -40, 2], [60, -40, 0], [-60, 40, 2], [60, 40, 0]],
      params: [num('R', ['Radius', 'Yarıçap'], 'µm', 10, 1, 10000, 0.01, true), num('k1', ['Coupling to upper guide', 'Üst kılavuza kuplaj'], '%', 5, 0, 100, 0.01), num('k2', ['Coupling to lower guide', 'Alt kılavuza kuplaj'], '%', 5, 0, 100, 0.01), num('phi', ['Heater phase', 'Isıtıcı fazı'], '°', 0, -360, 360, 0.1), NEFF(2.44), NG(4.2), num('loss', ['Loss', 'Kayıp'], 'dB/cm', 2, 0, 1000, 0.01)],
      note: ['Built from two couplers and two half rings. Set the lower coupling to 0 for a ring with a single guide.', 'İki kuplör ve iki yarım halkadan kurulur. Tek kılavuzlu halka için alt kuplajı 0 yapın.'],
      short: p => 'R = ' + fmt(p.R) + ' µm',
      expand: p => {
        const L = Math.PI * p.R * 1e-6, half = delay(L, p.neff, p.ng, p.loss * L * 100, p.phi * rad / 2);
        return { prims: [coupler(p.k1 / 100, 0), coupler(p.k2 / 100, 0), half, half],
          /* right half: top E -> bottom E, left half: bottom W -> top W */
          links: [[0, 3, 2, 0], [2, 1, 1, 2], [1, 0, 3, 0], [3, 1, 0, 1]],
          ext: [[0, 0], [0, 2], [1, 1], [1, 3]] };
      },
      svg: p => box(50, 50) + '<path class="lead" d="M-60 -40H60"/>' + `<path class="lead${p && p.k2 === 0 ? ' off' : ''}" d="M-60 40H60"/>` + '<circle class="lead" r="35"/>',
      arcs: { r: 35, right: 2, left: 3 }
    },
    mirror: {
      name: ['Reflector', 'Yansıtıcı'], tag: 'RF', w: 20, h: 20, ports: [[-40, 0, 2], [40, 0, 0]],
      params: [num('R', ['Reflected power', 'Yansıyan güç'], '%', 100, 0, 100, 0.01), LOSS],
      note: ['The same at every wavelength, for example a loop mirror or a coated facet.', 'Her dalga boyunda aynıdır; örneğin döngü aynası veya kaplı uç.'],
      short: p => 'R = ' + fmt(p.R) + ' %',
      expand: p => { const a = amp(p.loss), r = a * Math.sqrt(p.R / 100), t = a * Math.sqrt(1 - p.R / 100); return two(smat(2, [[0, 0, r, 0], [1, 1, r, 0], [0, 1, 0, -t]])); },
      svg: () => '<rect class="hit" x="-30" y="-20" width="60" height="40"/><path class="lead" d="M-40 0H40"/><path class="ink thick" d="M0 -18V18"/><path class="ink dim" d="M0 -14l7 -5M0 -5l7 -5M0 4l7 -5M0 13l7 -5"/>'
    },
    att: {
      name: ['Attenuator', 'Zayıflatıcı'], tag: 'AT', w: 30, h: 20, ports: [[-40, 0, 2], [40, 0, 0]],
      params: [num('loss', ['Attenuation', 'Zayıflatma'], 'dB', 3, 0, 100, 0.01)],
      note: ['The same loss in both directions.', 'İki yönde de aynı kayıp.'],
      short: p => fmt(p.loss) + ' dB',
      expand: p => two(smat(2, [[0, 1, amp(p.loss), 0]])),
      svg: () => box(30, 16) + '<path class="lead" d="M-40 0H-18M18 0H40"/><path class="ink" d="M-18 -9L18 -3V3L-18 9Z"/>'
    },
    mzm: {
      name: ['Modulator', 'Modülatör'], tag: 'MZM', w: 50, h: 20, ports: [[-60, 0, 2], [60, 0, 0]],
      params: [{ key: 'signal', label: ['Signal', 'Sinyal'], def: 'nrz', options: { nrz: ['Random data (NRZ)', 'Rastgele veri (NRZ)'], bits: ['Own bits', 'Kendi bitlerin'], sine: ['Sine', 'Sinüs'], none: ['Off', 'Kapalı'] } }, BITS('0011'),
        num('rate', ['Bit rate / frequency', 'Bit hızı / frekans'], 'Gb/s, GHz', 25, 0.001, 1000, 0.001, true), num('bias', ['Bias phase', 'Çalışma noktası fazı'], '°', 90, -360, 360, 0.1), num('swing', ['Phase swing', 'Faz salınımı'], '°', 180, 0, 720, 0.1), num('loss', ['Insertion loss', 'Araya girme kaybı'], 'dB', 0, 0, 40, 0.01), JITTER],
      note: ['Push-pull Mach-Zehnder without chirp: field = cos(phase / 2). At the default bias a 1 of your own bits gives light. Steady and spectrum views use the bias point. Timing jitter shifts every data edge by a random amount.', 'Cıvıltısız, itme-çekme Mach-Zehnder: alan = cos(faz / 2). Varsayılan çalışma noktasında kendi bitlerindeki 1 ışık verir. Durağan ve spektrum görünümleri çalışma noktasını kullanır. Zamanlama seğirmesi her veri kenarını rastgele kaydırır.'],
      short: p => p.signal === 'none' ? '–' : fmt(p.rate) + (p.signal === 'sine' ? ' GHz' : ' Gb/s') + (p.signal === 'bits' ? ' · ' + cut(p.bits) : ''),
      expand: p => two({ kind: 'mod', n: 2, jitter: p.jitter * 1e-12, signal: p.signal, bits: p.bits, rate: p.rate * 1e9, bias: p.bias * rad, swing: p.swing * rad, lossDb: p.loss }),
      svg: () => box(50, 20) + '<path class="lead" d="M-60 0H-40C-30 0 -30 -9 -20 -9H20C30 -9 30 0 40 0H60M-40 0C-30 0 -30 9 -20 9H20C30 9 30 0 40 0"/><path class="ink" d="M-14 -14H14M-14 14H14"/>'
    },
    det: {
      name: ['Photodetector', 'Dedektör'], tag: 'PD', w: 30, h: 20, ports: [[-40, 0, 2]],
      params: [num('resp', ['Responsivity', 'Duyarlılık'], 'A/W', 1, 0, 2, 0.01), num('band', ['3 dB bandwidth', '3 dB bant genişliği'], 'GHz', 10, 0.001, 1000, 0.001, true),
        { key: 'noise', label: ['Noise', 'Gürültü'], def: 'on', options: { on: ['On', 'Açık'], off: ['Off', 'Kapalı'] } },
        num('dark', ['Dark current', 'Karanlık akım'], 'nA', 5, 0, 100000, 0.1), num('rx', ['Receiver noise', 'Alıcı gürültüsü'], 'pA/√Hz', 18, 0, 1000, 0.1), JITTER,
        { key: 'fec', label: ['Error correction', 'Hata düzeltme'], def: 'off', options: { off: ['Off', 'Kapalı'], rs255: ['RS(255,239)', 'RS(255,239)'], rs528: ['RS(528,514)', 'RS(528,514)'], rs544: ['RS(544,514)', 'RS(544,514)'], ldpc2048: ['LDPC(2048,1723)', 'LDPC(2048,1723)'], ldpc16952: ['LDPC(16952,14392)', 'LDPC(16952,14392)'] } },
        num('burst', ['Mean error burst (bits)', 'Ortalama hata kümesi (bit)'], '', 1, 1, 32, 0.1), num('depth', ['Interleaving (codewords)', 'Serpiştirme (kod sözcüğü)'], '', 1, 1, 64, 1)],
      note: ['Absorbs all light. Current = responsivity × power + dark current, with shot noise, receiver noise and a first-order bandwidth limit. A receiver noise of 18 pA/√Hz is that of a 50 Ω load at room temperature. Timing jitter here is that of the sampling clock; it affects only the BER. Error correction gives the BER after decoding. Error bursts are a setting, not a result of the circuit: the BER stays the same, but wrong bits follow each other. Interleaving spreads them over several codewords. LDPC codes use soft decisions; their values were measured with a decoder.', 'Işığın tamamını soğurur. Akım = duyarlılık × güç + karanlık akım; saçma gürültüsü, alıcı gürültüsü ve birinci dereceden bant sınırı vardır. 18 pA/√Hz alıcı gürültüsü, oda sıcaklığında 50 Ω yükün gürültüsüdür. Buradaki zamanlama seğirmesi örnekleme saatinindir ve yalnızca BER değerini etkiler. Hata düzeltme, çözme sonrası BER değerini verir. Hata kümesi devrenin sonucu değil, bir ayardır: BER aynı kalır ama yanlış bitler art arda gelir. Serpiştirme bunları birkaç kod sözcüğüne dağıtır. LDPC kodları yumuşak karar kullanır; değerleri bir çözücüyle ölçülmüştür.'],
      short: () => '',
      expand: p => ({ prims: [{ kind: 'sink', n: 1, det: { resp: p.resp, band: p.band * 1e9, dark: p.dark * 1e-9, rx: p.rx * 1e-12, jitter: p.jitter * 1e-12, fec: p.fec, burst: p.burst, depth: Math.round(p.depth), noise: p.noise !== 'off' } }], ext: [[0, 0]] }),
      svg: () => box(30, 20) + lead(-40, -30) + '<path class="ink" d="M10 -9V9L-8 0ZM-10 -9V9"/><path class="ray" d="M-24 -8l7 5M-24 0l7 5"/>'
    }
  };
  /* Logic gates: behavioural blocks with their own light supply. */
  const GATE = [num('threshold', ['Input threshold', 'Giriş eşiği'], 'mW', 0.25, 0.0001, 1000, 0.0001, true), num('power', ['Output power of a 1', "1'in çıkış gücü"], 'mW', 1, 0.001, 1000, 0.001, true), num('er', ['Extinction ratio', 'Sönüm oranı'], 'dB', 20, 3, 60, 0.1), num('response', ['Response time (10–90 %)', 'Tepki süresi (%10–90)'], 'ps', 10, 0.1, 100000, 0.1, true), { ...LAM, label: ['Output wavelength', 'Çıkış dalga boyu'] }];
  const gateNote = ['A behavioural model: it compares the total power at each input with the threshold and sends out fresh light. The physics inside, such as an amplifier in an interferometer, is not modelled. The spectrum view does not pass through a gate.', 'Davranış modelidir: her girişteki toplam gücü eşikle karşılaştırır ve yeni ışık gönderir. İçindeki fizik, örneğin girişimölçer içindeki yükselteç, modellenmez. Spektrum görünümü kapıdan geçmez.'];
  const gateSrc = (p, fn, inPrims) => ({ kind: 'src', n: 1, shape: 'gate', fn, inPrims, threshold: p.threshold * 1e-3, power: p.power * 1e-3, floor: Math.pow(10, -p.er / 10), response: p.response * 1e-12, lam: p.lam * 1e-9 });
  const sink = { kind: 'sink', n: 1 };
  PARTS.gate = {
    name: ['Logic gate', 'Mantık kapısı'], tag: 'G', w: 30, h: 30, ports: [[-40, -20, 2], [-40, 20, 2], [40, 0, 0]], logic: true,
    params: [{ key: 'fn', label: ['Function', 'İşlev'], def: 'and', options: { and: ['AND', 'VE (AND)'], or: ['OR', 'VEYA (OR)'], xor: ['XOR', 'ÖZEL VEYA (XOR)'], nand: ['NAND', 'VE DEĞİL (NAND)'], nor: ['NOR', 'VEYA DEĞİL (NOR)'], xnor: ['XNOR', 'ÖZEL VEYA DEĞİL (XNOR)'] } }, ...GATE],
    note: gateNote, short: p => p.fn.toUpperCase(),
    expand: p => ({ prims: [gateSrc(p, p.fn, [1, 2]), sink, sink], ext: [[1, 0], [2, 0], [0, 0]] }),
    svg: p => {
      const and = /and$/.test(p.fn), inv = /^(nand|nor|xnor)$/.test(p.fn), x = inv ? 24 : 30;
      const shape = and ? `M-28 -30H-4C12 -30 ${x} -14 ${x} 0S12 30 -4 30H-28Z` : `M-28 -30H-14C6 -30 ${x - 6} -14 ${x} 0C${x - 6} 14 6 30 -14 30H-28C-18 12 -18 -12 -28 -30Z`;
      const lx = and ? -28 : -22;
      return `<path class="lead" d="M-40 -20H${lx}M-40 20H${lx}M30 0H40"/><path class="body" d="${shape}"/>` + (/^xn?or$/.test(p.fn) ? '<path class="ink" d="M-35 -30C-25 -12 -25 12 -35 30"/>' : '') + (inv ? '<circle class="body" cx="28" r="4"/>' : '');
    }
  };
  PARTS.not = {
    name: ['NOT', 'DEĞİL (NOT)'], tag: 'G', w: 30, h: 20, ports: [[-40, 0, 2], [40, 0, 0]], logic: true, params: GATE, note: gateNote, short: () => 'NOT',
    expand: p => ({ prims: [gateSrc(p, 'not', [1]), sink], ext: [[1, 0], [0, 0]] }),
    svg: () => '<path class="lead" d="M-40 0H-24M30 0H40"/><path class="body" d="M-24 -20L20 0L-24 20Z"/><circle class="body" cx="25" r="5"/>'
  };
  /* Optical gates: light acts on light, the signal itself passes through. Ports: signal, signal, control. */
  const steer = (p, act, more) => ({ prims: [{ kind: 'ctl', n: 2, act, inPrims: [1], response: p.response * 1e-12, lossDb: p.loss, ...more }, sink], ext: [[0, 0], [0, 1], [1, 0]] });
  const RESPONSE = GATE.find(q => q.key === 'response'), INSERT = num('loss', ['Insertion loss', 'Araya girme kaybı'], 'dB', 0, 0, 40, 0.01);
  const ctlPorts = [[-40, 0, 2], [40, 0, 0], [0, -40, 3]], ctlLead = '<path class="ray" d="M0 -40V-24M-4 -29L0 -23L4 -29"/>';
  PARTS.oswitch = {
    name: ['Light-controlled switch', 'Işık kontrollü anahtar'], tag: 'SW', w: 30, h: 20, ports: ctlPorts, optic: true,
    params: [{ key: 'mode', label: ['Control light', 'Kontrol ışığı'], def: 'open', options: { open: ['opens the path', 'yolu açar'], close: ['closes the path', 'yolu kapatır'] } },
      num('half', ['Control power for half transmission', 'Yarı geçirgenlik için kontrol gücü'], 'mW', 0.25, 0.0001, 1000, 0.0001, true), num('steep', ['Steepness', 'Diklik'], '', 4, 1, 12, 0.1), num('er', ['Extinction ratio', 'Sönüm oranı'], 'dB', 20, 3, 60, 0.1), RESPONSE, INSERT],
    note: ['Control light opens or closes the path. The signal itself passes through and keeps its phase and wavelength. The control light is absorbed. The spectrum view uses the steady state of the switch.', 'Kontrol ışığı yolu açar veya kapatır. Sinyalin kendisi geçer, fazı ve dalga boyu korunur. Kontrol ışığı soğurulur. Spektrum görünümü anahtarın durağan halini kullanır.'],
    short: p => 'P½ = ' + fmt(p.half) + ' mW',
    expand: p => steer(p, 'switch', { closes: p.mode === 'close', half: p.half * 1e-3, steep: p.steep, floor: Math.pow(10, -p.er / 10) }),
    svg: p => box(30, 20) + ctlLead + `<path class="lead" d="M-40 0H-12M12 0H40"/><path class="ink" d="M-12 0L${p && p.mode === 'close' ? '12 0' : '9 -11'}"/><circle class="ink" cx="-12" r="2"/><circle class="ink" cx="12" r="2"/>`
  };
  PARTS.soa = {
    name: ['Optical amplifier (SOA)', 'Optik yükselteç (SOA)'], tag: 'SOA', w: 30, h: 20, ports: [[-40, 0, 2], [40, 0, 0]], optic: true,
    params: [num('gain', ['Small-signal gain', 'Küçük sinyal kazancı'], 'dB', 20, 0, 35, 0.1), num('peak', ['Gain peak wavelength', 'Kazancın tepe dalga boyu'], 'nm', 1550, 1200, 1700, 0.1), num('width', ['3 dB gain bandwidth', '3 dB kazanç bant genişliği'], 'nm', 60, 1, 1000, 1, true), num('psat', ['Saturation power', 'Doyma gücü'], 'mW', 10, 0.01, 1000, 0.01, true),
      num('tau', ['Recovery time', 'Toparlanma süresi'], 'ps', 100, 0.1, 10000, 0.1, true), num('alpha', ['Linewidth enhancement factor (α)', 'Çizgi genişliği artış çarpanı (α)'], '', 5, 0, 15, 0.1),
      num('loss', ['Internal loss', 'İç kayıp'], 'dB', 3, 0, 20, 0.1), { key: 'noise', label: ['Noise', 'Gürültü'], def: 'on', options: { on: ['On', 'Açık'], off: ['Off', 'Kapalı'] } },
      num('nf', ['Noise figure', 'Gürültü faktörü'], 'dB', 7, 3, 15, 0.1), num('band', ['Noise bandwidth', 'Gürültü bant genişliği'], 'GHz', 100, 1, 1000, 1, true),
      { key: 'fwm', label: ['Four-wave mixing', 'Dört dalga karışımı'], def: 'on', options: { on: ['On', 'Açık'], off: ['Off', 'Kapalı'] } }, num('eps', ['Fast gain compression', 'Hızlı kazanç sıkışması'], '1/W', 1, 0, 20, 0.1)],
    note: ['Amplifies light in both directions. Strong light uses up the gain, which then recovers slowly, and the phase shifts with the gain. The small-signal gain is the value at the gain peak and already includes the internal loss. All wavelengths draw on the same gain. Noise is counted within the noise bandwidth around each source, in one polarization. The gain curve does not move when the gain saturates. The spectrum view keeps the gain at its present state. Four-wave mixing is calculated for waves that travel the same way, for the first three sources, and takes no power from them. Transit time is not included.', 'Işığı iki yönde de yükseltir. Güçlü ışık kazancı tüketir, kazanç yavaşça toparlanır ve kazançla birlikte faz da kayar. Küçük sinyal kazancı tepe dalga boyundaki değerdir ve iç kayıp düşülmüştür. Bütün dalga boyları aynı kazancı paylaşır. Gürültü, her kaynağın çevresindeki gürültü bandında ve tek kutuplanmada hesaplanır. Kazanç eğrisi doymayla yer değiştirmez. Spektrum görünümü kazancı o anki halinde tutar. Dört dalga karışımı aynı yönde giden dalgalar için, ilk üç kaynakla hesaplanır ve onlardan güç almaz. Geçiş süresi dahil değildir.'],
    short: p => fmt(p.gain) + ' dB',
    expand: p => {
      const e = Math.LN10 / 10, H = p.gain * e, all = H + p.loss * e, slices = 12, F = Math.pow(10, p.nf / 10);
      /* inversion factor that gives the noise figure without saturation: F G - 1 = 2 nsp all phi(H); 1 is the quantum limit */
      const nsp = p.noise === 'off' || all < 1e-9 ? 0 : Math.max(1, (F * Math.exp(H) - 1) / (2 * all * root.PCL.engine.phi(H)));
      /* bell curve that lowers the net gain by 3 dB at the band edges; below 6 dB of gain: half the gain coefficient */
      const edge = Math.max(0.5, 1 - Math.log(2) / Math.max(all, 1e-9)), width = p.width * 0.5e-9 / Math.sqrt(-Math.log(edge));
      return { prims: [{ kind: 'ctl', n: 2, act: 'soa', peak: p.peak * 1e-9, width, slices, h0: all / slices, l: p.loss * e / slices, pSat: p.psat * 1e-3, tau: p.tau * 1e-12, alpha: p.alpha, mix: p.fwm !== 'off', eps: p.eps, nsp, band: p.band * 1e9, response: p.tau * 0.2e-12 }], ext: [[0, 0], [0, 1]] };
    },
    svg: () => box(30, 20) + '<path class="lead" d="M-40 0H-13M15 0H40"/><path class="ink" d="M-13 -13L15 0L-13 13Z"/><path class="ink dim" d="M-7 0H3M-2 -5V5"/>'
  };
  PARTS.xpm = {
    name: ['Nonlinear phase', 'Doğrusal olmayan faz'], tag: 'NL', w: 30, h: 20, ports: ctlPorts, optic: true,
    params: [num('ppi', ['Control power for 180°', '180° için kontrol gücü'], 'mW', 1, 0.001, 100000, 0.001, true), RESPONSE, INSERT],
    note: ['Control light delays the phase of the signal in proportion to its power, as in cross-phase modulation. The control light is absorbed. The effect of the signal on itself and power-dependent loss are not included.', 'Kontrol ışığı, gücüyle orantılı olarak sinyalin fazını geciktirir (çapraz faz modülasyonu). Kontrol ışığı soğurulur. Sinyalin kendi üzerindeki etkisi ve güce bağlı kayıp hesaplanmaz.'],
    short: p => 'Pπ = ' + fmt(p.ppi) + ' mW',
    expand: p => steer(p, 'phase', { pPi: p.ppi * 1e-3 }),
    svg: () => box(30, 20) + ctlLead + '<path class="lead" d="M-40 0H-22M22 0H40"/><path class="ink" d="M-22 0C-17 -14 -12 -14 -7 0S3 14 8 0S18 -14 22 0"/><path class="ink dim" d="M-16 0C-11 -14 -6 -14 -1 0S9 14 14 0"/>'
  };
  for (const k in PARTS) PARTS[k].defaults = Object.fromEntries(PARTS[k].params.map(q => [q.key, q.def]));
  root.PCL.parts = PARTS;
})(globalThis);
