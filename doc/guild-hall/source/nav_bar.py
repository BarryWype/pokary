# Draws the hall nav bar strip and its bag and cog icons (pixel art, nearest-neighbour scaled).
# Usage: python3 doc/guild-hall/source/nav_bar.py assets/images/nav assets/icons/nav

import random, sys
from PIL import Image
out=sys.argv[1]; icons=sys.argv[2]
def c(h,a=255): h=h.lstrip('#'); return (int(h[0:2],16),int(h[2:4],16),int(h[4:6],16),a)
HI=c('c49a63'); MID=c('8a6a3f'); MID2=c('7f6139'); LO=c('6e5230'); EDGE=c('4a3520'); OUT=c('070505'); CHIP=c('0f0b0b'); BEV=c('d8b27a'); DENT=c('5a4226'); DENTHI=c('a78354'); SCR=c('a5875a')
# One wide, one-off strip (no tile seams): 256 x 47 art px = 512 x 94 pt, centred in the bar.
W,H=256,47
PAT=c('4f7d68'); PAT2=c('5f8a72'); POL=c('9c7a49'); POL2=c('a8875a'); PLATE=c('7a5d36'); NAIL=c('9aa0a6')
random.seed(11)
im=Image.new('RGBA',(W,H),(0,0,0,0))
put=lambda x,y,col: im.putpixel((x,y),col) if 0<=x<W and 0<=y<H else None
for y in range(H):
    for x in range(W):
        if y<=1 or y>=45: col=OUT
        elif y==2: col=BEV
        elif y<=7: col=HI
        elif y<=33: col=MID if (x*7+y*3)%11 else MID2
        elif y<=42: col=LO
        else: col=EDGE
        put(x,y,col)
# Where thumbs hit: the middle of each slot (four equal slots on a 390 pt phone) is rubbed bright.
slots=[W//2+d for d in (-73,-24,24,73)]
for cx in slots:
    for y in range(12,36):
        for x in range(cx-14,cx+15):
            d=((x-cx)/14)**2+((y-24)/12)**2
            if d<0.35 and (x+y)%3: put(x,y,POL2)
            elif d<1 and (x*5+y)%4==0: put(x,y,POL)
# The label and icon band (rows 13-37 around each slot) stays clean of dark marks.
def clear(x,y): return not (13<=y<=37 and any(abs(x-cx)<=18 for cx in slots))
# Chipped edges: notches of random length, more of them towards the ends.
for _ in range(26):
    x=int(random.triangular(0,W-1,random.choice((0,W-1)))); w=random.randint(1,7)
    top=random.random()<0.5
    for i in range(w):
        for d in range(random.randint(1,3 if w>4 else 2)):
            put(x+i,(2+d) if top else (44-d),CHIP)
# Patina pooling green near both ends, fading inwards.
for _ in range(420):
    end=random.choice((0,W-1)); x=int(abs(random.gauss(0,16))); x=x if end==0 else W-1-x
    y=random.randint(4,42)
    if clear(x,y): put(x,y,random.choice((PAT,PAT2,PAT)))
# Hammer dents in clusters, of every size, kept off the label band.
def dent(cx,cy,rx,ry):
    for y in range(cy-ry,cy+ry+1):
        for x in range(cx-rx,cx+rx+1):
            if ((x-cx)/max(rx,1))**2+((y-cy)/max(ry,1))**2<=1 and clear(x,y): put(x,y,DENT)
    if clear(cx-rx,cy-ry): put(cx-rx,cy-ry,DENTHI); put(cx-rx+1,cy-ry,DENTHI)
for cx in (14,58,117,166,231):
    for _ in range(random.randint(1,4)):
        x=cx+random.randint(-9,9); y=random.choice((random.randint(9,12),random.randint(37,41),random.randint(14,34)))
        dent(x,y,random.randint(1,4),random.randint(1,2))
# Two hairline cracks running in from the edges.
for (x,y,dx,dy,n) in ((40,3,1,1,9),(213,44,1,-1,7)):
    for i in range(n):
        x+=dx if random.random()<0.7 else 0; y+=dy if random.random()<0.8 else 0
        if clear(x,y): put(x,y,CHIP)
# Scratches, a few, some long.
for _ in range(7):
    x=random.randint(3,W-20); y=random.choice((random.randint(8,12),random.randint(36,41))); n=random.randint(4,16)
    for i in range(n):
        if clear(x+i,y-i//5): put(x+i,y-i//5,SCR)
# A riveted repair plate, between two slots, below the labels.
px,py,pw,ph=W//2-6,36,13,7
for y in range(py,py+ph):
    for x in range(px,px+pw):
        edge=y in (py,py+ph-1) or x in (px,px+pw-1)
        put(x,y,OUT if edge else (PLATE if (x+y)%5 else LO))
def rivet(x,y):
    for dx in (-1,0,1):
        for dy in (-1,0,1): put(x+dx,y+dy,OUT)
    put(x-1,y-1,HI); put(x,y,EDGE)
for x in (px+2,px+pw-3): rivet(x,py+3)
# Rivets along both edges at uneven spacing: some lost (an empty hole), one replaced by a nail.
x=5
while x<W-4:
    r=random.random()
    if r<0.12: put(x,6,OUT)                     # lost: just the hole
    elif r<0.17:                                 # a bent nail driven in instead
        put(x,6,OUT); put(x,5,NAIL); put(x+1,4,NAIL)
    else: rivet(x,6)
    x+=random.randint(17,27)
x=13
while x<W-4:
    if random.random()<0.1: put(x,40,OUT)
    else: rivet(x,40)
    x+=random.randint(18,28)
for scale,suffix in ((2,''),(4,'@2x'),(6,'@3x')):
    im.resize((W*scale,H*scale),Image.NEAREST).save(f'{out}/nav_bar{suffix}.png')
# icons, 16x16 art
pal={'o':OUT,'b':c('7a5230'),'h':c('a8743f'),'s':c('4a3020'),'g':c('c49a63'),'i':c('8f9398'),'I':c('c9ccd0'),'d':c('55595e')}
bag=[
"................",
"......oooo......",
".....o.ss.o.....",
"....o.o..o.o....",
"...oooooooooo...",
"..ohhhhhhhhhbo..",
"..ohhbbbbbbbbo..",
"..ohbbbggbbbbo..",
"..ohbbbggbbbso..",
"..ohbbbbbbbbso..",
"..ohbbbbbbbbso..",
"..ohbbbbbbbsso..",
"..obbbbbbbssso..",
"...osssssssso...",
"....oooooooo....",
"................"]
cog=[
"................",
".......oo.......",
"....oo.oIo.oo...",
"...oIIooIIooIo..",
"...oIiiiiiiiio..",
"..ooiiiddiiiioo.",
".oIIiidoodiiiIo.",
"..ooiido.odiioo.",
"..ooiido.odiioo.",
".oIIiidoodiiiIo.",
"..ooiiiddiiiioo.",
"...oiiiiiiiiio..",
"...oIdooIdooIo..",
"....oo.odo.oo...",
".......oo.......",
"................"]
for name,rows in (('bag',bag),('cog',cog)):
    a=Image.new('RGBA',(16,16),(0,0,0,0))
    for y,r in enumerate(rows):
        for x,ch in enumerate(r):
            if ch in pal: a.putpixel((x,y),pal[ch])
    a.resize((128,128),Image.NEAREST).save(f'{icons}/{name}.png')
