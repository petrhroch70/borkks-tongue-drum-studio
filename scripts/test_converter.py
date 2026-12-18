"""Testy převodníku tools/song_converter.py na syntetických MIDI (žádné cizí melodie).
Spuštění: python3 scripts/test_converter.py"""
import json, os, subprocess, sys, tempfile
import mido

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONV = os.path.join(ROOT, 'tools', 'song_converter.py')
TPB = 480


def make_midi(path, events, tempos=((0, 100),)):
    """events: (start_beat, dur_beat, midi). Vše do jedné stopy + stopa tempa."""
    mid = mido.MidiFile(ticks_per_beat=TPB)
    t0 = mido.MidiTrack(); mid.tracks.append(t0)
    last = 0
    for beat, bpm in tempos:
        tick = round(beat * TPB)
        t0.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(bpm), time=tick - last)); last = tick
    t1 = mido.MidiTrack(); mid.tracks.append(t1)
    msgs = []
    for b, d, n in events:
        msgs.append((round(b * TPB), 1, mido.Message('note_on', note=n, velocity=80)))
        msgs.append((round((b + d) * TPB), 0, mido.Message('note_off', note=n, velocity=0)))
    msgs.sort(key=lambda x: (x[0], x[1]))
    cur = 0
    for tick, _, m in msgs:
        m.time = tick - cur; cur = tick; t1.append(m)
    mid.save(path)


def run(midi, cfg, out):
    cp = os.path.join(out, 'cfg.json')
    json.dump(cfg, open(cp, 'w'))
    r = subprocess.run([sys.executable, CONV, midi, '--config', cp, '--out', out], capture_output=True, text=True)
    return r


n = 0
def ok(name):
    global n; n += 1; print('  ok ', name)

with tempfile.TemporaryDirectory() as d:
    base = {'id': 'test-pisen', 'title': 'T', 'track': 1, 'grid': 0.25}

    # 1) pomlka drží čas, triola, tempo mapa, transpozice D dur -> C dur
    p = os.path.join(d, 'a.mid')
    ev = [(0, 1, 62), (1, 1, 64), (3, 1, 66)]  # D E (pomlka 1 doba) F#; po -2: C D (pomlka) E
    make_midi(p, ev, tempos=((0, 75), (4, 194)))
    r = run(p, dict(base, transpose=-2), d)
    assert r.returncode == 0, r.stderr
    s = json.load(open(os.path.join(d, 'test-pisen.json')))
    assert [x['note'] for x in s['notes']] == ['1', '2', '3'], s['notes']
    assert s['notes'][1]['duration'] == 2, 'pomlka musí prodloužit tón'
    assert s['tempoMap'] == [{'beat': 0, 'bpm': 75.0}, {'beat': 4.0, 'bpm': 194.0}], s.get('tempoMap')
    assert s['bpm'] == 75 and s['status'] == 'needs_review' and 'sha256' in s['reference']['sourceNotes']
    ok('pomlka, transpozice o −2 a tempo mapa 75→194')

    # 2) trioly: grid 1/3 -> 3 × 1/3 doby = 1 doba
    p = os.path.join(d, 'b.mid')
    make_midi(p, [(0, 1/3, 60), (1/3, 1/3, 62), (2/3, 1/3, 64), (1, 1, 65)])
    r = run(p, dict(base, grid=1/3), d)
    assert r.returncode == 0, r.stderr
    s = json.load(open(os.path.join(d, 'test-pisen.json')))
    assert abs(sum(x['duration'] for x in s['notes'][:3]) - 1) < 1e-4, s['notes']
    ok('trioly 3 × 1/3 = 1 doba')

    # 4) chromatický tón: bez souhlasu konflikt (nic nezapsáno), se souhlasem odchylka
    os.remove(os.path.join(d, 'test-pisen.json'))
    p = os.path.join(d, 'c.mid')
    make_midi(p, [(0, 1, 60), (1, 1, 61), (2, 1, 62)])
    r = run(p, base, d)
    assert r.returncode == 2 and 'chromatický' in r.stderr and not os.path.exists(os.path.join(d, 'test-pisen.json'))
    r = run(p, dict(base, adapt=True), d)
    assert r.returncode == 0
    s = json.load(open(os.path.join(d, 'test-pisen.json')))
    assert any(x['type'] == 'pitch' and not x['approved'] for x in s['deviations'])
    ok('chromatický tón: konflikt, s adapt zapsána odchylka')

    # 5) rozsah: mimo E3–E5 konflikt; foldOctaves zachová tónovou třídu a zapíše odchylku
    p = os.path.join(d, 'e.mid')
    make_midi(p, [(0, 1, 84), (1, 1, 72)])
    assert run(p, base, d).returncode == 2
    r = run(p, dict(base, foldOctaves=True), d)
    assert r.returncode == 0
    s = json.load(open(os.path.join(d, 'test-pisen.json')))
    assert s['notes'][0]['note'] == '1°' and any(x['type'] == 'range' for x in s['deviations'])
    ok('mimo rozsah: konflikt; oktávové složení s odchylkou')

    # 6) souběžné tóny bez volby = konflikt
    p = os.path.join(d, 'f.mid')
    make_midi(p, [(0, 1, 60), (0, 1, 64), (1, 1, 62)])
    assert run(p, base, d).returncode == 2
    assert run(p, dict(base, polyphony='highest'), d).returncode == 0
    ok('souběžné tóny vyžadují výslovnou volbu hlasu')

    # 7) chybí podklad
    r = run(os.path.join(d, 'neni.mid'), base, d)
    assert r.returncode == 3 and 'podklad' in r.stderr
    ok('chybí podklad → výzva, nic se nevymýšlí')

    # 8) výstup projde validátorem skladeb
    p = os.path.join(d, 'a.mid')
    run(p, dict(base, transpose=-2), d)
    code = f"import {{validateSongData}} from '{ROOT}/src/lib/songSchema.mjs';import fs from 'node:fs';const r=validateSongData(JSON.parse(fs.readFileSync('{d}/test-pisen.json','utf8')));console.log(JSON.stringify(r.errors));"
    out = subprocess.run(['node', '--input-type=module', '-e', code], capture_output=True, text=True)
    assert out.stdout.strip() == '[]', out.stdout + out.stderr
    ok('výstup projde validátorem')
print(f'\n{n} testů prošlo.')
