"""Õppija teekond päris Chromiumis. Server: python3 -m http.server 8765."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
data = json.loads((root / 'cards.json').read_text())
base = os.environ.get('TEST_URL', 'http://127.0.0.1:8765/')
out = root / 'test-results'
out.mkdir(exist_ok=True)

with sync_playwright() as pw:
    launch_options = {'args': ['--no-sandbox']}
    if os.environ.get('BROWSER_EXECUTABLE'):
        launch_options['executable_path'] = os.environ['BROWSER_EXECUTABLE']
    browser = pw.chromium.launch(**launch_options)
    context = browser.new_context(viewport={'width': 1440, 'height': 1150})
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(base)
    expect(page.locator('#selection-count')).to_have_text('661 mõistet')
    expect(page.locator('#mark-known')).to_be_disabled()
    expect(page.locator('#card-question')).to_have_text(data['cards'][0]['term'])
    page.screenshot(path=str(out/'desktop.png'), full_page=True)

    page.locator('#flashcard').focus()
    page.keyboard.press('Space')
    expect(page.locator('#card-answer')).to_be_visible()
    expect(page.locator('#card-answer')).to_have_text(data['cards'][0]['definition'])
    page.locator('#mark-known').click()
    expect(page.locator('#known-summary')).to_have_text('1 / 661 selge')
    expect(page.locator('#card-question')).to_have_text(data['cards'][1]['term'])
    page.reload()
    expect(page.locator('#known-summary')).to_have_text('1 / 661 selge')

    page.locator('button[data-chapter="1"]').click()
    expect(page.locator('#selection-count')).to_have_text('20 mõistet')
    chapter_one = next(card for card in data['cards'] if card['chapter'] == 1)
    page.locator('#direction').select_option('definition')
    expect(page.locator('#card-question')).to_have_text(chapter_one['definition'])
    page.locator('#flashcard').click()
    expect(page.locator('#card-answer')).to_have_text(chapter_one['term'])
    page.locator('#mark-review').click()
    page.locator('#status-filter').select_option('review')
    expect(page.locator('#selection-count')).to_have_text('1 mõistet')
    page.locator('#flashcard').click()
    page.locator('#mark-known').click()
    expect(page.locator('#cards-empty')).to_be_visible()
    page.locator('#clear-filters').click()
    expect(page.locator('#selection-count')).to_have_text('20 mõistet')

    page.locator('button[data-chapter="all"]').click()
    page.locator('#search').fill('koostalitlusvoime')
    assert int(page.locator('#selection-count').inner_text().split()[0]) > 5
    expect(page.locator('#flashcard')).to_have_attribute('aria-expanded', 'false')
    before = page.locator('#known-summary').inner_text()
    page.locator('#search').fill('1')
    expect(page.locator('#known-summary')).to_have_text(before)
    page.locator('#search').fill('puudub-selline-moiste-xyz')
    expect(page.locator('#cards-empty')).to_be_visible()
    page.locator('#tab-quiz').click()
    expect(page.locator('#start-quiz')).to_be_disabled()

    # Väikese peatüki nelja küsimuse katse: üks eksimus ja kolm õiget.
    page.locator('#search').fill('')
    page.locator('button[data-chapter="15"]').click()
    page.locator('#start-quiz').click()
    question_cards = []
    for index in range(4):
        definition = page.locator('#quiz-question').inner_text()
        card = next(card for card in data['cards'] if card['chapter'] == 15 and card['definition'] == definition)
        question_cards.append(card)
        answers = page.locator('#quiz-answers button')
        assert answers.count() == 4
        if index == 0:
            page.locator(f'#quiz-answers button:not([data-card-id="{card["id"]}"])').first.click()
            expect(page.locator('#quiz-feedback')).to_contain_text(card['term'])
        else:
            page.locator(f'#quiz-answers button[data-card-id="{card["id"]}"]').click()
            expect(page.locator('#quiz-feedback')).to_contain_text('Õige vastus')
        expect(page.locator('#quiz-next')).to_be_enabled()
        assert page.locator('#quiz-answers button:disabled').count() == 4
        if index == 0:
            page.screenshot(path=str(out/'quiz.png'), full_page=True)
        page.locator('#quiz-next').click()
    expect(page.locator('#result-score')).to_have_text('3 / 4')
    assert len({card['id'] for card in question_cards}) == 4
    with page.expect_download() as download:
        page.locator('#download-result').click()
    path = download.value.path()
    text = Path(path).read_text(encoding='utf-8-sig')
    assert 'Tulemus: 3/4' in text
    page.locator('#review-mistakes').click()
    expect(page.locator('#selection-count')).to_contain_text('1 mõistet · viimase katse eksimused')
    expect(page.locator('#card-question')).to_have_text(question_cards[0]['definition'])
    page.locator('#flashcard').click()
    page.locator('#mark-known').click()
    expect(page.locator('#cards-empty')).to_be_visible()

    page.goto(base+'#chapter=3&mode=quiz')
    expect(page.locator('#scope-title')).to_have_text(data['chapters'][3]['title'])
    expect(page.locator('#tab-quiz')).to_have_attribute('aria-selected', 'true')
    page.locator('#start-quiz').click()
    expect(page.locator('#quiz-position')).to_have_text('Küsimus 1 / 10')
    page.locator('#tab-list').click()
    expect(page.locator('.dictionary-item')).to_have_count(40)
    page.locator('#load-more').click()
    expect(page.locator('.dictionary-item')).to_have_count(80)
    page.locator('.dictionary-term').first.click()
    expect(page.locator('#tab-cards')).to_have_attribute('aria-selected', 'true')
    # Klaviatuur juhib vahelehti ilma kaarti samal ajal vahetamata.
    page.locator('#tab-cards').focus()
    page.keyboard.press('ArrowRight')
    expect(page.locator('#tab-quiz')).to_have_attribute('aria-selected', 'true')

    # Vigane varasem õpiseis ei tohi rakendust kasutuskõlbmatuks muuta.
    page.evaluate("localStorage.setItem('e-tervise-opikaardid-v1','{invalid')")
    page.goto(base+'#chapter=999&mode=bogus')
    expect(page.locator('#selection-count')).to_have_text('661 mõistet')
    expect(page.locator('#known-summary')).to_have_text('0 / 661 selge')
    assert not errors, errors

    mobile = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    mp = mobile.new_page()
    mp.on('pageerror', lambda error: errors.append(str(error)))
    mp.goto(base)
    expect(mp.locator('#chapter-select')).to_be_visible()
    mp.locator('#chapter-select').select_option('3')
    expect(mp.locator('#selection-count')).to_have_text('88 mõistet')
    mp.locator('#flashcard').click()
    assert mp.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Mobiilis horisontaalne ülevool'
    mp.screenshot(path=str(out/'mobile.png'), full_page=True)
    assert not errors, errors
    browser.close()
    print('OK: 661 kaarti, peatükid, pööramine, õpiseisu säilimine, filtrid, pööratud õppimissuund, enesekontroll, tulemuse allalaadimine, kordamine, otselingid, sõnastik, klaviatuur ja mobiil.')
