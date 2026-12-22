"""Draws the Ruckus typeface: fat rounded blocks, cut by keyhole slits that end in a ball."""
import sys, math
from shapely.geometry import box, Point, LineString, Polygon
import numpy as np
from shapely import transform
from shapely.ops import unary_union
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
SMALL=len(sys.argv)>2; H=700; S=47 if SMALL else 33; B=64; Z=1.25 if SMALL else 1 # the small cut opens every slit and hole
def blk(w,tl=170,tr=170,br=170,bl=170,x=0,y=0,h=H):
    b=box(x,y,x+w,y+h); q=[]
    for r,cx,cy,sx,sy in [(tl,x,y+h,1,-1),(tr,x+w,y+h,-1,-1),(br,x+w,y,-1,1),(bl,x,y,1,1)]:
        c=box(min(cx,cx+sx*r),min(cy,cy+sy*r),max(cx,cx+sx*r),max(cy,cy+sy*r)); b=b.difference(c).union(c.intersection(Point(cx+sx*r,cy+sy*r).buffer(r,32)))
    return b
def key(*p,ball=B,s=S): # a slit, round hole at its inner end
    ball*=Z
    g=LineString(p).buffer(s,16,join_style=1); return g.union(Point(p[-1]).buffer(ball,24)) if ball else g
dot=lambda x,y,r=B:Point(x,y).buffer(r*Z if 45<r<90 else r,24)
wedge=lambda *p:Polygon(p)
bite=lambda x0,y0,x1,y1:box(x0,y0,x1,y1)
def soft(g,c=26,o=30): return g.buffer(-c,16).buffer(c,16).buffer(o,16).buffer(-o,16)
G={}
def g(ch,shape,*cuts,c=26,o=16): G[ch]=soft(shape.difference(unary_union(cuts)) if cuts else shape,c,o)
W=540; M=W/2
g('A',Polygon([(195,700),(365,700),(560,90),(560,0),(0,0),(0,90)]).buffer(-60).buffer(60,24),key((280,-60),(280,100),ball=54),dot(280,365,62))
g('B',blk(W,80,190,200,80),dot(250,505,56),dot(250,205,64),wedge((620,440),(620,300),(455,368)))
g('C',blk(W,240,190,190,240),key((640,350),(290,350),ball=70),wedge((640,470),(640,230),(400,350)))
g('D',blk(W,80,270,270,80),key((255,460),(255,240),ball=52),dot(255,460,52))
g('E',blk(500,150,90,90,150),key((600,472),(260,472),ball=48),key((600,228),(260,228),ball=48))
g('F',blk(490,150,90,90,90),key((600,455),(270,455),ball=52),bite(265,-50,600,215))
g('G',blk(W,240,190,170,240),key((640,455),(265,455),(265,270),ball=58),key((265,270),(400,270),ball=0))
g('H',blk(W,100,100,100,100),key((M,760),(M,480),ball=54),key((M,-60),(M,215),ball=54))
g('I',blk(232,100,100,100,100))
g('J',blk(480,100,100,220,200),bite(-50,390,225,760),key((215,420),(215,255),ball=54))
g('K',blk(W,100,120,120,100),key((285,760),(265,490),ball=50),key((285,-60),(265,210),ball=50),wedge((640,500),(640,200),(395,350)))
g('L',blk(470,100,100,110,150),bite(255,250,600,760))
g('M',blk(760,150,150,90,90),key((255,-60),(255,330),ball=52),key((505,-60),(505,330),ball=52),wedge((310,780),(450,780),(380,560)))
g('N',blk(560,150,100,150,100),key((200,-60),(200,340),ball=54),key((360,760),(360,360),ball=54))
g('O',blk(570,260,260,260,260),dot(285,350,86))
g('P',blk(W,120,230,200,90),dot(275,455,70),bite(262,-50,640,205))
g('Q',blk(570,260,260,130,260),dot(285,380,80),key((640,30),(400,190),ball=0,s=28))
g('R',blk(W,60,230,80,80),key((235,492),(320,492),ball=0,s=52*Z),key((262,-60),(262,175),ball=48),wedge((660,400),(660,170),(425,285)))
g('S',blk(520,220,130,220,130),key((620,478),(255,478),ball=50),key((-90,222),(265,222),ball=50))
g('T',blk(520,110,110,90,90),bite(-50,-50,142,430),bite(378,-50,600,430))
g('U',blk(W,100,100,250,250),key((M,760),(M,290)))
v=Polygon([(0,700),(540,700),(540,470),(385,0),(155,0),(0,470)]).buffer(-90).buffer(90,24)
g('V',v,key((M,760),(M,350),ball=56))
g('W',Polygon([(0,700),(780,700),(780,430),(690,0),(90,0),(0,430)]).buffer(-90).buffer(90,24),key((262,760),(275,350),ball=52),key((518,760),(505,350),ball=52),wedge((320,-80),(460,-80),(390,150)))
g('X',blk(560,130,130,130,130),wedge((165,790),(395,790),(280,480)),wedge((165,-90),(395,-90),(280,220)),wedge((-90,480),(-90,220),(150,350)),wedge((650,480),(650,220),(410,350)))
g('Y',blk(W,110,110,90,90),key((M,760),(M,470),ball=56),bite(-60,-60,150,250),bite(390,-60,640,250),wedge((-60,340),(-60,240),(155,240)),wedge((600,340),(600,240),(385,240)))
g('Z',blk(520,120,150,120,150),key((-90,515),(255,455),ball=50),key((610,185),(265,245),ball=50))
g('0',blk(540,260,260,260,260),key((270,430),(270,270),ball=58),dot(270,430,58))
g('1',blk(330,170,90,90,90),bite(-60,-60,98,425))
g('2',blk(510,190,220,110,170),key((-90,470),(245,470),ball=52),key((610,235),(262,235),ball=52))
g('3',blk(520,150,200,220,150),key((-90,478),(250,478),ball=52),key((-90,222),(250,222),ball=52),wedge((620,420),(620,280),(465,350)))
g('4',blk(540,120,110,90,150),key((262,760),(262,455),ball=54),bite(-60,-60,285,200))
g('5',blk(515,100,110,220,160),key((620,490),(270,490),ball=50),key((-90,225),(262,225),ball=52))
g('6',blk(530,250,170,220,230),key((630,492),(285,492),ball=46),dot(268,225,66))
g('7',blk(500,130,150,90,90),bite(-60,-60,150,250),wedge((-60,240),(150,240),(225,440),(-60,440)),wedge((385,-80),(640,-80),(640,470)),key((-90,440),(235,440),ball=50))
g('8',blk(530,210,210,220,220),dot(265,500,58),dot(265,205,66),wedge((620,430),(620,300),(470,362)),wedge((-90,430),(-90,300),(60,362)))
g('9',blk(530,230,220,250,170),key((-100,208),(245,208),ball=46),dot(262,475,66))
g('.',dot(105,105,105)); g(',',unary_union([dot(105,105,105),wedge((60,60),(200,80),(70,-120))]),c=12)
g('!',unary_union([blk(220,110,110,80,80,0,265,435),dot(110,105,105)]))
g('?',unary_union([blk(480,190,220,200,100,0,265,435).difference(key((-90,470),(215,470),ball=50)).difference(bite(-60,200,130,390)).difference(bite(345,200,600,330)),dot(238,105,105)]))
g("'",blk(170,85,85,70,70,0,430,270)); G['’']=G["'"]
g('"',unary_union([blk(160,80,80,70,70,0,430,270),blk(160,80,80,70,70,200,430,270)]))
g('-',blk(320,90,90,90,90,0,255,190)); g(':',unary_union([dot(105,105,105),dot(105,470,105)])); g(';',unary_union([dot(105,470,105),dot(105,105,105),wedge((60,60),(200,80),(70,-120))]),c=12)
g('+',unary_union([blk(480,90,90,90,90,0,255,190),blk(190,90,90,90,90,145,110,480)])); g('/',LineString([(100,60),(340,640)]).buffer(88,16)); g('&',blk(560,220,200,110,240),dot(262,500,52),dot(240,215,60),key((660,350),(420,350),ball=40))
def puff(x,y,w): # sides swell a little, like something pumped up
    u=[(X-w/2)*(1+.045*math.sin(max(0,min(1,Y/H))*math.pi)) for X,Y in zip(x,y)]; return [a+w/2 for a in u]
SB=26 if SMALL else 16; names={}; gl={}; adv={}
def draw(p):
    pen=TTGlyphPen(None)
    if p is not None:
        for q in (p.geoms if hasattr(p,'geoms') else [p]):
            for k,r in enumerate([q.exterior,*q.interiors]):
                c=list(r.coords)[:-1]; ccw=r.is_ccw
                if ccw==(k==0): c=c[::-1]
                pen.moveTo(tuple(map(round,c[0]))); [pen.lineTo(tuple(map(round,a))) for a in c[1:]]; pen.closePath()
    return pen.glyph()
gl['.notdef']=draw(blk(400)); adv['.notdef']=(440,0); gl['space']=draw(None); adv['space']=(230,0); names[32]='space'; names[160]='space'
for ch,p in G.items():
    x0,y0,x1,y1=p.bounds; w=x1-x0
    p=transform(p,lambda c:np.c_[puff(c[:,0]-x0,c[:,1],w),c[:,1]]).simplify(1.1); x0,_,x1,_=p.bounds
    p=transform(p,lambda c:np.c_[c[:,0]-x0+SB,c[:,1]]); n='u%04X'%ord(ch); names[ord(ch)]=n; gl[n]=draw(p); adv[n]=(round(x1-x0+2*SB),SB)
    if ch.isalpha(): names[ord(ch.lower())]=n
f=FontBuilder(1000,isTTF=True); f.setupGlyphOrder(list(gl)); f.setupCharacterMap(names); f.setupGlyf(gl); f.setupHorizontalMetrics(adv); f.setupHorizontalHeader(ascent=800,descent=-160)
f.setupNameTable(dict(familyName='Ruckus Small' if SMALL else 'Ruckus',styleName='Regular',uniqueFontIdentifier='Ruckus 1',fullName='Ruckus',version='Version 1.0',psName='Ruckus-Regular')); f.setupOS2(sTypoAscender=800,sTypoDescender=-160,sTypoLineGap=0,usWinAscent=800,usWinDescent=160,sCapHeight=700,sxHeight=700,usWeightClass=900); f.setupPost()
def n(c): return names[ord(c)]
K=[('L','T',-90),('L','Y',-90),('L','V',-70),('T','A',-60),('A','T',-60),('A','Y',-60),('A','V',-60),('V','A',-60),('Y','A',-60),('P','A',-60),('F','A',-60),('T','O',-30),('Y','O',-30),('P','.',-120),('T','.',-120),('Y','.',-90),('V','.',-90),('F','.',-120),('O','T',-20),('R','T',-10),('T','C',-25),('L','O',-15),('7','.',-60)]
f.addOpenTypeFeatures('feature kern {\n'+''.join(f'pos {n(a)} {n(b)} {v};\n' for a,b,v in K)+'} kern;')
f.font.flavor='woff2'; f.save(sys.argv[1])
