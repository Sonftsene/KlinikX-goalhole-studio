#!/usr/bin/env python3
"""Test listelerini (Kasım 2026 için hazırlanmış Excel dosyaları) istenen aya taşır.

  python3 fixay.py <kaynak.xlsx> <hedef.xlsx> <YYYY-MM>

Testler “bugün kim nöbette, sıradaki nöbetim” gibi adımlarda gerçek tarihe bakar; listeler sabit Kasım 2026
kalırsa ay değişince testler boş liste görür. Bu araç dosyanın biçimine (renk, birleşik hücre, logo, formül)
dokunmadan yalnız şunları değiştirir:
  - ay adı ve yıl (başlıklar, sayfa adları): KASIM 2026 → ARALIK 2026 …
  - tarih hücreleri (Excel seri numarası): 1 Kasım → hedef ayın 1’i, gün numarası aynı kalır
  - gün adları (Pazar / Pz / Paz. …): hedef ayın gerçek günlerine göre yeniden yazılır
  - çizelge şablonunun yıl / ay hücreleri
Hedef ay 30 günden kısaysa (Şubat) fazla günler boşaltılır; 31 çeken ayda 31’i boş kalır.
"""
import calendar
import datetime
import re
import sys
import zipfile

SRC_Y, SRC_M = 2026, 11
TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
TR_UP = ['OCAK', 'ŞUBAT', 'MART', 'NİSAN', 'MAYIS', 'HAZİRAN', 'TEMMUZ', 'AĞUSTOS', 'EYLÜL', 'EKİM', 'KASIM', 'ARALIK']
# Python weekday(): Pazartesi = 0
DAY_FULL = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']
DAY_2 = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz']
DAY_DOT = ['Pzt.', 'Sal.', 'Çar.', 'Per.', 'Cum.', 'Cmt.', 'Paz.']
WEEKDAY_SETS = [DAY_FULL, DAY_2, DAY_DOT]


def serial(d):
    return (d - datetime.date(1899, 12, 30)).days


def col_num(c):
    n = 0
    for ch in c:
        n = n * 26 + ord(ch) - 64
    return n


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def main(src, dst, ym):
    ty, tm = map(int, ym.split('-'))
    ndays = calendar.monthrange(ty, tm)[1]
    src_first = datetime.date(SRC_Y, SRC_M, 1)
    src_lo = serial(src_first)
    src_hi = src_lo + 30  # 30 Kasım; +1: 31 için çoğaltılan satır

    def month_text(s):
        s = s.replace(f'{TR_UP[SRC_M - 1]} {SRC_Y}', f'{TR_UP[tm - 1]} {ty}').replace(f'{TR[SRC_M - 1]} {SRC_Y}', f'{TR[tm - 1]} {ty}')
        s = re.sub(r'\b' + TR_UP[SRC_M - 1] + r'\b', TR_UP[tm - 1], s)
        return re.sub(r'\b' + TR[SRC_M - 1] + r'\b', TR[tm - 1], s)

    zin = zipfile.ZipFile(src)
    files = {n: zin.read(n) for n in zin.namelist()}
    infos = {i.filename: i for i in zin.infolist()}

    # Paylaşılan metinler: ay adı / yıl
    shared = []
    if 'xl/sharedStrings.xml' in files:
        x = files['xl/sharedStrings.xml'].decode('utf-8')
        x = re.sub(r'(<t[^>]*>)([^<]*)(</t>)', lambda m: m.group(1) + month_text(m.group(2)) + m.group(3), x)
        files['xl/sharedStrings.xml'] = x.encode('utf-8')
        shared = [re.sub(r'<[^>]+>', '', s) for s in re.findall(r'<si>(.*?)</si>', x, re.S)]
    # Sayfa adları
    wb = files['xl/workbook.xml'].decode('utf-8')
    files['xl/workbook.xml'] = re.sub(r'name="([^"]*)"', lambda m: 'name="' + month_text(m.group(1)) + '"', wb).encode('utf-8')

    extra = []

    def shared_index(t):
        if t in shared:
            return shared.index(t)
        if t not in extra:
            extra.append(t)
        return len(shared) + extra.index(t)

    weekday_of = {}
    for i, s in enumerate(shared):
        for st in WEEKDAY_SETS:
            if s in st:
                weekday_of[i] = st

    cell_re = re.compile(r'<c r="([A-Z]+)(\d+)"([^>]*?)(/>|>(.*?)</c>)', re.S)
    for name in [n for n in files if re.match(r'xl/worksheets/sheet\d+\.xml$', n)]:
        x = files[name].decode('utf-8')
        cells = [(m.group(1), int(m.group(2)), m.group(3), m.group(5) or '') for m in cell_re.finditer(x)]
        val = {}
        for c, r, a, inner in cells:
            v = re.search(r'<v>([^<]*)</v>', inner)
            if v and '<f>' not in inner:
                val[(c, r)] = ('s' if 't="s"' in a else 'n', v.group(1))
        # Gün numarası satırı: art arda 1, 2, 3 … (en az 28)
        day_col = {}
        day_row = 10 ** 9
        rows = sorted({r for _, r in val})
        for r in rows:
            seq = {c: int(float(v)) for (c, rr), (t, v) in val.items() if rr == r and t == 'n' and re.fullmatch(r'\d+(\.0)?', v)}
            if sum(1 for c, d in seq.items() if 1 <= d <= 31) >= 28 and sorted(seq.values())[:3] == [1, 2, 3]:
                day_col.update({c: d for c, d in seq.items() if 1 <= d <= 31})
                day_row = r
        # Tarih sütunu (seri numaralar): satır → gün
        date_row = {}
        for (c, r), (t, v) in val.items():
            if t == 'n' and re.fullmatch(r'\d+(\.0+)?', v) and src_lo <= int(float(v)) <= src_hi:
                date_row[r] = int(float(v)) - src_lo + 1
        drop_rows = {r for r, d in date_row.items() if d > ndays}
        drop_cols = {c for c, d in day_col.items() if d > ndays}
        # 31 çeken ay, tarih satırlı liste: 30’un satırı 31 için de çoğaltılır (ayın 31’inde de “bugün nöbette” dolu olsun)
        r30 = next((r for r, d in date_row.items() if d == 30), None)
        if ndays == 31 and r30 and r30 + 1 not in rows:
            m30 = re.search(r'<row r="%d"[^>]*>.*?</row>' % r30, x, re.S)
            if m30:
                dup = re.sub(r'(<row r=")%d(")' % r30, r'\g<1>%d\2' % (r30 + 1), m30.group(0))
                dup = re.sub(r'(<c r="[A-Z]+)%d(")' % r30, r'\g<1>%d\2' % (r30 + 1), dup)
                dup = re.sub(r'<v>%d</v>' % (src_lo + 29), '<v>%d</v>' % (src_lo + 30), dup)
                x = x[:m30.end()] + dup + x[m30.end():]
                date_row[r30 + 1] = 31
                x = re.sub(r'(<dimension ref="[A-Z]+\d+:[A-Z]+)%d(")' % r30, r'\g<1>%d\2' % (r30 + 1), x)

        def repl(m):
            c, r, attrs, inner = m.group(1), int(m.group(2)), m.group(3), m.group(5) or ''
            if r in drop_rows or (c in drop_cols and r >= day_row):
                return f'<c r="{c}{r}"{re.sub(r" t=\"[^\"]*\"", "", attrs)}/>'
            v = re.search(r'<v>([^<]*)</v>', inner)
            if not v or '<f>' in inner:
                return m.group(0)
            # tarih seri numarası → hedef ayın aynı günü
            if 't="' not in attrs and re.fullmatch(r'\d+(\.0+)?', v.group(1)) and src_lo <= int(float(v.group(1))) <= src_hi:
                d = int(float(v.group(1))) - src_lo + 1
                return m.group(0).replace(v.group(0), f'<v>{serial(datetime.date(ty, tm, d))}</v>')
            # gün adı: aynı satırdaki tarihe ya da aynı sütundaki gün numarasına göre
            if 't="s"' in attrs and int(v.group(1)) in weekday_of:
                st = weekday_of[int(v.group(1))]
                d = date_row.get(r) or (day_col.get(c) if day_col and r > day_row else None)
                if d and d <= ndays:
                    # aynı dosyanın ortak metin tablosundaki gün adı (satır içi metni her okuyucu tanımaz)
                    return m.group(0).replace(v.group(0), f'<v>{shared_index(st[datetime.date(ty, tm, d).weekday()])}</v>')
            return m.group(0)

        x = cell_re.sub(repl, x)
        # Çizelge şablonu: “AİT OLDUĞU DÖNEM” yanındaki yıl / ay numaraları (2026, 11)
        x = re.sub(r'(<c r="[A-Z]+\d+"[^>]*>)<v>' + str(SRC_Y) + r'</v>', lambda m: m.group(1) + f'<v>{ty}</v>', x)
        # ay numarası yalnız yıl hücresiyle aynı satırda (gün başlığındaki 11’e dokunulmaz)
        yrows = {r for (c, r), (t, v) in val.items() if t == 'n' and v == str(SRC_Y)}
        x = re.sub(r'(<c r="([A-Z]+)(\d+)"(?![^>]*t=)[^>]*>)<v>' + str(SRC_M) + r'</v>(</c>)',
                   lambda m: (m.group(1) + f'<v>{tm}</v>' + m.group(4)) if int(m.group(3)) in yrows and int(m.group(3)) != day_row else m.group(0), x)
        files[name] = x.encode('utf-8')

    if extra:
        x = files['xl/sharedStrings.xml'].decode('utf-8')
        x = x.replace('</sst>', ''.join(f'<si><t>{esc(t)}</t></si>' for t in extra) + '</sst>')
        x = re.sub(r'uniqueCount="\d+"', f'uniqueCount="{len(shared) + len(extra)}"', x)
        files['xl/sharedStrings.xml'] = x.encode('utf-8')
    with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
        for n in zin.namelist():
            z.writestr(infos[n], files[n])


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3])
