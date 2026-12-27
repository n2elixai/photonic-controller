# Photonic Controller

**Open it: https://controller.opphlab.com** · Made by [OpPhLab](https://www.opphlab.com)

![A ring resonator chip, its board and the measurements](img/preview.jpg)

A photonic chip in the browser: draw a circuit, get its layout and GDS file, see the light on the chip, and run detector, amplifier, converters and heater with your own program. No installation, no build step, no server code. Open source (MIT).

Run it on your computer: `python3 serve.py 8770`, then http://localhost:8770. Twelve languages. Tests: `node --test tests/*.test.js` (Node 22 or newer). Folder to upload: `node paket.mjs https://your-address` writes `yayin/` and `yayin.zip`; the server must use https and send `.js` as JavaScript, and a content security policy must allow `unsafe-eval` (the user's program).

1. **Scheme**: the drawing, values on the left.
2. **Layout**: automatic placement, layers, rule check, ruler, GDS file. The light on the chip is *drawn* from the circuit model's amplitude, phase and arrival time; Maxwell's equations are not solved for the whole chip. Crests are shown far slower than they are.
3. **Magnifier**: one coupler, *solved* (2D FDTD on the graphics card, WebGPU), fed with the amplitudes that reach it in the circuit.
4. **Live chip** (`#canli`): ready chips with sensors, electronics and a processor, see below. It runs four ready chips, or the circuit of the scheme when that is one Mach-Zehnder with one phase shifter or one ring (`src/scheme.js`).

## Results

| Criterion | Compared with | Result |
|---|---|---|
| GDS opens correctly | KLayout 0.30.14 engine (Python module, not the desktop window), `verify/klayout_check.py` | three chips read; no space below 199 nm, none below 1.5 um outside couplers; arm difference from the drawn area 99.994 for 100, 2.999 for 3, -59.996 for -60 um |
| Layout and scheme agree | circuit engine with the drawn lengths | 0.5 points at most for the interferometer (loss of the added length), 0.7 for three couplers |
| Light on the chip = engine | same, 28 wavelengths, 3 circuits | below 1e-6 |
| Magnifier is smooth | M4, pane in view | 60 pictures/s, 992 steps/s; steady after 15 s |

Parts behind it:

| What | Compared with | Result |
|---|---|---|
| Supermode splitting, 500 x 220 nm, gap 200 nm, 3D (`verify/coupler.mjs`) | Tidy3D notebook "Broadband directional coupler", 2.4591626 - 2.4382152 = 0.0209 (from a search extract) | 0.0205 |
| Flat model, two indices fitted to 3D neff and the 200 nm splitting (`verify/calibrate.mjs`) | 3D at 300 and 400 nm, not fitted | 0.00844 / 0.00852 and 0.00352 / 0.00359 |
| Coupler for 50 % (`verify/flat.mjs K DX [PHASE]`) | design value | across 51.1, 51.7, 51.4 % at 40, 25, 20 nm cells; about 1 % lost |
| 10 % and 90 % | design value | 10.2 and 88.0 % |
| Two inputs, +90, 0, -90 degrees | ideal | 98.7/0, 49.3/49.3, 0/98.7 |
| Second coupler of the interferometer, on screen | engine 93.7 / 6.3 % | 92.8 / 6.3 % |
| Graphics card against plain JavaScript (`app/selftest.html`) | field after 1000 steps | 1.2e-6 of 1 |

Ring (`src/ring.js`), example R 10 um, 5 % and 5 %:

| What | Compared with | Result |
|---|---|---|
| Length and gaps in the GDS | KLayout engine | 62.829 for 62.832 um; both gaps 0.2000 um; second ring 125.671 for 125.664 um, 0.2000 and 0.2670 um |
| Power on the chip | circuit engine, 7 rings, 116 wavelengths each | below 1e-6 |
| Build-up lap by lap | sum added term by term, 40 laps | same; steady value 18.9 times the input power |
| Coupling in one pass (`verify/ringflat.mjs K R DX`) | design 5 % | 2D solver 5.08 and 5.15 % at 40 and 25 nm cells; graphics card 5.13 % |
| Round ring, 200 nm gap | design 1.23 % | 1.28 % |
| 20 % at R 20 um; 1 % at R 10 um | design value | 20.0; 1.04 % |
| Both inputs, ring filled, on screen | engine 0.0 / 100.0 % | 0.2 / 98.4 % |

## Programmable chip (tab "Canlı çip")

Open http://localhost:8770/#canli (`loop.html` leads there). `app/main.js` loads `app/loop.js` when the tab is first opened; the simulation waits while another tab is open. Element ids of this part start with `l-`. Three chips can be chosen (`src/chips.js`): a ring, and a Mach-Zehnder with two 50 % couplers, a heater in the lower arm and an upper arm that is 90 um longer, and a network of three such Mach-Zehnders (`src/tree.js`) that sends one input to one of four outputs, with three heaters and four sensors. The drop port of the ring or the lower output of the Mach-Zehnder ends in a sensor: photodiode, phototransistor, PbS cell (infrared LDR) or CdS cell (ordinary LDR), chosen on screen (`src/detectors.js`); amplifier, ADC, a processor that runs the user's JavaScript, DAC and heater close the loop. Physics in `src/loop.js`, ready programs in `src/programs.js`, simulation in a worker (`app/loop.worker.js`), solid picture in `app/scene.js`.

| What | Compared with | Result |
|---|---|---|
| Power against heater phase | circuit engine, 3 wavelengths, 168 phases each | below 1e-6 |
| Shift of the resonance | lam dn/dT / ng | 71.6 pm/K, within 0.5 pm/K |
| Heater warm-up | exponential in closed form | within 2 % |
| Lock program, 3 noise seeds | highest power | above 97 % after the search, after a 2 K jump and after losing the light; never below 90 % in a drift of 5 K in 8 ms |
| Same lock program with phototransistor / PbS cell, 3 seeds | highest power | 99.3 % / 99.1 % after the search, 99.3 / 98.7 % after a 2 K jump, 98.6 / 97.4 % after losing the light |
| PbS cell with a control step of 10 us instead of 100 us | highest power | only 89 %: the cell (200 us) is too slow |
| CdS cell | - | the program reports that the sensor does not see the light |
| Mach-Zehnder, power against heater phase | circuit engine, 3 wavelengths, 141 phases each | below 1e-6 |
| Mach-Zehnder, heater | 4.36 V and 24.77 mW for pi | within 1 % |
| Mach-Zehnder, switch program, 3 sensors | highest power | above 99.8 % on, below 0.1 % off |
| Mach-Zehnder, hold at half, ambient +2, +6, -1 K | wanted signal | within 0.02 % (mean) |
| Mach-Zehnder, fixed voltage, 8 K warmer | highest power | from 50 to 23 % |
| Network, four outputs | circuit engine with all three Mach-Zehnders, 3 wavelengths, 4 settings | below 1e-6 |
| Network, guides and metal | rules | guides 7.5 um apart, bends 5 um; metal of different nets 4 um apart, one layer |
| Network, chosen output held, photodiode / transistor / PbS, ambient -4 to +8 K, with heat leak | best possible (96.6 % of the laser, arms 32 um apart) | above 99 % |
| Network, tour without correction, with heat leak | best possible | 97.8 to 100 %, up to 1.7 % of the laser at a wrong output |
| Network, 8 K warmer without correction | best possible | 83 % |
| Circuit of the scheme on the live chip, heater in either arm, other couplers, two rings | circuit engine, share of the two outputs | within 1e-3; the ready programs lock above 95 % of the best |
| Lock on narrow rings (R 10 and 40 um; photodiode, phototransistor, PbS), also after a 1 K jump | highest power within reach of the heater | couplings 5 to 0.5 %: 98 to 100 % (the earlier program: 63 % at worst with a photodiode); 0.2 %: 93 % at worst; 0.1 %: 88 % at worst, there one step of the 12-bit DAC is a tenth of the line or more |
| Three rings on one guide, three colours (`src/row.js`): each colour at each sensor and at the end | circuit engine with the three rings in one circuit, 3 heater settings | below 1e-12 |
| Search and lock of the three rings; ambient 0, +4, -8 C; photodiode, phototransistor, PbS | highest power each ring can get | 98 % at 0.1 mW per colour, 97 % at 0.3 mW |
| Fabrication shift (`shifts`, `rowNeed` in `src/row.js`), chips 1-26 | the program run on each chip | all three colours found wherever the heaters reach them (12 of 26); on the others after the laser is set. Over 5000 chips the heaters reach in 41 % with fixed lasers, in all with the laser set |
| GDS of the live chips with metal (`src/metal.js`, `verify/klayout_live.py`) | KLayout engine, seven files | router metal at least 5 um wide and 8 um apart; N++ strips at least 5 um apart; no shorts, each pad on one line; every heater and sensor reaches two different pads; arms 362.731 for 362.742 um |
| Light heats the ring (`src/self.js`, `verify/selfheat.mjs`) | measured map of a ring that pulses by itself, 91 points (Borghi et al., arXiv 2012.05989, Fig. 2a); no constant fitted | 73 % of the points right; 93 % if all of the loss becomes heat; the authors' own model 89 %. Warming 0.357 K m/W, plain conduction 0.364 |
| Heat leak | uniform warmth must act like the ambient | within 1e-6 um |
| Power for pi with the leak to the other arm | 33.9 mW without | arms 12 um apart: 45.5, 32: 41.5 (used), 64: 38.6; beyond 32 um the source has no measurement |
| Chip size, arms 8 -> 32 um apart | - | Mach-Zehnder 281 x 67 -> 318 x 83 um, network 546 x 199 -> 619 x 239 um; with 5 / 8 um metal the network is 627 um wide |
| Fixed voltage, 5 K warmer | highest power | below 10 % |
| Endless loop in the program | on screen | stopped after 2 s, page stays usable |

Heater resistance: the current crosses the guide, contact to contact, through 3.5 um of N++ and 2.25 um of N slab on each side and 0.5 um of guide; almost all of it is the N slab. Not in it: contact resistance and the rise with temperature (not in the sources). The source device, solved in the shape of its figure without contacts, gives 671 ohm, measured 769 ohm, so ours is rather a lower limit. The ring keeps the 450 ohm of its source: that metal heater has another shape than the one drawn here.

Power for pi (`verify/heater.mjs`): potential and heat solved in 3D for the source device (shape read off its Fig. 1(b)) and for ours. Film conductivity 56 W/mK for 90 nm and 78 for 220 nm, read off arXiv 1610.01530, Fig. 6 (measured on undoped membranes); oxide 1.38 W/mK, 2 um of oxide below and above (assumptions, not stated by the source).

| | Solved | Measured |
|---|---|---|
| Source device, resistance | 671 ohm | 769 ohm |
| Source device, power for pi | 19.2 mW | 24.77 mW |
| Ours, power for pi | 26.3 mW | - |

The solution alone is 22 % low, about half of it for the contacts that it leaves out. The ratio of the two devices hardly depends on that: 1.30 to 1.39 with the film conductivity 30 % lower or higher, 3 um of oxide, or metal on the contacts. The program therefore uses 24.77 mW x 1.37 = 33.9 mW, before the leak. The driver gives up to 77.5 mW (assumption), so that the largest warming, and with it the light and the programs, stay as they were. The time constant is still the 1.22 us of the source: the solution gives 2.4 us for that device, too far off to be trusted, and 1.5 times as much for ours. The lock of the Mach-Zehnder was tried with 1.84 us and holds. So was the network, unchanged: chosen output on average 96.6 % of the laser power (photodiode) and 96.5 % (phototransistor) with 1, 1.5 and 5 times the time constant, 6 noise series, ambient steps up to 9 K; PbS cell the same with 1.5 times. Even 40 times (49 us) costs under 0.2 points; switching to 90 % then takes about 110 us instead of 10. The delay of the heat to the neighbours was left as it is.

The three rings were tried with a slower heater too (ring heater 5 us, so 7.5 us), programs unchanged. With 1.5 times: share of the best at least 0.97 with weak light, 16 chips with fabrication shifts, and the same as with 5 us in strong light (0.3 to 1 mW). After an ambient jump all three colours come back; 100 random jumps within +-8 K per sensor: median 1.1 ms (photodiode) and 0.6 ms (phototransistor), longest 5.1 ms, with 5 us 4.6 ms. These figures are from the program before the next change.

With 1.8 times (9 us, the ring with undercut in Coenen et al.) and the phototransistor, 12 of 106 jumps from +4 to -8 K locked one ring on the wrong spot for about 8 ms. Cause: when ring 0 searched again, the least signal that counts as a colour was set back to 10 mV for all rings, and a ring further on, searching at the same time, took a crumb of light for its colour. Now only ring 0 uses the low limit. After that 0 of 106, and none with 1, 1.5 or 3.6 times. 70 random jumps with 1.8 times, new against old program: photodiode 90 % back within 1.4 ms instead of 2.8, longest 2.9 instead of 3.6; phototransistor 1.5 instead of 2.9, longest 4.5 both. The light held did not change (16 shifted chips, strong light, all sensors). Making the later rings wait for their turn also cured it, but tripled the usual time with the photodiode. PbS cell: one noise series only.

Three rings: lasers at 1550.0, 1551.6 and 1553.2 nm (200 GHz apart, equal power: assumption), rings 100 um apart, radii 10.001, 10.019 and 10.037 um so that each cold ring rests 0.7 nm below its colour. Fabrication moves the cold rings: the whole chip together, standard deviation 5.38 nm (Su et al., OFC 2014, Th2A.55: rings of 3 um radius, 400 x 220 nm, 54 dies of a 300 mm wafer), and neighbouring rings within 0.66 nm of each other (Krishnamoorthy et al., IEEE Photonics J. 3, 567, 2011; read in the abstract only). Normal and even distributions, and using the values for a 10 um ring, are assumptions; coupling and loss do not vary. The heater is limited to 60 K = 4.2 nm = 42 mW as its source states (arXiv 2409.06604, Sec. IV), less than half of the 9.1 nm between two resonances of a ring, so heating alone cannot save every chip. The GDS file holds the design, not the shift. Heat reaching the neighbour (2 %) is extended from a doped heater beside a straight guide, not measured for rings. Red, green and blue on the screen only tell the infrared colours apart. At 1 mW a colour the top falls to 88 % and just above it, on the hot side, the light drops from 78 to 46 % and pulses by itself. The programs of this chip come up from the cool side; when the light stays below 80 % of what the search found, they go back 0.08 nm to the cool side and climb again. 44 cases each (5 chips, 2 noise seeds, ambient -3 to 5 K) at 0.1, 0.7 and 1 mW: mean light never below 97 % of the top; before, the program that takes one colour lost it in 32 of 44 at 1 mW and in 24 of 44 at 0.1 mW, mostly because its search started over without end. An amplifier at its supply (3.3 V) hides the top from any program. The screen therefore lowers its resistor (`fitRf`, `src/detectors.js`) until the brightest light stays 10 % below the supply, and lets it rise again, up to the value asked for, when the light gets weaker. The program is not restarted. Simulated for all four chips with photodiode, phototransistor and PbS, laser 0.1 -> 0.3 -> 1 -> 0.1 mW: at 1 mW the light stays on the best level the chip allows (87 to 100 % of the weak-light top); with a fixed resistor it was 29 to 94 %. A real amplifier would need switchable resistors: assumption.

Limits: the light is taken as settled at every moment (it needs about 20 ps, the heater 5 us). The device values are published ones (below) but from different devices; amplifier, ADC, DAC and noise values are assumptions. In the Mach-Zehnder the driver raises the DAC voltage 1.95 times (assumption, 3.3 V is not enough), and the 0.23 dB loss of the doped heater is left out. Heat that leaves a heater (`src/heat.js`) warms the other arm and the neighbouring Mach-Zehnders; its size is an upper limit, because the source gives no value for the heated guide itself and 1 um is taken for it. Beyond 32 um it falls as 1/d and arrives after d^2/4D (assumptions). The ring has no such heat map. Wavelength noise of the laser is not calculated; the photodiode is a responsivity and a dark current. The transistor's excess noise is left out, and outside 5 to 375 uW its curve is extended. The PbS cell is taken as linear far above the light level of its data sheet, where a real cell gives less; it is not part of the chip, all light is taken to reach it. The amplifier holds each sensor at a fixed voltage. Heights are stretched, the electronics are not to scale.

Device values, checked 25 December 2026:

| Value | Was | Now | Source | Read |
|---|---|---|---|---|
| Heater resistance | 1000 ohm | 450 ohm (nominal) | arXiv 2409.06604, TiW 2 um above a ring of 10 um radius, 500 nm wide, 220 nm silicon with a 90 nm slab (ours has none) | text |
| Heater efficiency | 148 pm/mW | 100 pm/mW, 1.395 K/mW | same, measured; about 70 to 160 pm/mW in other work | text |
| Time constant | 5 us | 5 us | Coenen et al., Photonics 11, 603 (2024), Table 2: ring without undercut, converted from measurement; with undercut 9 and 18 us | text |
| Photodiode | 1 A/W, 5 nA | 0.95 A/W, 6 nA at -1 V | Going et al., Opt. Express 23, 11975 (2015) | text |
| Mach-Zehnder heater | - | 61.6 um, 769 ohm, 24.77 mW for pi, 130 kHz, hence 1.22 us and 2.62 K/mW | Harris et al., arXiv 1410.3616: doped silicon, oxide cladding, 220 nm silicon, unequal Mach-Zehnder | text; the 2.69 us in its table is 0.35 / 130 kHz, a rise time, not the time constant |
| Mach-Zehnder and network heater, resistance | 769 ohm (the source's own shape) | 534 ohm, from the drawing: `ohms`, `src/metal.js` | N 7 kohm and N++ 58 ohm per square, Baehr-Jones et al., arXiv 1203.0767, Sec. 2, measured in partly etched silicon of the same OpSIS process as Harris; guide against slab 3.87 / 13.6 as Harris measured for P, taken over for N | text; same value measured from the GDS file by KLayout |
| Heat against distance | none | 1, 2, 4, 8, 16, 32 um: 6.0, 4.0, 2.15, 0.93, 0.51, 0.36 rad | same, Fig. 4(c), doped silicon resistor beside a guide | read off the plot, about 5 % |
| Phototransistor | - | 13.6 A/W at 5 uW, 10 at 10, 7.2 at 25, 5.0 at 45, 3.35 at 90, 2.25 at 180, 1.5 at 375 uW; dark 0.185 mA; 1.5 V | same, Fig. 7, NPN 8 um | read off the plot, about 5 % |
| PbS cell | - | 0.8 Mohm, 200 us, 8e5 V/W at 2.4 um (50 V, 1 Mohm in series) | Laser Components PB25 data sheet (preliminary), 1 x 1 mm | table; value at 1550 nm and at 3.3 V computed by us, times 1550/2400 |
| CdS cell | - | 1 Mohm dark, peak 540 nm, curve ends near 800 nm | Senba GL55 series data sheet (GL5528) | table and plot; response at 1550 nm set to zero |
| dn/dT of silicon | - | 1.8e-4 /K | Komma et al., APL 101, 041905 (2012) | only through a paper that cites it |
| dneff/dT | 2.0e-4 /K | 1.94e-4 /K, 71.7 pm/K | computed with our 3D solver, `verify/thermal.mjs` | arXiv 2609.36690 cites 80 pm/K for silicon |

The GDS button on the live tab writes the chip on screen: guides, doped heater (slab 2/0, N 20/0, N++ 24/0) or metal heater (11/0), contacts 40/0, router metal 12/0, pad openings 13/0, germanium 5/0. All numbers except germanium are from the SiEPIC EBeam kit's own layer file; that kit has no germanium, 5/0 is gdsfactory's generic number. Router metal is 5 um wide and 8 um apart, as the kit's standard rules and Applied Nanotools ask. Not a file to send to a foundry: sensor and heater are outlines without a foundry's own cells, the source heater is p-doped while the kit only has N layers, lines cross guides on the assumption of thick oxide between them. An LDR is a separate part: only its lines are written.

Bond pads (`fanOut`, `src/metal.js`): in the file each small pad of the screen runs to a 100 x 100 um pad with a 90 x 90 um opening. Rules followed: one centred row, 150 um pitch, 50 um from the lower and side edges, at least 50 x 70 um (Tyndall, Photonics Packaging Design Rules 1.7, 2024, https://europractice-ic.com/wp-content/uploads/2024/11/Photonics-Packaging-Design-Rules-Ver-1.7-Sep-2024.pdf, p. 14-15); opening 5 um inside the metal, lines at least 5 um wide and 8 um apart (Applied Nanotools, https://www.appliednt.com/nanosoi/sys/resources/rules/). 100 um is our choice. The chip gets wider (ring 141 -> 650 um, Mach-Zehnder 318 -> 650, network 627 -> 1550, three rings 341 -> 1850 um); the edge tapers move out with it on a straight guide of 0.17 to 0.75 mm a side (0.03 to 0.15 dB at 2 dB/cm, not in the calculation; the network has only the input). Inside the chip the lines follow the same 5 / 8 um. For that the sensor became 17 um long (was 10; the light and current model does not use its length), the rails of the doped heater moved from 3 to 6.5 um beside the guide on an 18 um wide slab (resistance from this shape: 534 ohm, see the table of device values), and the metal of a ring heater goes on past the arc where a small ring leaves less than 8 um. N++ strips are 5 um apart (kit rule). Arms closer than 12 um leave no room for this: the screen does not go below 12, and a Mach-Zehnder from the scheme now has its arms 32 um apart like the ready one (chip 286 x 70 -> 323 x 85 um, less power for pi, 15 %). Closed guide ends taper to 100 nm. The screen keeps the small pads and says so.

The light in a ring acts on the ring: absorption (1.9 /m and two-photon, measured by Gil-Molina et al. 2018) heats it, free carriers shift the line the other way and absorb more. Best light a heater setting can give, against no such effect: 5 % couplers 0.998 at 0.1 mW and 0.88 at 1 mW; 0.5 % couplers 0.98 at 0.02 mW, 0.74 at 0.1 mW with a sudden drop beside the peak, where a plain peak search falls off again and again (mean 0.39). After two sudden drops the lock program stays beside the drop at 95 % of the last light before it (mean 0.69, no more falls, also through a 1 K jump and a 2 K drift). Weak spots: with the transistor and 2 % couplers at 0.3 mW it holds 0.72 where falling again and again gave 0.77; at 1 mW it can still lose the light (0.07 in the worst case). Not known: how much of the loss is heat in a given ring (1.9 /m up to all of it), and whether carriers from one-photon absorption live long (taken as heat only). Warming per length is taken from one ring of 7 um radius. Mach-Zehnder arms are not treated: the light passes once.

Tests: `node --test tests/*.test.js`. KLayout check: `node verify/make.mjs`, then `.venv/bin/python verify/klayout_check.py`. Live chips: `node verify/make_live.mjs`, then `.venv/bin/python verify/klayout_live.py`.

## Board, circuits and blocks

A bond wire goes from each pad of the chip to a landing pad on the board; gold tracks lead from there to the packages and between them (`src/packages.js`, `src/board.js`). The tests check for every ready chip that no two tracks touch and none runs below a package. The board is not to scale and is not written to the GDS file.

Click a package, or a button below the chip: its circuit opens (`src/electronics.js`, drawn by `src/schematic.js`), solved by nodal analysis in time steps (`src/spice.js`).

| Circuit | Solved | Taken as ideal |
|---|---|---|
| Amplifier | current source, Cin 5 pF, Rf, Cf, one-pole amplifier (100 MHz), supply limits | noise is not in the circuit |
| ADC | source resistance, switch, 5 pF, 0.5 us of sampling | comparator and logic |
| DAC | R-2R ladder of all bits, 20 pF, follower (10 MHz) | equal resistors |
| Driver | amplifier, square-law transistor, feedback, heater | no heating of the transistor |

All these are textbook circuits with assumed values, not products. The loop on the chip does not run the solver: it uses the rules of the circuits (current x Rf with one pole, bits, filling of the ADC capacitor, gain and ceiling of the driver) with the same settings. The tests compare rules and circuits. Conversion and settling times are not added to the loop, whose 2 us of delay stay an assumption.

**Own circuits.** "Devreyi düzenle" turns each of the four circuits into a drawing board (`src/free.js`, `app/draw.js`): add resistors, capacitors, n-channel and p-channel transistors, amplifiers, ground and supply; move, turn, flip, remove; draw wires; change values; undo; go back to the ready circuit. Input, output, heater, sampling switch and DAC bits belong to the block and stay. A transistor has a threshold (0.05 to 5 V) and a current factor k (0.01 to 10000 mA/V2; above the threshold I = k/2 (Vgs - Vt)2, square law, no channel-length effect, no body effect, no capacitance of its own). Click a wire for its voltage. A moved part keeps its connections; wires drawn by the program touch nothing else. Drawings are kept in the browser for each chip.

The box beside the buttons holds the ready circuit and eleven examples (`src/examples.js`): amplifier that shoots over, is slow or oscillates; ADC with a divider, a noise filter or a buffer; DAC with a slow output or a wrong highest bit; driver that oscillates, has a p-channel transistor or no amplifier. `tests/examples.test.js` checks that each does what its name says.

A changed circuit runs in time beside the loop (`src/live.js`: second order in time, steps that halve themselves, one copy for each channel), so overshoot and oscillation reach the ADC and the heater; the heater warms with the mean of the squared voltage. DAC -> driver and amplifier -> ADC pass whole waves; the light follows in steps of 0.25 us, so an oscillation faster than that reaches the light only as its mean. The time plot shades everything between two calls of the program. The panel says when a circuit does not settle. Amplifier noise uses the measured gain with the same formula. The ADC circuit runs all the time: its switch is closed in the last 0.5 us before the program is called and open in between, so a filter before the switch works as drawn. The noise of the amplifier passes through this circuit as noise of one pole (`bw`), and a filter lowers it. Further readings in the same call, and readings in setup(), sample again for 0.5 us while the chip stands still. Circuits that were not changed keep the simple rules. The tests compare with very small steps of the other solver and with the overshoot formula. A circuit that cannot be solved is left out: the chip runs with the ready one and the panel says so.

Double-click the processor: text or blocks. Blocks (`src/blocks.js`) become JavaScript; "wait" hands over to the chip, so the text is a generator. Text does not turn back into blocks.

## Languages

Twelve: English, Turkish, Chinese (simplified), Hindi, Spanish, Arabic, French, Bengali, Portuguese (Brazil), Indonesian, German, Japanese. The list at the top right switches, the browser remembers it. At the first visit it is the first of the browser's languages that is in the list, else English (`first` in `src/lang.js`); any Chinese gives simplified Chinese, any Portuguese that of Brazil. **All lists were written by Claude; no native speaker has read them yet.** The screen says so in every language but Turkish.

- The Turkish text in the source is the key: tx`...` (`src/lang.js`) looks it up in `src/words/<code>.js`, loaded when the language is chosen. A word missing in a list comes in English.
- Ready programs exist once, in Turkish; `translate` (`src/programs.js`) replaces comments, printed words and names (names are English in all other languages). The browser keeps a ready program by its name (`@lock`), your own program as its text; your own text is never translated.
- Digits are 0-9 everywhere; decimal mark and per cent sign follow the language. Arabic runs right to left; drawings, charts and code stay left to right.
- Names inside the GDS file and the addresses after # do not change.
- `tests/lang.test.js` checks every list: nothing missing or left over, same numbers and places, own script, ready programs with the same code. That the programs drive the chips exactly alike is run for English, Arabic, Japanese and German against Turkish, one chip each.
- Another language: a list like `src/words/en.js`, entered in `LANGS` and `TAG`.

## How it places

One laser, one to three couplers in a row, two arms between them (guides, at most one phase shifter each), detectors. Coupler gap and length follow from the wanted share. The shorter arm sets the distance; the other gets loops of 5 um bends. When the lengths do not fit, both arms grow by the same amount and the screen says so. A single ring between two guides is drawn round if 0.2 um is enough for the coupling, otherwise as a racetrack with the same circumference. Several rings, rings together with couplers, crossings, mirrors, modulators and gates are refused with a message.

## Limits

- The magnifier is 2D. Its two indices are fitted, so agreement of a 200 nm coupler with 3D is partly built in; other gaps, bends and loss are not proven. No 3D simulation of the whole coupler and no measured chip was compared.
- Coupler share changes with the wavelength in the spectrum and in the light on the layout (`src/spectrum.js`, `vary` in `src/wave.js`; the entered share is for 1550 nm, limits 1500 and 1600 nm, beyond them it stays). The magnifier, the live chip and the plain circuit engine keep the share of 1550 nm. The drawing uses 1550 nm only. The numbers (`verify/coupler_colour.mjs LAM`, the 3D solver of `coupler.mjs` with the dispersion of silicon and oxide, bends included, 2026-12-26):

  | Share at 1550 nm | 1540 | 1545 | 1555 | 1560 nm |
  |---|---|---|---|---|
  | 5 % | 4.57 | 4.78 | 5.23 | 5.47 |
  | 50 % | 46.6 | 48.3 | 51.8 | 53.5 |
  | 90 % | 86.5 | 88.3 | 91.6 | 93.1 |

  The coupling phase grows 0.44 % per nm at the 50 % coupler. Against a fixed share, the four ready circuits change from 1540 to 1560 nm by at most 0.40 points (interferometer), 0.27 (nearly equal arms), 3.6 (three couplers) and 4.5 points (ring, on the steep side of a line, with its own couplers). Checks: at 1550 nm the solver returns the numbers of `src/device.js`; group index 4.19; cells of 20 and 10 nm move the 50 % coupler by 1.3 and 0.3 points as a whole, not its slope; an effective index calculation that shares no code with the 3D solver gives 0.46 against 0.50 % per nm for the splitting at 200 nm. A review (arXiv 2302.13177, p. 18) gives a field coupling of 0.263 to 0.314 from 1530 to 1565 nm for a straight coupler of the same size: 20 % more phase, here 16 %. The difference is not explained. No measured coupler was compared.
- Our own rule limits (1.5 um, 5 um, 0.2 um), not those of a foundry. Layer numbers are from the SiEPIC EBeam kit's layer file, except germanium.
- The magnifier shows only the coupling region of a ring; the whole ring was never solved. The index in a bend counts as in a straight guide, so a real ring resonates at a slightly different wavelength.
- Bends count as straight guide; edge tapers and the heater are placeholders without contact pads. Outputs are 25 um apart, a fibre array needs 127 um.
- The magnifier needs WebGPU; without it that tab says so and the other three work. Without WebGL 2 the light on the layout and the live chip's 3D picture are missing, the rest works. Both tried by switching the features off in Chromium. Firefox 160 on a Mac, headless, runs the whole page (`verify/firefox.mjs`); it had no WebGPU there. Not tried in Safari or on a computer without a graphics card.
- When the page is in the background the browser slows it down.

WaveDude (GPL-3.0) was the model for the look of the wave; none of its code was read or used. `vendor/circuit` is a copy of Photonic Circuit's engine; `verify/vector.js` comes from waveguide-lab.

## Licence

MIT, Copyright (c) 2026 OpPhLab (`LICENSE.txt`); it covers `vendor/circuit/` too, which comes from OpPhLab's Photonic Circuit. No warranty; the GDS is not ready for fabrication. Layouts you download and programs you write are yours.
