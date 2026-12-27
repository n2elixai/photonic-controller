"""Live chips with metal, read and measured by KLayout's own engine, without any of our code. Ends with an error if something is wrong."""
import json, sys, klayout.db as k
bad = 0
def say(ok, *t):
    global bad; bad += not ok; print('  ' + ('ok ' if ok else 'BAD'), *t)
for name, w in json.load(open('out/live.json')).items():
    ly = k.Layout(); ly.read(f'out/live-{name}.gds'); top = ly.top_cell(); u = ly.dbu; um = lambda v: round(v/u); print(f'== {name}: {top.dbbox()}, cells {ly.cells()}')
    si, slab, ge, heat, metal, opn, n, npp, via, floor = [k.Region(top.begin_shapes_rec(ly.layer(l, 0))).merged() for l in (1, 2, 5, 11, 12, 13, 20, 24, 40, 99)]
    g, h = w['rule']; say(metal.width_check(um(g)).count() == 0 and metal.space_check(um(h)).count() == 0, f'router metal at least {g} um wide and {h} um apart')
    say(metal.count() == w['pads'] + w['bars'], f"router metal in {metal.count()} pieces, pads {w['pads']}")
    say(all((opn & k.Region(p)).count() == 1 for p in metal.each()) if not w['bars'] else (opn - metal).is_empty(), 'pad openings lie on metal, one for each piece' if not w['bars'] else 'pad openings lie on metal'); say(opn.count() == w['pads'], f'{opn.count()} openings')
    if w['heaters']: say(npp.count() == 2*w['heaters'] and npp.space_check(um(5)).count() == 0 and ((via & slab) - npp).is_empty(), 'N++ strips at least 5 um apart, contacts on them')
    if w['ohm']: # resistance once more, from the file alone: thickness and doping along a cut across each heater
        for i, p in enumerate(slab.each()):
            q = p.bbox(); x = q.center().x; cut = k.Region(k.Box(x-5, q.bottom, x+5, q.top)); v = sorted((r.bbox() for r in (via & cut).each()), key=lambda r: r.bottom); way = cut & k.Region(k.Box(x-5, v[0].top, x+5, v[-1].bottom)); long = lambda r: r.area()/10*u
            got = (long(way & npp)*58 + long(way - npp - si)*7000 + long(way & si)*7000*3.87/13.6) / (q.width()*u); say(len(v) == 2 and abs(got - w['ohm']) < 1, f"heater {i}: {got:.1f} ohm from the file, program {w['ohm']:.1f}")
    # Tyndall packaging rules 1.7 (2024): one centred row, 150 um apart, 50 to 500 um from the edge, at least 50 x 70 um. Applied Nanotools: metal 5 um around the opening
    ob = sorted((q.bbox() for q in opn.each()), key=lambda q: q.left); fb = floor.bbox(); say(all(q.width() >= um(50) and q.height() >= um(70) for q in ob) and len({q.center().y for q in ob}) == 1, f'openings {ob[0].width()*u:.0f} x {ob[0].height()*u:.0f} um, in one row')
    say(all(b.center().x - a.center().x >= um(150) for a, b in zip(ob, ob[1:])) and abs(ob[0].center().x + ob[-1].center().x - 2*fb.center().x) <= 2, 'at least 150 um apart, centred'); say(all(um(50) <= q.bottom - um(5) - fb.bottom <= um(500) for q in ob) and ob[0].left - fb.left >= um(50) and fb.right - ob[-1].right >= um(50), 'pads 50 to 500 um from the edge'); say((opn.sized(um(5)) - metal).is_empty(), 'metal 5 um around every opening')
    tip = [q for q in si.each() if q.bbox().left == fb.left or q.bbox().right == fb.right]; say(sum((q.bbox().left == fb.left) + (q.bbox().right == fb.right) for q in tip) == w['tips'], f"{w['tips']} guide tips end on the edge of the chip"); thin = si.width_check(um(.17)).count(); say(thin == w['stops'], f'silicon below 170 nm only at the {thin} closed guide ends'); low = metal & k.Region(k.Box(fb.left, fb.bottom, fb.right, um(w['fan']))); say(low.width_check(um(5)).count() == 0 and low.space_check(um(8)).count() == 0, 'lines to the pads at least 5 um wide and 8 um apart')
    if w['bars']:
        both = (metal + heat).merged(); b = w['bars']; say(both.count() == 3*b, f'router and heater metal together: {both.count()} pieces (for each ring two of the sensor, one heater loop)'); hp = [p for p in both.each() if not (k.Region(p) & heat).is_empty()]; say(len(hp) == b and all((opn & k.Region(q)).count() == 2 for q in hp), 'every heater runs from one pad to the other')
        say(heat.width_check(um(3)).count() == 0 and heat.space_check(um(3)).count() == 0, 'heater metal at least 3 um wide and 3 um apart')
        say(all(p.bbox().width() >= um(5) and p.bbox().height() >= um(5) for p in (metal & heat).each()) and (metal & heat).count() == 4*b, 'router on heater metal in four places a ring, at least 5 x 5 um')
    else: # each heater joins exactly two pieces of metal through contacts and doped silicon
        for i, p in enumerate(slab.each()):
            v = via & k.Region(p); t = [q for q in metal.each() if not (k.Region(q) & v).is_empty()]; say(len(t) == 2 and v.count() == 2, f'heater {i}: contacts on {len(t)} different pieces of metal'); a = si & k.Region(p); say(a.count() == 1 and (npp & a).is_empty(), 'one guide through it, strong doping stays off the guide')
        say(slab.count() == w['heaters'] and (npp - slab).is_empty() and (n ^ slab).is_empty(), f'{slab.count()} doped heaters')
    say((via - metal).is_empty() and (via - slab - si).is_empty(), 'contacts lie between metal and silicon')
    say(ge.count() == (w['sensors'] if w['own'] else 0) and (ge - si).is_empty(), f'{ge.count()} germanium pieces, on silicon')
    for i, p in enumerate(ge.each()): say(len([q for q in metal.each() if not (k.Region(q) & via & k.Region(p)).is_empty()]) == 2, f'sensor {i}: contacts on two different pieces of metal')
    e = [x for x in si.space_check(um(1.5)).each() if not any(c['x'] <= x.bbox().center().x*u <= c['x']+c['len'] for c in w['couplers'])]; say(not e, f'silicon outside couplers at least 1.5 um apart ({len(e)})')
    say(all((r - floor).is_empty() for r in (si, slab, ge, heat, metal, opn)), 'everything inside the floor plan')
    for a in w['arms']:
        L = (si & k.Region(k.Box(um(a['x0']), um(a['y']-48), um(a['x1']), um(a['y']+48)))).area()*u*u/.5; say(abs(L - a['got']) < .05, f"both arms {L:.3f} um from the drawing, program says {a['got']:.3f}")
print('errors', bad); sys.exit(bad > 0)
