"""Validate completeness, independent parts, native audio and the telemetry timeline."""
import gzip
import json
from pathlib import Path
import struct
import subprocess
import numpy as np

root=Path(__file__).resolve().parents[1]
folder=root/'public/choir/auld-lang-syne'
score=json.loads((folder/'score.json').read_text())
assert len(list((root/'public/choir').glob('*/score.json')))==1
assert len(score['sections'])==10
assert [s['label'] for s in score['sections']]==[label for i in range(1,6) for label in ('Verse '+str(i),'Chorus '+str(i))]
assert score['endTick']==320*score['ppq']
duration=score['endTick']/score['ppq']*60/score['tempoMap'][0]['bpm']
assert duration>210
signatures=[]
report={}
for part in score['parts']:
 events=part['events']
 assert events and all(0<=e['start']<e['start']+e['duration']<=score['endTick'] for e in events)
 assert all(a['start']+a['duration']<=b['start'] for a,b in zip(events,events[1:]))
 assert all(any(s['start']<=e['start']<s['end'] for e in events) for s in score['sections'])
 signatures.append([(e['start'],e['duration'],e['pitch'],e['lyric']) for e in events])
 pcm=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(folder/(part['id']+'.mp3')),'-f','f32le','-ar','48000','-ac','1','-']),dtype='<f4')
 assert np.isfinite(pcm).all() and np.sqrt(np.mean(pcm**2))>.001
 audio_duration=len(pcm)/48000
 assert abs(audio_duration-(duration+.7))<.05
 raw=gzip.decompress((folder/(part['id']+'.tele.gz')).read_bytes())
 magic,version,rate,hop,count,width,artic,nph,nor,scope,female,child=struct.unpack('<4s9I2f',raw[:48])
 assert magic==b'CHTL' and version==1 and width==11+artic+3*(nph+nor)+2*scope
 frames=np.frombuffer(raw[48:],dtype='<f4').reshape(count,width)
 assert np.isfinite(frames).all()
 assert abs((count-1)*hop/rate-audio_duration)<.05
 cents=[]
 for event in events:
  start=.3+event['start']/score['ppq']*60/score['tempoMap'][0]['bpm']
  length=event['duration']/score['ppq']*60/score['tempoMap'][0]['bpm']
  at=int((start+length*.6)*rate/hop)
  f0=frames[at,3]
  if f0>0:cents.append(abs(1200*np.log2(f0/(440*2**((event['pitch']-69)/12)))))
 assert np.median(cents)<70,(part['id'],cents)

 report[part['id']]=dict(notes=len(events),firstBeat=events[0]['start']/score['ppq'],duration=round(audio_duration,3),rms=round(float(np.sqrt(np.mean(pcm**2))),4),medianPitchErrorCents=round(float(np.median(cents)),2),telemetryHz=rate/hop,body=[female,child])
assert all(a!=b for i,a in enumerate(signatures) for b in signatures[i+1:])
# All three sing the same complete syllables in time, on distinct written pitches.
alto,middle,low=score['parts']
alignment=lambda part:[(e['start'],e['duration'],e['lyric'],e.get('continuation',False),e.get('joinPrevious',False)) for e in part['events']]
assert alignment(alto)==alignment(middle)==alignment(low)
assert len(alto['events'])==284
assert all(a['pitch']>m['pitch']>b['pitch'] for a,m,b in zip(alto['events'],middle['events'],low['events']))
intervals={a['pitch']-m['pitch'] for a,m in zip(alto['events'],middle['events'])}
assert len(intervals)>=5
print(json.dumps(dict(fullScoreSeconds=round(duration,3),sections=10,changingAltoMiddleIntervals=sorted(intervals),parts=report),indent=2))
