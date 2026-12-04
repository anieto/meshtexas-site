from pathlib import Path
import math, subprocess, tempfile, base64, re
from concurrent.futures import ThreadPoolExecutor
root=Path(__file__).resolve().parents[2]/'public/brand/meshtexas/emblem'
frames=Path(tempfile.mkdtemp(prefix='meshtexas-emblem-'))
source=(root/'meshtexas-emblem.svg').read_text()
paths=[[(165,330),(238,367),(330,354),(325,400),(386,450),(451,468),(449,520),(485,583)],[(303,130),(345,172),(384,230),(374,270),(352,294)],[(592,318),(513,358),(538,398),(507,432)]]
def point(chain,phase):
    lengths=[math.dist(a,b) for a,b in zip(chain,chain[1:])];d=sum(lengths)*phase
    for a,b,length in zip(chain,chain[1:],lengths):
        if d<=length:return (a[0]+(b[0]-a[0])*d/length,a[1]+(b[1]-a[1])*d/length)
        d-=length
    return chain[-1]
def render(i):
    chain=paths[i//48];phase=i%48;overlay=''
    if phase<32:
        x,y=point(chain,phase/31)
        overlay=f'<g transform="translate({x} {y})"><circle r="13" fill="#ff7900" opacity=".22"/><rect x="-8" y="-8" width="16" height="16" rx="4" fill="#ff7900" stroke="#fff4dc" stroke-width="2"/></g>'
    s=source.replace('</svg></svg>',overlay+'</svg></svg>')
    subprocess.run(['rsvg-convert','-w','256','-h','256','-o',str(frames/f'{i:03d}.png')],input=s.encode(),check=True)
with ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(render,range(144)))
print('Rendered 144 frames: three routes, 14.4-second loop')

files=[str(p) for p in sorted(frames.glob('*.png'))]
def magick(*args): subprocess.run(['magick',*map(str,args)],check=True)
magick('-delay','10','-dispose','Background',*files,'-loop','0','-define','webp:lossless=true',root/'meshtexas-emblem-animated.webp')
magick('-delay','10','-dispose','Background',*files,'-resize','128x128','-channel','A','-threshold','50%','+channel','-loop','0',root/'meshtexas-emblem-animated.gif')
for theme,color in [('light','#cde1f1'),('dark','#243e54')]:
    magick(root/'meshtexas-emblem-512.png','-background',color,'-alpha','remove','-alpha','off',root/f'meshtexas-emblem-blue-{theme}.png')
    target=root/f'meshtexas-emblem-animated-blue-{theme}.webp'
    magick(root/'meshtexas-emblem-animated.webp','-coalesce','-background',color,'-alpha','remove','-alpha','off','-loop','0','-define','webp:lossless=true',target)
    magick(target,'-coalesce','-resize','128x128','-loop','0',root/f'meshtexas-emblem-animated-blue-{theme}.gif')
# Reuse the same packet frames for approved named square lockups.
for kind in ['named','mt-corner']:
    for theme in ['light','dark']:
        name=f'meshtexas-emblem-{kind}-{theme}'
        variant=root/f'{name}.svg'
        if not variant.exists(): continue
        variantSource=variant.read_text()
        subprocess.run(['rsvg-convert','-w','1024','-h','1024',str(variant),'-o',str(root/f'{name}.png')],check=True)
        iconFrames=Path(tempfile.mkdtemp(prefix=name))
        def renderVariant(i):
            uri='data:image/png;base64,'+base64.b64encode((frames/f'{i:03d}.png').read_bytes()).decode()
            svg=re.sub(r'href="data:image/png;base64,[^"]+"',lambda _:f'href="{uri}"',variantSource,count=1)
            subprocess.run(['rsvg-convert','-w','256','-h','256','-o',str(iconFrames/f'{i:03d}.png')],input=svg.encode(),check=True)
        with ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(renderVariant,range(144)))
        iconFiles=[str(p) for p in sorted(iconFrames.glob('*.png'))]
        magick('-delay','10',*iconFiles,'-loop','0','-define','webp:lossless=true',root/f'{name}-animated.webp')
        magick('-delay','10',*iconFiles,'-resize','128x128','-loop','0',root/f'{name}-animated.gif')
        import shutil
        shutil.rmtree(iconFrames)
import shutil
shutil.rmtree(frames)
