# Draws the hall nav bar tile and its bag and cog icons (pixel art, nearest-neighbour scaled).
# Usage: python3 doc/guild-hall/source/nav_bar.py assets/images/nav assets/icons/nav

import random, sys
from PIL import Image
out=sys.argv[1]; icons=sys.argv[2]
def c(h,a=255): h=h.lstrip('#'); return (int(h[0:2],16),int(h[2:4],16),int(h[4:6],16),a)
HI=c('c49a63'); MID=c('8a6a3f'); MID2=c('7f6139'); LO=c('6e5230'); EDGE=c('4a3520'); OUT=c('070505'); CHIP=c('0f0b0b'); BEV=c('d8b27a'); DENT=c('5a4226'); DENTHI=c('a78354'); SCR=c('a5875a')
W,H=44,47
random.seed(7)
im=Image.new('RGBA',(W,H),(0,0,0,0))
for y in range(H):
    for x in range(W):
        if y<=1 or y>=45: col=OUT
        elif y==2: col=BEV
        elif y<=7: col=HI
        elif y<=33: col=MID if (x*7+y*3)%11 else MID2
        elif y<=42: col=LO
        else: col=EDGE
        im.putpixel((x,y),col)
# chips along both edges (stay inside the tile)
for _ in range(4):
    x=random.randint(2,W-6); w=random.randint(2,4)
    for i in range(w):
        for d in range(random.randint(1,2)): im.putpixel((x+i,2+d),CHIP)
for _ in range(4):
    x=random.randint(2,W-6); w=random.randint(2,4)
    for i in range(w):
        for d in range(random.randint(1,2)): im.putpixel((x+i,44-d),CHIP)
# hammer dents: a dark pit with a lit rim above-left
for _ in range(3):
    cx=random.randint(6,W-7); cy=random.randint(12,34); rx=random.randint(2,3); ry=random.randint(1,2)
    for y in range(cy-ry,cy+ry+1):
        for x in range(cx-rx,cx+rx+1):
            if ((x-cx)/rx)**2+((y-cy)/ry)**2<=1: im.putpixel((x,y),DENT)
    im.putpixel((cx-rx,cy-ry),DENTHI); im.putpixel((cx-rx+1,cy-ry),DENTHI)
# scratches
for _ in range(3):
    x=random.randint(3,W-12); y=random.randint(12,37); n=random.randint(4,8)
    for i in range(n): im.putpixel((x+i,y-i//3),SCR)
# rivets: top row and an offset bottom row, 22 px apart
def rivet(x,y):
    for dx in (-1,0,1):
        for dy in (-1,0,1): im.putpixel((x+dx,y+dy),OUT)
    im.putpixel((x-1,y-1),HI); im.putpixel((x,y),EDGE)
for x in (5,27): rivet(x,6)
for x in (16,38): rivet(x,40)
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
