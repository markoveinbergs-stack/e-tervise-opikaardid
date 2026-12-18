"""Koosta iseseisev HTML andmefailist ja mallist. Väliseid Pythoni teeke pole vaja."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent
data = json.loads((root / 'cards.json').read_text(encoding='utf-8'))
assert len(data['cards']) == 661
assert len({card['id'] for card in data['cards']}) == len(data['cards'])
assert len(data['chapters']) == 16
payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
template = (root / 'index.template.html').read_text(encoding='utf-8')
assert template.count('__CARDS_DATA__') == 1
(root / 'index.html').write_text(template.replace('__CARDS_DATA__', payload), encoding='utf-8')
print(f'Valmis index.html: {len(data["cards"])} kaarti, {len(data["chapters"])} teemat.')
