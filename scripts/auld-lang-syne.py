"""Author the complete five-verse, three-part studio arrangement."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PPQ = 480
BPM = 88
# Familiar traditional melody in G. Each phrase occupies eight quarter-note beats.
VERSE = [
 [(62,1),(67,1.5),(67,.5),(67,1),(71,1),(69,1.5),(67,.5),(69,1)],
 [(71,1),(67,1.5),(67,.5),(71,1),(74,1),(76,3)],
 [(76,1),(74,1.5),(71,.5),(71,1),(67,1),(69,1.5),(67,.5),(69,1)],
 [(71,1),(67,1.5),(64,.5),(64,1),(62,1),(67,3)],
]
CHORUS = [
 [(76,1),(74,1.5),(71,.5),(71,1),(67,1),(69,1.5),(67,.5),(69,1)],
 [(76,1),(74,1.5),(71,.5),(71,1),(74,1),(76,3)],
 VERSE[2], VERSE[3],
]
VERSES = [
 ["Should auld ac|quain|tance be for|got", "And ne|ver brought to mind",
  "Should auld ac|quain|tance be for|got", "And auld ~ lang ~ syne"],
 ["We twa hae run a|bout the braes", "And pu'd the go|wans fine",
  "But we've wan|der'd mo|ny a wea|ry foot", "Sin auld ~ lang ~ syne"],
 ["We twa hae paid|l't i' the burn", "From mor|nin sun till dine",
  "But seas be|tween us braid hae roar'd", "Sin auld ~ lang ~ syne"],
 ["And here's a hand my trus|ty fiere", "And gie's a hand o' thine",
  "And we'll tak a right guid wil|lie waught", "For auld ~ lang ~ syne"],
 ["And sure|ly ye'll be your pint-|stowp", "And sure|ly I'll be mine",
  "And we'll tak a cup o' kind|ness yet", "For auld ~ lang ~ syne"],
]
REFRAIN = ["For auld ~ lang ~ syne my dear", "For auld ~ lang ~ syne",
           "We'll tak a cup o' kind|ness yet", "For auld ~ lang ~ syne"]
# Pronunciation hints preserve the displayed Scots words.
PRONUNCIATION = {
 'auld':'old', 'lang':'long', 'syne':'sign', 'twa':'two', 'hae':'hay',
 "pu'd":'pulled', 'gowans':'go wins', "wander'd":'wandered', 'mony':'many',
 "paidl't":'paddled', "i'":'in', 'mornin':'morning', "roar'd":'roared',
 'fiere':'fear', "gie's":'gives', "o'":'of', 'tak':'take', 'guid':'good',
 'willie':'willie', 'waught':'wot', 'pint-stowp':'pint stow', 'braes':'brays',
}
parts = [
 dict(id='lead',label='Lead melody',body='female',description='All five verses and choruses, with the familiar tune.',events=[]),
 dict(id='harmony',label='Lower harmony',body='male',description='Longer chord tones beneath the melody, sung on ah and ooh.',events=[]),
 dict(id='response',label='Backing response',body='child',description='Short answering phrases with silent gaps between entrances.',events=[]),
]
sections=[]

def add(part,start,pitch,beats,lyric,**extra):
    part['events'].append(dict(start=round(start*PPQ),duration=round(beats*PPQ),pitch=pitch,lyric=lyric,**extra))

def phrase(start,notes,text):
    tokens=[]
    for word in text.split():
        pieces=word.split('|')
        for i,piece in enumerate(pieces):
            extra=dict(joinPrevious=i>0,continuation=piece=='~')
            if i==0 and word.replace('|','') in PRONUNCIATION:
                extra['pronunciation']=PRONUNCIATION[word.replace('|','')]
            tokens.append((piece if piece!='~' else '',extra))
    notes=list(notes)
    # Additional syllables share subdivided notes of the written tune.
    while len(notes)<len(tokens):
        i=next(i for i,(_,duration) in enumerate(notes) if duration>=1)
        pitch,duration=notes[i];notes[i:i+1]=[(pitch,duration/2),(pitch,duration/2)]
    assert len(notes)==len(tokens),(text,len(notes),len(tokens))
    tick=start
    for (pitch,beats),(lyric,extra) in zip(notes,tokens):
        add(parts[0],tick,pitch,beats,lyric,**extra);tick+=beats
    assert tick==start+8

# Chord-tone movement is independently written, with two long notes per bar.
HARMONY=[(59,62),(60,57),(59,55),(60,64),(59,55),(57,54),(55,54),(55,59)]
for verse_number,lines in enumerate(VERSES,1):
    for is_chorus,texts,tune in [(False,lines,VERSE),(True,REFRAIN,CHORUS)]:
        start=len(sections)*32
        sections.append(dict(label=('Chorus '+str(verse_number)) if is_chorus else ('Verse '+str(verse_number)),start=start*PPQ,end=(start+32)*PPQ,lyrics=[' '.join(t.replace('|','').split()).replace(' ~','') for t in texts]))
        for i,(notes,text) in enumerate(zip(tune,texts)):phrase(start+i*8,notes,text)
        for bar,(first,second) in enumerate(HARMONY):
            add(parts[1],start+1+bar*4,first,2,'ah')
            add(parts[1],start+3+bar*4,second,1 if bar==7 else 2,'ooh')
        # The responding voice waits through the opening phrase, then answers at cadences.
        for offset,pitches,words in [
            (13,[67,64,67],['auld','lang','syne']),
            (29,[62,64,67],['auld','lang','syne']),
        ]:
            for j,(pitch,word) in enumerate(zip(pitches,words)):
                add(parts[2],start+offset+j,pitch,1,word,pronunciation=PRONUNCIATION.get(word,word))

score=dict(version=1,id='auld-lang-syne',title='Auld Lang Syne',normalizedTitle='auld lang syne',
    aliases=['old lang syne'],composer='Traditional · words by Robert Burns',language='sco',
    edition='Complete five-verse trio',ppq=PPQ,tempoMap=[dict(tick=0,bpm=BPM)],
    endTick=320*PPQ,parts=parts,sections=sections,
    source='Traditional melody; five Burns verses with the chorus after each verse. Common first-verse wording and “my dear” refrain.',
    sources=[
      dict(title='Burns text, 1887 edition',url='https://en.wikisource.org/wiki/The_Poetical_Works_of_Robert_Burns/Auld_Lang_Syne'),
      dict(title='Traditional melody and common lyric variants',url='https://en.wikipedia.org/wiki/Auld_Lang_Syne')],
    rights='Traditional melody and Burns text are public domain. Original studio harmony and response arrangement supplied under MIT. Scots words use pronunciation hints for the English voice engine.')
dest=ROOT/'public/choir/auld-lang-syne';dest.mkdir(parents=True,exist_ok=True)
(dest/'score.json').write_text(json.dumps(score,indent=2))
catalog=[{**score,'parts':[{k:v for k,v in p.items() if k!='events'} for p in parts]}]
(ROOT/'public/choir/catalog.json').write_text(json.dumps(catalog,indent=2))
print('Full score',320*60/BPM,'seconds',[len(p['events']) for p in parts])
