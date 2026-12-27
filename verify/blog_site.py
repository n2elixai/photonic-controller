# Puts the curves of blog.mjs into src/blog/controls.json of the website and draws the covers of the articles as HTML pages (1280 x 720). python3 verify/blog_site.py WEBSITE COVER_FOLDER
import json,sys,pathlib
O=pathlib.Path(__file__).resolve().parent.parent/'out'; L,S,H,F,Y=[json.load(open(O/f'blog-{k}.json')) for k in('lock','sensors','heater','self','yield')]
line=lambda n,c,p:dict(name=n,kind='line',color=c,points=p); dots=lambda n,c,p:dict(name=n,kind='dots',color=c,points=p); ch=lambda x,y,xr,yr,s,**k:dict(x=x,y=y,xr=xr,yr=yr,**k,series=s)
thin=lambda p,near:[q for i,q in enumerate(p) if i%8==0 or abs(q[0]-near)<2.5]
def at(d): return next(v for a,v in H['far'] if a==d)
heat=lambda d:round(next((b for a,b in H['meas'] if a==d),0),1)
NPN=[[5,13.6],[10,10],[25,7.2],[45,5],[90,3.35],[180,2.25],[375,1.5]]
GARCIA=['García Echeverría et al., arXiv:2409.06604 (2024)','https://arxiv.org/abs/2409.06604']; COENEN=['Coenen et al., Photonics 11, 603 (2024)','https://www.mdpi.com/2304-6732/11/7/603']; GOING=['Going et al., Opt. Express 23, 11975 (2015)','https://doi.org/10.1364/OE.23.011975']; HARRIS=['Harris et al., arXiv:1410.3616 (2014)','https://arxiv.org/abs/1410.3616']; CODE=['OpPhLab, photonic-controller (MIT)','https://github.com/n2elixai/photonic-controller']
D={
'control-lock':dict(tables=[dict(head=['quantity','value'],rows=[['fsr',round(L['fsr'],2)],['fwhm',round(L['fwhm'],3)],['perKelvin',round(L['pmK'],1)],['perMilliwatt',round(L['pmmW'])],['halfAt',round(L['tHalf'],2)]])],
  charts=[ch('ambient','share',[-8,8],[0,100],[line('fixedVolt',0,L['fixed']),line('lockProgram',1,L['held'])]),ch('time','share',[0,3],[0,100],[line('lockProgram',1,L['trace'])])],sources=[GARCIA,COENEN,GOING,CODE]),
'control-sensor':dict(tables=[dict(head=['sensor','responsivity','dark','held'],rows=[['photodiode',.95,.006,round(100*S['hold']['pd'][0],1)],['phototransistor',[13.6,1.5],185,round(100*S['hold']['pt'][0],1)],['pbs',round(S['pbs'],2),round(S['dark']['pbs']*1e6,1),round(100*S['hold']['pbs'][0],1)],['cds',0,3.3,'noLock']])],
  charts=[ch('lightPower','responsivity',[4,500],[0,14],[line('photodiode',1,S['pd']),line('phototransistor',0,S['pt']),dots('phototransistor',0,NPN)],log=True),ch('step','share',[8,500],[92,100],[line('pbsCell',0,S['period'])],log=True)],
  sources=[GOING,['Laser Components, PB25 series data sheet','https://lasercomponents.com/fileadmin/user_upload/home/Datasheets/lc-lead-salt/pbs-pb25-series.pdf'],['Senba, GL55 series data sheet','https://cdn.shopify.com/s/files/1/0699/1344/4452/files/GL55_Series_Photoresistor.pdf'],CODE]),
'control-heater':dict(tables=[dict(head=['arms','piPower','extra'],rows=[['noLeak',round(H['alone'],1),0]]+[[d,round(at(d),1),round(100*(at(d)/H['alone']-1))] for d in(12,16,32,64)])],
  charts=[ch('distance','heatShare',[0,34],[0,100],[dots('heatSpread',0,H['meas'])]),ch('arms','piPower',[10,66],[30,50],[line('withLeak',0,[p for p in H['far'] if p[0]>=12]),line('noLeak',1,[[12,round(H['alone'],1)],[64,round(H['alone'],1)]])])],
  sources=[HARRIS,['Baehr-Jones et al., arXiv:1203.0767 (2012)','https://arxiv.org/abs/1203.0767'],['arXiv:1610.01530','https://arxiv.org/abs/1610.01530'],CODE]),
'control-selfheat':dict(tables=[dict(head=['model','agreement'],rows=[['partHeat',73],['allHeat',93],['authors',89]])],
  charts=[ch('laserPower','share',[0,1],[0,100],[line('k5',0,F['curves']['5']),line('k2',1,F['curves']['2']),line('k05',2,F['curves']['0.5'])]),ch('detune','share',[-60,60],[0,100],[line('up',0,thin(F['up'],40)),line('down',1,thin(sorted(F['down']),23)),line('weak',2,thin(F['weak'],0))])],
  sources=[['Borghi et al., arXiv:2012.05989 (2020)','https://arxiv.org/abs/2012.05989'],['Gil-Molina et al., Appl. Phys. Lett. 112, 251104 (2018)','https://doi.org/10.1063/1.5023589'],['arXiv:1304.1229','https://arxiv.org/abs/1304.1229'],CODE]),
'control-yield':dict(tables=[dict(head=['laser','chips'],rows=[['fixedLaser',Y['fixed']],['setLaser',Y['set']]])],
  charts=[ch('heaterRange','chips',[0,9],[0,100],[line('threeRings',0,[p for p in Y['reach'] if p[0]<=9])]),ch('spread','chips',[0,5.5],[0,100],[line('threeRings',0,Y['scale'])])],
  sources=[['Su et al., OFC 2014, Th2A.55','https://pmg.mit.edu/documents/2014Su-3.pdf'],['Krishnamoorthy et al., IEEE Photonics J. 3, 567 (2011)','https://doi.org/10.1109/JPHOT.2011.2140367'],GARCIA,CODE])}
json.dump(D,open(sys.argv[1]+'/src/blog/controls.json','w'),ensure_ascii=False,separators=(',',':'))
import math
C='#FF6A45'; B='#7FA0FF'; W='#eef1f8'
def chart(c,x0=620,y0=430,w=600,h=250):
    f=math.log10 if c.get('log') else float; X=lambda v:x0+(f(v)-f(c['xr'][0]))/(f(c['xr'][1])-f(c['xr'][0]))*w; Z=lambda v:y0+h-(v-c['yr'][0])/(c['yr'][1]-c['yr'][0])*h
    o=''.join(f'<path d="M{x0-200} {y0+h*i/4}H{x0+w+60}" stroke="#33292a"/>' for i in range(5))+''.join(f'<path d="M{x0+w*i/5} {y0}V{y0+h}" stroke="#2a2324"/>' for i in range(6))
    for s in c['series']:
        col=[C,B,W][s['color']]
        o+='<path d="M'+'L'.join(f'{X(a):.1f} {Z(b):.1f}' for a,b in s['points'])+f'" fill="none" stroke="{col}" stroke-width="5" stroke-linejoin="round"/>' if s['kind']=='line' else ''.join(f'<circle cx="{X(a):.1f}" cy="{Z(b):.1f}" r="8" fill="{col}" stroke="#191314" stroke-width="3"/>' for a,b in s['points'])
    return o
def ring(x,y,r,c=C): return f'<circle cx="{x}" cy="{y}" r="{r}" fill="none" stroke="{c}" stroke-width="11"/><circle cx="{x}" cy="{y}" r="{r}" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="16 20" opacity=".85"/>'
def bus(y,x1=590,x2=1290): return f'<path d="M{x1} {y}H{x2}" stroke="#8d97b5" stroke-width="10"/>'
heater=lambda x,y,r:f'<path d="M{x-r} {y}a{r} {r} 0 0 1 {2*r} 0" fill="none" stroke="#FFC23A" stroke-width="12" stroke-linecap="round"/>'
art={
'control-lock':bus(330)+bus(110,590,980)+ring(800,220,99)+heater(800,225,58)+f'<rect x="980" y="78" width="70" height="64" rx="8" fill="#2a3152" stroke="{W}" stroke-width="3"/><path d="M1002 92v36l28-18zM1030 92v36" fill="none" stroke="{W}" stroke-width="3"/><path d="M1050 110H1180V170M1180 270V300H930V225H858" fill="none" stroke="#FFC23A" stroke-width="4"/><rect x="1125" y="170" width="110" height="100" rx="10" fill="#2a3152" stroke="{W}" stroke-width="3"/>',
'control-sensor':bus(220,590,760)+''.join(f'<rect x="{800+k*160}" y="150" width="124" height="140" rx="14" fill="#2a3152" stroke="{c}" stroke-width="4"/>'+g for k,(c,g) in enumerate([(B,f'<path d="M832 180v80l58-40zM890 180v80" fill="none" stroke="{B}" stroke-width="5"/>'),(C,f'<path d="M996 180v80M996 210l44-30M996 230l44 30" fill="none" stroke="{C}" stroke-width="5"/>'),('#FFC23A','<path d="M1140 220h12l8-24 14 48 14-48 14 48 8-24h12" fill="none" stroke="#FFC23A" stroke-width="5"/>')])),
'control-heater':f'<path d="M590 220H680C720 220 720 130 760 130H1130C1170 130 1170 220 1210 220H1290M680 220C720 220 720 310 760 310H1130C1170 310 1170 220 1210 220" fill="none" stroke="#8d97b5" stroke-width="10"/>'+''.join(f'<ellipse cx="945" cy="310" rx="{170+k*45}" ry="{24+k*42}" fill="none" stroke="{C}" stroke-width="3" opacity="{.8-k*.18}"/>' for k in range(4))+'<path d="M820 310H1070" stroke="#FFC23A" stroke-width="18" stroke-linecap="round"/>',
'control-selfheat':bus(340)+''.join(f'<circle cx="930" cy="220" r="{112+k*22}" fill="none" stroke="{C}" stroke-width="{20-3*k}" opacity="{.3-.06*k}"/>' for k in range(1,4))+ring(930,220,108,'#FF8A5A'),
'control-yield':bus(330)+ring(720,235,84,'#FF6A45')+ring(935,241,78,'#7CD11E')+ring(1150,238,81,'#5B82FF')}
for k,v in art.items(): open(f'{sys.argv[2]}/{k}.html','w').write(f'<!doctype html><style>body{{margin:0;background:#191314}}</style><svg width="1280" height="720" viewBox="0 0 1280 720"><defs><linearGradient id="f" x1="0" x2="1"><stop offset=".38" stop-color="#0d1118"/><stop offset=".5" stop-color="#0d1118" stop-opacity="0"/></linearGradient><radialGradient id="g" cx=".75" cy=".3" r=".5"><stop offset="0" stop-color="#46211a"/><stop offset="1" stop-color="#191314" stop-opacity="0"/></radialGradient></defs><rect width="1280" height="720" fill="#191314"/><rect width="1280" height="720" fill="url(#g)"/>{v}{chart(D[k]["charts"][0 if k!="control-selfheat" else 1])}<rect width="1280" height="720" fill="url(#f)"/></svg>')
