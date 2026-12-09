"""Render the checked full score to one native audio/telemetry pair per written part."""
import gzip
import json
import os
import sys
from pathlib import Path
import struct
import subprocess

ROOT=Path(__file__).resolve().parents[1]
CLI=Path(os.environ.get('CHIMERA_CLI',ROOT/'.engine/target/release/chimera'))
score=json.loads((ROOT/'public/choir/auld-lang-syne/score.json').read_text())
out=ROOT/'public/choir/auld-lang-syne'
for part in score['parts']:
    if len(sys.argv)>1 and part['id'] not in sys.argv[1:]:continue
    name=part['id'];temp=ROOT/'.render-input'/name
    subprocess.run([CLI,'render','notes',temp.with_suffix('.json'),temp.with_suffix('.wav'),part['body'],'--tele',temp.with_suffix('.tele')],check=True,cwd=ROOT)
    subprocess.run(['ffmpeg','-v','error','-y','-i',temp.with_suffix('.wav'),'-ac','1','-codec:a','libmp3lame','-b:a','96k',out/(name+'.mp3')],check=True)
    # Replay every other authentic native frame at 31.25 Hz. Keep all telemetry fields.
    raw=temp.with_suffix('.tele').read_bytes()
    header=bytearray(raw[:48])
    hop,frames,width=struct.unpack_from('<III',header,12)
    kept=list(range(0,frames,2))
    struct.pack_into('<II',header,12,hop*2,len(kept))
    stride=width*4
    recording=bytes(header)+b''.join(raw[48+i*stride:48+(i+1)*stride] for i in kept)
    (out/(name+'.tele.gz')).write_bytes(gzip.compress(recording,compresslevel=9,mtime=0))
    print(name,'audio', (out/(name+'.mp3')).stat().st_size,'telemetry',(out/(name+'.tele.gz')).stat().st_size,flush=True)
