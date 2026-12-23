# Prepara "inter.woff2", l'unico carattere del sito e dell'app (il logo resta in DM Sans, dm-logo.woff2).
# Inter è di Rasmus Andersson, licenza SIL Open Font (inter-license.txt): si può usare, ridurre e pubblicare liberamente.
#
# Uso:
#   pip install fonttools brotli
#   curl -L -o /tmp/Inter.ttf "https://raw.githubusercontent.com/google/fonts/main/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf"
#   python3 strumenti/carattere.py /tmp/Inter.ttf
#
# Tiene solo i segni che servono (tutte le lettere accentate europee, punteggiatura, €) e i pesi da 400 a 700.
# L'asse "opsz" resta: il browser usa da solo il disegno per i testi piccoli e quello per i titoli grandi, come su Google Fonts.
import os
import sys

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

PESI = (400, 700)
SEGNI = [(0x20, 0x7E), (0xA0, 0x17F), (0x218, 0x21B), (0x2010, 0x2015), (0x2018, 0x201E), (0x2020, 0x2022), (0x2026, 0x2026),
         (0x2030, 0x2030), (0x2032, 0x2033), (0x2039, 0x203A), (0x20AC, 0x20AC), (0x2122, 0x2122), (0x2212, 0x2212), (0x2248, 0x2248), (0x2260, 0x2260), (0x2264, 0x2265)]
FUNZIONI = ['kern', 'mark', 'mkmk', 'ccmp', 'locl', 'calt', 'case', 'tnum']


def main():
    if len(sys.argv) != 2:
        sys.exit('Uso: python3 strumenti/carattere.py Inter.ttf (vedi le istruzioni in cima al file)')
    uscita = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'inter.woff2')
    f = TTFont(sys.argv[1])
    o = Options()
    o.layout_features = FUNZIONI
    o.flavor = 'woff2'
    o.hinting = False
    o.desubroutinize = True
    o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    s = Subsetter(o)
    s.populate(unicodes=[c for a, b in SEGNI for c in range(a, b + 1)])
    s.subset(f)
    f = instantiateVariableFont(f, {'wght': PESI})
    f.flavor = 'woff2'
    f.save(uscita)
    print(f'{uscita}: {os.path.getsize(uscita)} byte, {len(f.getBestCmap())} segni')


if __name__ == '__main__':
    main()
