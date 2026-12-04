from pathlib import Path
import math, subprocess, tempfile, base64, re
from concurrent.futures import ThreadPoolExecutor
root=Path(__file__).resolve().parents[2]/'public/brand/meshtexas/emblem'
steel='--steel' in __import__('sys').argv
steady='--steady' in __import__('sys').argv or steel
contrast='--contrast' in __import__('sys').argv or steady
prominent='--prominent' in __import__('sys').argv or contrast
output=root/('motion-v5' if steel else 'motion-v4' if steady else 'motion-v3' if contrast else 'motion-v2') if prominent else root
output.mkdir(exist_ok=True)
frame_count=210 if prominent else 144
frames=Path(tempfile.mkdtemp(prefix='meshtexas-emblem-'))
source=(root/'meshtexas-emblem.svg').read_text()
paths=[[(165,330),(238,367),(330,354),(325,400),(386,450),(451,468),(449,520),(485,583)],[(303,130),(345,172),(384,230),(374,270),(352,294)],[(592,318),(513,358),(538,398),(507,432)]]
lengths=[sum(math.dist(a,b) for a,b in zip(chain,chain[1:])) for chain in paths]
travel_frames=[math.ceil(length/140*10) for length in lengths]
schedule=[(index,phase) for index,n in enumerate(travel_frames) for phase in range(n+48)]
if steady: frame_count=len(schedule)
def point(chain,phase):
    lengths=[math.dist(a,b) for a,b in zip(chain,chain[1:])];d=sum(lengths)*phase
    for a,b,length in zip(chain,chain[1:],lengths):
        if d<=length:return (a[0]+(b[0]-a[0])*d/length,a[1]+(b[1]-a[1])*d/length)
        d-=length
    return chain[-1]
def render(i):
    index,phase=schedule[i] if steady else (i//(70 if prominent else 48),i%(70 if prominent else 48))
    chain=paths[index];overlay=''
    travel=travel_frames[index] if steady else 24
    if prominent:
        if phase<travel:
            progress=min(phase*14/lengths[index],1) if steady else phase/23
            x,y=point(chain,progress)
            trail_fraction=min(progress,90/lengths[index]) if steady else min(progress,.22)
            trail=[point(chain,progress-trail_fraction+trail_fraction*j/10) for j in range(11)]
            d=' '.join(('M' if j==0 else 'L')+f'{a} {b}' for j,(a,b) in enumerate(trail))
            overlay=f'<path d="{d}" fill="none" stroke="#ff7900" stroke-width="26" opacity=".2" stroke-linecap="round"/><path d="{d}" fill="none" stroke="#ff9a32" stroke-width="12" stroke-linecap="round"/><g transform="translate({x} {y})"><circle r="25" fill="#ff7900" opacity=".3"/><rect x="-14" y="-14" width="28" height="28" rx="7" fill="#ff7900" stroke="#fff4dc" stroke-width="3"/></g>'
        elif phase<travel+8:
            x,y=chain[-1];t=(phase-travel)/8
            overlay=f'<circle cx="{x}" cy="{y}" r="{16+24*t}" fill="none" stroke="#ff9a32" stroke-width="8" opacity="{1-t}"/><circle cx="{x}" cy="{y}" r="14" fill="#ff7900" opacity="{1-t}"/>'
    elif phase<travel+8:
        x,y=point(chain,phase/31)
        overlay=f'<g transform="translate({x} {y})"><circle r="13" fill="#ff7900" opacity=".22"/><rect x="-8" y="-8" width="16" height="16" rx="4" fill="#ff7900" stroke="#fff4dc" stroke-width="2"/></g>'
    if contrast and prominent and phase<travel:
        # A dark keyline separates the trail from bright nodes; a pale core
        # keeps the route legible when the whole icon is only 56 points wide.
        edge=f'<path d="{d}" fill="none" stroke="#071426" stroke-width="26" stroke-linecap="round"/>'
        core=f'<path d="{d}" fill="none" stroke="#ffe1a3" stroke-width="8" stroke-linecap="round"/>'
        overlay=edge+overlay.replace('<g transform=',core+'<g transform=',1)
    s=source.replace('</svg></svg>',overlay+'</svg></svg>')
    subprocess.run(['rsvg-convert','-w','256','-h','256','-o',str(frames/f'{i:03d}.png')],input=s.encode(),check=True)
with ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(render,range(frame_count)))
print(f'Rendered {frame_count} frames',flush=True)

files=[str(p) for p in sorted(frames.glob('*.png'))]
def magick(*args): subprocess.run(['magick',*map(str,args)],check=True)
magick('-delay','10','-dispose','Background',*files,'-loop','0','-define','webp:lossless=true',output/'meshtexas-emblem-animated.webp')
magick('-delay','10','-dispose','Background',*files,'-resize','128x128','-channel','A','-threshold','50%','+channel','-loop','0',output/'meshtexas-emblem-animated.gif')
for theme,color in [('light','#cde1f1'),('dark','#52758f' if steel else '#243e54')]:
    magick(root/'meshtexas-emblem-512.png','-background',color,'-alpha','remove','-alpha','off',output/f'meshtexas-emblem-blue-{theme}.png')
    target=output/f'meshtexas-emblem-animated-blue-{theme}.webp'
    magick(output/'meshtexas-emblem-animated.webp','-coalesce','-background',color,'-alpha','remove','-alpha','off','-loop','0','-define','webp:lossless=true',target)
    magick(target,'-coalesce','-resize','128x128','-loop','0',output/f'meshtexas-emblem-animated-blue-{theme}.gif')
# Reuse the same packet frames for approved named square lockups.
for kind in ['named','mt-corner']:
    for theme in ['light','dark']:
        name=f'meshtexas-emblem-{kind}-{theme}'
        variant=root/(f'{name}-steel.svg' if steel and theme=='dark' else f'{name}.svg')
        if not variant.exists(): continue
        variantSource=variant.read_text()
        subprocess.run(['rsvg-convert','-w','1024','-h','1024',str(variant),'-o',str(output/f'{name}.png')],check=True)
        iconFrames=Path(tempfile.mkdtemp(prefix=name))
        def renderVariant(i):
            uri='data:image/png;base64,'+base64.b64encode((frames/f'{i:03d}.png').read_bytes()).decode()
            svg=re.sub(r'href="data:image/png;base64,[^"]+"',lambda _:f'href="{uri}"',variantSource,count=1)
            subprocess.run(['rsvg-convert','-w','256','-h','256','-o',str(iconFrames/f'{i:03d}.png')],input=svg.encode(),check=True)
        with ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(renderVariant,range(frame_count)))
        iconFiles=[str(p) for p in sorted(iconFrames.glob('*.png'))]
        magick('-delay','10',*iconFiles,'-loop','0','-define','webp:lossless=true',output/f'{name}-animated.webp')
        magick('-delay','10',*iconFiles,'-resize','128x128','-loop','0',output/f'{name}-animated.gif')
        import shutil
        shutil.rmtree(iconFrames)
import shutil
shutil.rmtree(frames)
