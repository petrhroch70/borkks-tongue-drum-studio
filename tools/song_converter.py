#!/usr/bin/env python3
"""
Převodník MIDI -> JSON skladby pro Tongue Drum Studio (formát v1 + volitelná pole v2).

Zásady (viz SONG_SPEC):
  * negeneruje žádné tóny, které nejsou ve vstupním MIDI; bez vstupu skončí s výzvou „dodej podklad“;
  * žádný tichý posun tónů: tón mimo C dur / mimo rozsah E3–E5 buď zastaví převod (výchozí),
    nebo se při výslovném souhlasu upraví a zapíše do `deviations` (approved = false);
  * jen globální transpozice o N půltónů + volitelné oktávové složení (zachová tónovou třídu);
  * pomlky se započítají do délky předchozího tónu (délka = čas do dalšího úderu v dobách);
  * tempo z MIDI (set_tempo) se uloží jako `tempoMap`;
  * sha256 zdroje se zapíše do `reference`.

Použití:
  python3 tools/song_converter.py vstup.mid --config song.json --out src/data/songs/
Config (JSON): {"id","title","artist","category","difficulty","track","transpose","foldOctaves",
  "adapt","polyphony","grid","fromBeat","toBeat","recording","license","tip"}
Návratové kódy: 0 hotovo, 2 konflikty (nic nezapsáno), 3 chybí podklad / chyba vstupu.
"""
import argparse
import hashlib
import json
import math
import os
import sys

try:
    import mido
except ImportError:  # pragma: no cover
    print('Chybí knihovna mido: pip install mido', file=sys.stderr)
    sys.exit(3)

MIDI_TO_TOKEN = {52: '3.', 53: '4.', 55: '5.', 57: '6.', 59: '7.', 60: '1', 62: '2', 64: '3', 65: '4',
                 67: '5', 69: '6', 71: '7', 72: '1°', 74: '2°', 76: '3°'}
C_MAJOR_PC = {0, 2, 4, 5, 7, 9, 11}
LOW, HIGH = 52, 76
NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H']


def note_name(m):
    return f'{NAMES[m % 12]}{m // 12 - 1}'


def nearest_scale(m):
    """Nejbližší tón C dur; při shodě nižší."""
    best = None
    for d in range(0, 7):
        for cand in (m - d, m + d):
            if cand % 12 in C_MAJOR_PC:
                return cand
    return best


def read_midi(path, track_idx):
    mid = mido.MidiFile(path)
    tpb = mid.ticks_per_beat
    tempos, notes, meter = [], [], None
    # tempo a metrum bývají ve stopě 0; sbíráme ze všech stop
    for ti, tr in enumerate(mid.tracks):
        t = 0
        open_notes = {}
        for msg in tr:
            t += msg.time
            if msg.type == 'set_tempo':
                tempos.append((t, round(mido.tempo2bpm(msg.tempo), 2)))
            elif msg.type == 'time_signature' and meter is None:
                meter = f'{msg.numerator}/{msg.denominator}'
            if ti != track_idx:
                continue
            if msg.type == 'note_on' and msg.velocity > 0:
                open_notes.setdefault((msg.channel, msg.note), []).append(t)
            elif msg.type in ('note_off', 'note_on'):
                key = (msg.channel, msg.note)
                if open_notes.get(key):
                    start = open_notes[key].pop(0)
                    notes.append({'start': start, 'end': t, 'midi': msg.note})
    notes.sort(key=lambda n: (n['start'], n['midi']))
    return mid, tpb, tempos, notes, meter


def build(args, cfg):
    if not os.path.isfile(args.midi):
        print('Chybí podklad: dodej MIDI soubor se skladbou (nic nevymýšlím).', file=sys.stderr)
        return 3, None, None
    with open(args.midi, 'rb') as fh:
        sha = hashlib.sha256(fh.read()).hexdigest()
    try:
        mid, tpb, tempos, notes, meter = read_midi(args.midi, cfg.get('track', 0))
    except Exception as e:  # nečitelný MIDI
        print(f'Nelze přečíst MIDI: {e}', file=sys.stderr)
        return 3, None, None
    if not notes:
        print(f'Ve stopě {cfg.get("track", 0)} nejsou žádné tóny – zkontroluj číslo stopy.', file=sys.stderr)
        return 3, None, None

    grid = float(cfg.get('grid', 0.25))  # krok mřížky v dobách (0.25 = 1/16, 1/3 = trioly po době)
    transpose = int(cfg.get('transpose', 0))
    fold = bool(cfg.get('foldOctaves', False))
    adapt = bool(cfg.get('adapt', False))
    poly = cfg.get('polyphony', 'error')  # error | highest | lowest
    f_beat, t_beat = cfg.get('fromBeat'), cfg.get('toBeat')

    report = {'total': len(notes), 'inRange': 0, 'outOfRange': 0, 'chromatic': 0, 'folded': 0,
              'adapted': 0, 'simultaneous': 0, 'quantizedOff': 0}
    deviations, conflicts = [], []

    # souběžné tóny
    by_start = {}
    for n in notes:
        by_start.setdefault(n['start'], []).append(n)
    mono = []
    for st in sorted(by_start):
        grp = by_start[st]
        if len(grp) > 1:
            report['simultaneous'] += len(grp) - 1
            if poly == 'error':
                conflicts.append(f'souběžné tóny v době {st / tpb:.3f} ({", ".join(note_name(g["midi"]) for g in grp)})')
                mono.append(grp[0])
                continue
            pick = max(grp, key=lambda g: g['midi']) if poly == 'highest' else min(grp, key=lambda g: g['midi'])
            deviations.append({'beat': round(st / tpb, 4), 'type': 'density',
                               'reason': f'souběžné tóny zredukovány na {poly}', 'approved': False})
            mono.append(pick)
        else:
            mono.append(grp[0])

    onsets = []
    for n in mono:
        beat = n['start'] / tpb
        if f_beat is not None and beat < f_beat - 1e-9:
            continue
        if t_beat is not None and beat >= t_beat - 1e-9:
            continue
        q = round(beat / grid) * grid
        if abs(q - beat) > grid * 0.25:
            report['quantizedOff'] += 1
        m = n['midi'] + transpose
        orig = m
        if fold and not (LOW <= m <= HIGH):
            while m < LOW:
                m += 12
            while m > HIGH:
                m -= 12
            report['folded'] += 1
            deviations.append({'beat': round(q, 4), 'type': 'range',
                               'reason': f'oktávový posun {note_name(orig)} → {note_name(m)} (tónová třída zachována)', 'approved': False})
        if not (LOW <= m <= HIGH):
            report['outOfRange'] += 1
            if not adapt:
                conflicts.append(f'tón mimo rozsah E3–E5: {note_name(m)} v době {beat:.3f}')
                continue
            m = min(HIGH, max(LOW, m))
            deviations.append({'beat': round(q, 4), 'type': 'range', 'reason': f'přitisknuto z {note_name(orig)} na {note_name(m)}', 'approved': False})
            report['adapted'] += 1
        else:
            report['inRange'] += 1
        if m % 12 not in C_MAJOR_PC:
            report['chromatic'] += 1
            if not adapt:
                conflicts.append(f'chromatický tón {note_name(m)} v době {beat:.3f}')
                continue
            m2 = nearest_scale(m)
            deviations.append({'beat': round(q, 4), 'type': 'pitch', 'reason': f'chromatický {note_name(m)} → {note_name(m2)}', 'approved': False})
            report['adapted'] += 1
            m = m2
        if m not in MIDI_TO_TOKEN:
            conflicts.append(f'tón {note_name(m)} není na bubnu (doba {beat:.3f})')
            continue
        onsets.append({'beat': q, 'token': MIDI_TO_TOKEN[m], 'len': (n['end'] - n['start']) / tpb})

    if conflicts:
        print('KONFLIKTY – nic nezapsáno (chceš-li upravit, nastav "adapt": true a uprav ručně; odchylky se zapíšou):', file=sys.stderr)
        for c in conflicts[:40]:
            print('  - ' + c, file=sys.stderr)
        if len(conflicts) > 40:
            print(f'  … a dalších {len(conflicts) - 40}', file=sys.stderr)
        return 2, report, None
    if not onsets:
        print('Po výřezu nezbyl žádný tón.', file=sys.stderr)
        return 3, report, None

    base = onsets[0]['beat']
    out_notes = []
    for i, o in enumerate(onsets):
        if i + 1 < len(onsets):
            dur = onsets[i + 1]['beat'] - o['beat']
        else:
            dur = max(grid, round(o['len'] / grid) * grid)
        if dur <= 1e-9:  # shodné časy po kvantizaci
            dur = grid
            deviations.append({'beat': round(o['beat'] - base, 4), 'type': 'density', 'reason': 'dva údery splynuly na mřížce', 'approved': False})
        out_notes.append({'note': o['token'], 'duration': round(dur, 6)})

    # tempo mapa (v dobách od prvního tónu)
    tmap = []
    for tick, bpm in sorted(tempos):
        b = max(0.0, tick / tpb - base)
        if tmap and abs(tmap[-1]['bpm'] - bpm) < 0.01:
            continue
        if tmap and b <= tmap[-1]['beat']:
            tmap[-1] = {'beat': round(b, 4), 'bpm': bpm}
        else:
            tmap.append({'beat': round(b, 4), 'bpm': bpm})
    if not tmap:
        tmap = [{'beat': 0, 'bpm': 120}]  # MIDI bez tempa = 120 dle specifikace MIDI
    tmap[0]['beat'] = 0
    song = {
        'slug': cfg['id'], 'title': cfg['title'], 'artist': cfg.get('artist') or 'Neuvedeno',
        'category': cfg.get('category', 'hry'), 'difficulty': int(cfg.get('difficulty', 2)),
        'key': 'C dur', 'bpm': int(round(tmap[0]['bpm'])),
        'youtubeId': '', 'youtubeSearch': cfg.get('youtubeSearch', ''), 'chapters': [],
        'tip': cfg.get('tip', 'Doplň tip pro hráče.'),
        'status': 'needs_review',
        'reference': {'recording': cfg.get('recording', ''), 'keyOriginal': cfg.get('keyOriginal', ''),
                      'transposeToC': f'{transpose:+d} půltónů' if transpose else 'bez transpozice',
                      'sourceNotes': f'Zdroj: {os.path.basename(args.midi)}, sha256 {sha}, licence: {cfg.get("license", "neuvedena")}'
                      + (f', metrum {meter}' if meter else '')},
    }
    if len(tmap) > 1:
        song['tempoMap'] = tmap
    if deviations:
        song['deviations'] = deviations
    song['notes'] = out_notes
    return 0, report, song


def main():
    ap = argparse.ArgumentParser(description='MIDI → skladba Tongue Drum Studio')
    ap.add_argument('midi', help='vstupní .mid (podklad musí dodat člověk, nic se negeneruje)')
    ap.add_argument('--config', required=True, help='JSON s nastavením skladby')
    ap.add_argument('--out', default='.', help='složka pro výsledný JSON')
    ap.add_argument('--prefix', default='', help='číselný prefix souboru, např. 18-')
    args = ap.parse_args()
    with open(args.config, encoding='utf-8') as fh:
        cfg = json.load(fh)
    for k in ('id', 'title'):
        if k not in cfg:
            print(f'V configu chybí "{k}"', file=sys.stderr)
            return 3
    code, report, song = build(args, cfg)
    if report:
        print('Report kompatibility:', json.dumps(report, ensure_ascii=False))
    if code != 0:
        return code
    os.makedirs(args.out, exist_ok=True)
    path = os.path.join(args.out, f'{args.prefix}{cfg["id"]}.json')
    with open(path, 'w', encoding='utf-8') as fh:
        json.dump(song, fh, ensure_ascii=False, indent=2)
        fh.write('\n')
    print(f'Zapsáno {path}: {len(song["notes"])} tónů, odchylek: {len(song.get("deviations", []))} (všechny ke schválení).')
    return 0


if __name__ == '__main__':
    sys.exit(main())
