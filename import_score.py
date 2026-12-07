"""Import one explicitly selected, monophonic English line into the local catalog."""
import argparse
from fractions import Fraction
import json
from pathlib import Path
import re
import unicodedata
import xml.etree.ElementTree as ET
import zipfile

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('file',type=Path)
parser.add_argument('--part')
parser.add_argument('--id')
parser.add_argument('--edition')
parser.add_argument('--rights')
parser.add_argument('--la',action='store_true',help='Sing every note on la')
a=parser.parse_args()
if a.file.suffix.lower()=='.mxl':
    with zipfile.ZipFile(a.file) as archive:
        container=ET.fromstring(archive.read('META-INF/container.xml'))
        xml=ET.fromstring(archive.read(container.find('.//{*}rootfile').get('full-path')))
else:
    xml=ET.parse(a.file).getroot()
for e in xml.iter(): e.tag=e.tag.split('}')[-1]
parts={p.get('id'):p.findtext('part-name') for p in xml.findall('part-list/score-part')}
if not a.part:
    for k,v in parts.items(): print(k,v)
    raise SystemExit
if a.part not in parts or not all((a.id,a.edition,a.rights)) or not re.fullmatch('[a-z0-9][a-z0-9-]*',a.id):
    parser.error('Choose a listed --part, unique lowercase --id, --edition and --rights.')
line=next(p for p in xml.findall('part') if p.get('id')==a.part)
if any(line.find('.//'+tag) is not None for tag in ('backup','forward','chord','tie','repeat','ending','transpose','grace','cue','metronome','unpitched','measure-style','segno','coda','multiple-rest')):
    parser.error('Use a linear monophonic part with ties, repeats and tempo marks written out.')
tempos={float(e.get('tempo')) for e in xml.findall('.//sound[@tempo]')}
if len(tempos)>1: parser.error('Multiple tempi require a variable-tempo renderer.')
events=[];tick=0;div=None
for e in line.iter():
    if e.tag=='divisions': div=int(e.text)
    if e.tag!='note': continue
    if not div: parser.error('Missing divisions')
    dur=Fraction(int(e.findtext('duration'))*480,div)
    if dur.denominator!=1 or dur<=0: parser.error('Unsupported tick resolution or duration')
    if e.find('rest') is None:
        p=e.find('pitch');step='C D E F G A B'.split().index(p.findtext('step'))
        pitch=(int(p.findtext('octave'))+1)*12+[0,2,4,5,7,9,11][step]+int(p.findtext('alter','0'))
        lyric=e.find('lyric');word='la' if a.la else e.findtext('lyric/text')
        continuation=not word and lyric is not None and lyric.find('extend') is not None and bool(events)
        if not word and not continuation: parser.error('Missing lyric. Select --la or align the lyrics first.')
        events.append(dict(start=tick,duration=int(dur),pitch=pitch,lyric=word or '',continuation=continuation,joinPrevious=not a.la and e.findtext('lyric/syllabic') in ('middle','end')))
    tick+=int(dur)
if not events: parser.error('Selected part is empty')
title=xml.findtext('work/work-title') or xml.findtext('movement-title') or a.file.stem
normalized=re.sub(r'[^a-z0-9]+',' ',unicodedata.normalize('NFKD',title).encode('ascii','ignore').decode().lower()).strip()
song=dict(version=1,id=a.id,title=title,normalizedTitle=normalized,aliases=[],edition=a.edition,composer=xml.findtext(".//creator[@type='composer']",'Traditional' if a.file.name=='jacques.musicxml' else 'Unspecified'),source=a.file.name,rights=a.rights,language='en',ppq=480,tempoMap=[dict(tick=0,bpm=next(iter(tempos),100))],endTick=tick,parts=[dict(id='lead',label=parts[a.part],body='female',events=events)])
out=Path(__file__).resolve().parent/'public/choir'/a.id
out.mkdir(exist_ok=False);(out/'score.json').write_text(json.dumps(song,indent=2))
