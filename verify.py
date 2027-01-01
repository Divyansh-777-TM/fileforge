"""Create synthetic files or audit actual browser downloads with Pillow."""
from pathlib import Path
from PIL import Image
from zipfile import ZipFile
import io,sys,struct
root=Path(sys.argv[2])
if sys.argv[1]=='fixtures':
    root.mkdir(exist_ok=True)
    for folder,color in [('one','red'),('two','blue')]:
        (root/folder).mkdir(exist_ok=True)
        im=Image.new('RGBA',(120,80),color)
        im.paste((0,0,0,0),(0,0,50,50))
        im.save(root/folder/'same.png')
    im.save(root/'हिंदी.png')
    im.save(root/'sky.webp')
    exif=Image.Exif()
    exif[274]=6
    exif[270]='not for export'
    Image.new('RGB',(180,90),'green').save(root/'oriented.jpg',exif=exif)
    for typ in ['png','webp']:
        im.save(root/('anim.'+typ),save_all=True,append_images=[Image.new('RGBA',im.size,'red')],duration=100,loop=0)
    (root/'bad.jpg').write_bytes(b'\xff\xd8\xff\x00'*12)
    (root/'bad.png').write_bytes(b'garbage')
    (root/'script.png').write_text('<svg xmlns="http://www.w3.org/2000/svg"><text>unsupported</text></svg>')
    (root/'huge.png').write_bytes(b'\x89PNG\r\n\x1a\n'+struct.pack('>I4sII',13,b'IHDR',100000,100000)+bytes(16))
    with open(root/'too-large.png','wb') as f: f.truncate(25000001)
    sys.exit()
def check(name,count):
    with ZipFile(root/(name+'.zip')) as z:
        assert z.testzip() is None
        names=z.namelist()
        assert len(set(names))==len(names)==count
        out={}
        for file in names:
            assert '/' not in file and '\\' not in file and ':' not in file and not file.startswith('.')
            img=Image.open(io.BytesIO(z.read(file)));img.load()
            assert img.format=={'jpg':'JPEG','webp':'WEBP','png':'PNG'}[file.split('.')[-1]]
            assert not img.getexif().get(270)
            out[file]=img
        print(name,len(names),'CRCs and images checked')
        return out
demo=check('demo',3)
assert [im.size for im in demo.values()]==[(500,313),(385,500),(500,335)]
with ZipFile(root/'demo.zip') as z: assert z.read('demo-001.webp')==(root/'one.webp').read_bytes()
if sys.argv[1]=='smoke':sys.exit()
jpg=check('test',3)
assert sorted(jpg)==['oriented.jpg','same-2.jpg','same.jpg']
assert jpg['oriented.jpg'].size==(90,180)
assert min(jpg['same.jpg'].getpixel((1,1)))>245
png=check('png',4)
assert png['same.png'].getpixel((1,1))[3]==0
assert 'हिंदी.png' in png
assert set(check('keep',4))=={'same.png','oriented.jpg','sky.webp','हिंदी.png'}
check('paths',4)
check('bulk',500)
print('All image checks passed.')

