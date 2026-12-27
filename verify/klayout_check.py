"""Opens the GDS files with KLayout's own engine and measures them, without using any of our code."""
import json, klayout.db as k
want = json.load(open('out/expect.json')); W = 0.5
for name, w in want.items():
    ly = k.Layout(); ly.read(f'out/{name}.gds'); top = ly.top_cell(); u = ly.dbu
    si = k.Region(top.begin_shapes_rec(ly.layer(1, 0))); m = si.merged()
    print(f"== {name}: top {top.name}, cells {[c.name for c in ly.each_cell()]}, dbu {u}, box {top.dbbox()}")
    print('  separate silicon pieces', m.count(), '| polygons not simple', sum(1 for p in si.each() if not p.is_box() and k.Region(p).merged().count() != 1))
    print('  narrower than 0.495 um outside tapers', len([e for e in m.width_check(int(.495/u)).each() if not any(t[0]-1 <= e.bbox().center().x*u <= t[1]+1 and abs(e.bbox().center().y*u-t[2]) < 1 for t in w['tapers'])]))
    if 'ring' in w:
        g = w['ring']; body = [p for p in m.each() if p.holes() == 1]; L = body[0].area()*u*u/W; print(f"  closed rings {len(body)}, length {L:.3f} um from the drawing, program says {g['lap']:.3f}, 2 pi R {g['want']:.3f}")
        for y, gap in g['gaps']: # free distance on the axis of the ring, measured with a thin window
            box = k.Region(k.Box(round(g['x']/u)-1, round((min(y,0))/u), round(g['x']/u)+1, round(max(y,0)/u))); free = (box - m).area()/2*u; inner = 2*(body[0].bbox().height()*u/2 - W); print(f"  gap at y {y:.2f}: {free - inner/2:.4f} um, program says {gap:.4f}")
        print('  heater metal pieces', k.Region(top.begin_shapes_rec(ly.layer(11, 0))).merged().count())
    for lim in (0.199, 0.205, 1.5):
        e = [x for x in m.space_check(int(round(lim/u))).each()]; out = [x for x in e if not any(c['x'] <= x.bbox().center().x*u <= c['x']+c['len'] for c in w['couplers'])]
        print(f'  spaces below {lim} um: {len(e)}, of which outside couplers {len(out)}')
    # arm length from its area: cut out by the window between two couplers, above or below the axis
    got = []
    for a in w['arms']:
        lo, hi = (0, 200) if a['y'] > 0 else (-200, 0); box = k.Region(k.Box(round(a['x0']/u), round(lo/u), round(a['x1']/u), round(hi/u)))
        L = (m & box).area()*u*u/W; got.append(L); print(f"  arm {a['stage']} {'top' if a['y']>0 else 'bottom'}: {L:.3f} um from the drawing, program says {a['got']:.3f}, wanted {a['want']}")
    for i in range(0, len(got), 2): print(f"  difference stage {i//2}: {got[i+1]-got[i]:+.4f}, wanted {w['arms'][i+1]['want']-w['arms'][i]['want']:+.4f}")
