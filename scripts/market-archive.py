"""Rebuild the frozen backfill with local source exports. See docs/PRODUCT_ROADMAP.md."""
import json
from pathlib import Path
import sys
from datetime import date
from decimal import Decimal

root = Path(sys.argv[1])
dest = Path(__file__).resolve().parents[1] / 'public' / 'turnover-history.txt'
def tencent(code):
    # One Tencent newfqkline/get day array per year, 320 bars ending Dec 31.
    rows = {}
    for year in range(1991, 2027):
        bars = json.loads((root / 'quotes' / f'{code}-{year}').read_text())
        assert bars
        for bar in bars:
            value = round(Decimal(bar[8]) * 10000)
            assert rows.setdefault(bar[0], value) == value
    return rows

def eastmoney(code):
    raw = json.loads((root / ('em' + code)).read_text())['data']
    assert raw['code'] == code.split('.')[1]
    return {line.split(',')[0]: round(Decimal(line.split(',')[6])) for line in raw['klines']}

def sina(code):
    # Sina hisdata_klc2 daily export: date -> amount in yuan.
    return json.loads((root / ('check' + code)).read_text())

def verify(day, feeds, pairs):
    for left, right in pairs:
        a, b = feeds[left].get(day), feeds[right].get(day)
        if a and b and min(a,b)>0 and abs(a-b) <= min(a,b)*0.001:
            return round(a), left+right
    return None, '-'

sh = dict(T=tencent('sh000001'), E=eastmoney('1.000001'), S=sina('sh000001'))
sz = dict(T=tencent('sz399001'), E=eastmoney('0.399001'), S=sina('sz399001'),
          Q=tencent('sz399106'), D=eastmoney('0.399106'))
# Use the union to break every rolling window that includes a missing exchange.
calendar = sorted(set().union(*(f.keys() for f in [*sh.values(),sz['T'],sz['E'],sz['S']])))
output = []
for day in calendar:
    if not '1991-04-03' <= day <= '2026-12-18':
        continue
    date.fromisoformat(day)
    x, a = verify(day, sh, ['TE','TS','ES'])
    # 399106 can corroborate a 399001 amount but can never supply it.
    y, b = verify(day, sz, ['TE','TS','ES','SQ','SD'])
    output.append(f'{day} {x} {y} {a}{b}' if x and y else f'{day} -')
assert len(output)==8761 and output[-1].startswith('2026-12-18 ')
dest.write_text('\n'.join(output)+'\n')
