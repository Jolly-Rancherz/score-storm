import sys
from PIL import Image
out=sys.argv[1]; names=sys.argv[2:]
ims=[Image.open(f'previews/{n}.png') for n in names]
h=900
ims=[i.resize((int(i.width*h/i.height),h)) for i in ims]
c=Image.new('RGB',(sum(i.width for i in ims),h)); x=0
for i in ims: c.paste(i,(x,0)); x+=i.width
c.save(out)
