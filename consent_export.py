"""Read-only generation of the supplied parish consent form (one page per child)."""
from copy import deepcopy
from datetime import date
from io import BytesIO
from pathlib import Path
import re

from docx import Document
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph
from docx.shared import Pt

TEMPLATE = Path(__file__).resolve().parent / 'document_templates' / 'consent.docx'
ROLES = ('sternsinger', 'begleiter', 'mittagessen', 'helfer')


def clean_text(value):
    # Collapse whitespace; reject XML-invalid controls without interpreting input as markup.
    return ' '.join(''.join(c for c in str(value or '') if c in '\t\r\n' or 32 <= ord(c) <= 0xD7FF or 0xE000 <= ord(c) <= 0xFFFD or 0x10000 <= ord(c) <= 0x10FFFF).split())


def is_sternsinger(person):
    raw = person.get('roles')
    roles = [role for role in raw if role in ROLES] if isinstance(raw, list) else []
    return 'sternsinger' in (roles or [person.get('category')])


def missing_people(state):
    # A paper form can be recorded as received without uploading a scan.
    return sorted(
        (p for p in state.get('people', []) if isinstance(p, dict)
         and is_sternsinger(p) and not p.get('einverstaendnis')),
        key=lambda p: (clean_text(p.get('vorname')).casefold(), clean_text(p.get('nachname')).casefold()),
    )


def action_year(state, today=None):
    settings = state.get('settings')
    settings = settings if isinstance(settings, dict) else {}
    action = settings.get('action')
    action = action if isinstance(action, dict) else {}
    for value in (action.get('year'), str(action.get('date') or '')[:4], str(settings.get('gdDatum') or '')[:4]):
        if re.fullmatch(r'[1-9][0-9]{3}', str(value or '')):
            return int(value)
    today = today or date.today()
    return today.year + int(today > date(today.year, 1, 6))


def make_checkbox_glyphs(doc):
    # Original Word numbering uses Wingdings. Render the six choices as empty,
    # portable boxes rather than substituted solid bullet points in other editors.
    numbering = doc.part.numbering_part.element
    for abstract in numbering.findall(qn('w:abstractNum')):
        ident = abstract.get(qn('w:abstractNumId'))
        for level in abstract.findall(qn('w:lvl')):
            if (ident, level.get(qn('w:ilvl'))) not in {('5', '0'), ('7', '1')}:
                continue
            level.find(qn('w:lvlText')).set(qn('w:val'), '□')
            props = level.find(qn('w:rPr'))
            if props is not None:
                fonts = props.find(qn('w:rFonts'))
                if fonts is not None:
                    fonts.attrib.clear()
                    for key in ('ascii', 'hAnsi', 'eastAsia', 'cs'):
                        fonts.set(qn('w:' + key), 'Arial')


def replace_line(paragraph, parts):
    # Keep paragraph properties/spacing; use the original 10-point text size.
    paragraph.clear()
    for text, bold in parts:
        run = paragraph.add_run(text)
        run.font.size = Pt(10)
        run.bold = bold


def build_consent_docx(persons, year):
    if not persons:
        raise ValueError('Keine fehlenden Einverständniserklärungen.')
    doc = Document(TEMPLATE)
    make_checkbox_glyphs(doc)
    body = doc.element.body
    # Template has a single section and a single-page form. Copy the full body,
    # including its table, and retain the original margins and style definitions.
    nodes = [deepcopy(el) for el in body if el.tag != qn('w:sectPr')]
    # Remove trailing empty paragraphs and bookmarks (editor-only identifiers).
    while nodes and nodes[-1].tag == qn('w:p') and not any(t.text for t in nodes[-1].iter(qn('w:t'))):
        nodes.pop()
    filtered = []
    for node in nodes:
        if node.tag in (qn('w:bookmarkStart'), qn('w:bookmarkEnd')):
            continue
        for tag in ('w:bookmarkStart', 'w:bookmarkEnd'):
            for marker in list(node.iter(qn(tag))):
                marker.getparent().remove(marker)
        filtered.append(node)
    nodes = filtered
    for el in list(body):
        if el.tag != qn('w:sectPr'):
            body.remove(el)
    for idx, person in enumerate(persons):
        block = deepcopy(nodes)
        paragraphs = [Paragraph(el, doc._body) for el in block if el.tag == qn('w:p')]
        if idx:
            paragraphs[0].paragraph_format.page_break_before = True
        name = ' '.join(filter(None, (clean_text(person.get('vorname')), clean_text(person.get('nachname')))))
        address = clean_text(person.get('adresse'))
        replace_line(paragraphs[2], [('Hiermit erkläre ich mich einverstanden, dass mein Kind an der Aktion Dreikönigsingen ', False), (str(year), True), (' teilnimmt.', False)])
        # Shorter names fit next to the birthday field. Long names wrap naturally
        # without clipping or reducing the readability of the form.
        replace_line(paragraphs[3], [('Vor- und Nachname des Kindes: ', False), (name or '_' * 36, bool(name)), ('    Geburtstag: ________________', False)])
        if address:
            replace_line(paragraphs[4], [('Adresse: ', False), (address, True)])
        for el in block:
            # Paragraph IDs are optional editing metadata and must not duplicate.
            for p in el.iter(qn('w:p')):
                for key in ('w14:paraId', 'w14:textId'):
                    p.attrib.pop(qn(key), None)
            body.insert(len(body)-1, el)
    stream = BytesIO()
    doc.save(stream)
    stream.seek(0)
    return stream
