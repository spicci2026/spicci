# Disegna "Spicciola", il carattere dei titoli e degli importi di Spicci.
# Idea: ogni occhiello chiuso (a, b, d, e, o, p, 0, 4, 6, 8, 9…) è un buco tondo, dove entra la moneta del logo;
# ogni apertura (c, e, s, n, u, 2, 3, 5…) è una fessura, come quella di una gettoniera.
# Uso:  python3 strumenti/carattere.py [cartella di uscita]   (servono: pip install fonttools brotli skia-pathops)
# Scrive due file: spicciola.woff2 (buchi pieni: strato COLR con le monete) e spicciola-vuota.woff2 (buchi vuoti).
import math
import os
import sys

import pathops
from fontTools.colorLib.builder import buildCOLR, buildCPAL
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen

# ---------- misure (unità su 1000) ----------
S = 200    # spessore delle aste
F = 54     # larghezza della fessura
M = 90     # raggio della moneta nelle minuscole
B = S + M  # raggio delle lettere tonde
XH = 580   # altezza delle minuscole (= diametro delle lettere tonde)
CY = XH / 2
CH = 744   # altezza di maiuscole e cifre
AH = 812   # ascendenti
DH = -200  # discendenti
K = 0.5522847498


# ---------- geometria ----------
def P():
    return pathops.Path()


def poly(*pts):
    p = P(); q = p.getPen(glyphSet=None)
    q.moveTo(pts[0])
    for t in pts[1:]:
        q.lineTo(t)
    q.closePath()
    return p


def circle(x, y, r, ry=None):
    ry = ry or r
    k, ky = K * r, K * ry
    p = P(); q = p.getPen(glyphSet=None)
    q.moveTo((x + r, y))
    q.curveTo((x + r, y + ky), (x + k, y + ry), (x, y + ry))
    q.curveTo((x - k, y + ry), (x - r, y + ky), (x - r, y))
    q.curveTo((x - r, y - ky), (x - k, y - ry), (x, y - ry))
    q.curveTo((x + k, y - ry), (x + r, y - ky), (x + r, y))
    q.closePath()
    return p


def rect(x0, y0, x1, y1, tl=0, tr=0, br=0, bl=0):
    """rettangolo, con gli angoli arrotondati che servono"""
    p = P(); q = p.getPen(glyphSet=None)
    q.moveTo((x0, y0 + bl))
    q.lineTo((x0, y1 - tl))
    if tl:
        q.curveTo((x0, y1 - tl + K * tl), (x0 + tl - K * tl, y1), (x0 + tl, y1))
    q.lineTo((x1 - tr, y1))
    if tr:
        q.curveTo((x1 - tr + K * tr, y1), (x1, y1 - tr + K * tr), (x1, y1 - tr))
    q.lineTo((x1, y0 + br))
    if br:
        q.curveTo((x1, y0 + br - K * br), (x1 - br + K * br, y0), (x1 - br, y0))
    q.lineTo((x0 + bl, y0))
    if bl:
        q.curveTo((x0 + bl - K * bl, y0), (x0, y0 + bl - K * bl), (x0, y0 + bl))
    q.closePath()
    return p


def fess(x0, y0, x1, y1):
    """fessura: rettangolo sottile con le estremità tonde"""
    r = min(abs(x1 - x0), abs(y1 - y0)) / 2
    return rect(x0, y0, x1, y1, r, r, r, r)


def U(*ps):
    r = P()
    for p in ps:
        r = pathops.op(r, p, pathops.PathOp.UNION)
    return r


def D(a, *ps):
    for p in ps:
        a = pathops.op(a, p, pathops.PathOp.DIFFERENCE)
    return a


def I(a, b):
    return pathops.op(a, b, pathops.PathOp.INTERSECTION)


def T(p, xx=1, xy=0, yx=0, yy=1, dx=0, dy=0):
    r = P(); p.draw(TransformPen(r.getPen(glyphSet=None), (xx, xy, yx, yy, dx, dy)))
    return r


def move(p, dx, dy=0):
    return T(p, dx=dx, dy=dy)


def rot(p, w, h):
    """gira di 180 gradi dentro un riquadro largo w e alto h"""
    return T(p, xx=-1, yy=-1, dx=w, dy=h)


def tangente(px, py, cx, cy, r, lato):
    """punto in cui la retta per (px,py) tocca il cerchio; lato = +1 / -1"""
    dx, dy = px - cx, py - cy
    d = math.hypot(dx, dy)
    a = math.atan2(dy, dx); b = math.acos(r / d)
    t = a + lato * b
    return cx + r * math.cos(t), cy + r * math.sin(t)


# ---------- glifi: nome -> (contorno, larghezza del disegno, monete, spazio a sinistra, spazio a destra) ----------
G = {}
TONDO, DRITTO, DIAG = 14, 34, 6


def g(nome, forma, w, monete=(), l=DRITTO, r=DRITTO):
    G[nome] = (forma, w, tuple(monete), l, r)


bowl = circle(B, CY, B)
W = 2 * B

OV = 6  # le tonde sole sporgono appena, per sembrare alte come le altre
tonda = circle(B, CY, B + OV)


g('o', tonda, W, [(B, CY, M)], TONDO, TONDO)
g('a', U(bowl, rect(B, 0, W, XH)), W, [(B, CY, M)], TONDO, DRITTO)
g('b', U(bowl, rect(0, 0, B, CY), rect(0, 0, S, AH)), W, [(B, CY, M)], DRITTO, TONDO)
g('d', U(bowl, rect(B, 0, W, CY), rect(W - S, 0, W, AH)), W, [(B, CY, M)], TONDO, DRITTO)
g('p', U(bowl, rect(0, CY, B, XH), rect(0, DH, S, XH)), W, [(B, CY, M)], DRITTO, TONDO)
g('q', U(bowl, rect(B, CY, W, XH), rect(W - S, DH, W, XH)), W, [(B, CY, M)], TONDO, DRITTO)
g('g', U(bowl, rect(B, CY, W, XH), rect(W - S, -70, W, XH), rect(92, -206, W, -F, br=120)), W, [(B, CY, M)], TONDO, DRITTO)

g('c', D(I(tonda, rect(-20, -20, 520, 620)), circle(B, CY, M), rect(B, CY - 44, 600, CY + 44)), 520, (), TONDO, 14)
e_y, e_r = CY + 94, 72
g('e', D(tonda, fess(B - 40, 164, 700, 164 + F)), W - 4, [(B, e_y, e_r)], TONDO, TONDO)
sw = 474
g('s', D(rect(0, -OV, sw, XH + OV, 200, 130, 200, 130), fess(196, 357, 700, 357 + F), fess(-200, 169, sw - 196, 169 + F)), sw, (), 16, 16)

nw = 2 * S + F
_n = D(rect(0, 0, nw, XH, 0, 215, 0, 0), fess(S, -200, S + F, 378))
g('n', _n, nw)
g('h', U(_n, rect(0, 0, S, AH)), nw)
g('u', rot(_n, nw, XH), nw)
ms, mf = 186, 50
mw = 3 * ms + 2 * mf
g('m', D(rect(0, 0, mw, XH, 0, 205, 0, 0), fess(ms, -200, ms + mf, 390), fess(2 * ms + mf, -200, 2 * ms + 2 * mf, 390)), mw)
g('r', U(rect(0, 0, S, XH), rect(0, 338, 392, XH, tr=96)), 392, (), DRITTO, 4)
g('t', U(rect(86, 150, 86 + S, 736), rect(0, 418, 396, XH), rect(86, 0, 404, 176, bl=150)), 404, (), 8, 10)
g('f', U(rect(86, 0, 86 + S, 610), D(rect(86, 420, 432, 812, tl=200), rect(86 + S, 380, 500, 648)), rect(0, 418, 402, XH)), 432, (), 8, 0)
_i = rect(0, 0, S, XH)
g('dotlessi', _i, S)
g('i', U(_i, circle(S / 2, 738, 104)), S)
g('j', U(rect(96, -80, 96 + S, XH), rect(0, -206, 96 + S, -50, br=140), circle(96 + S / 2, 738, 104)), 96 + S, (), -30, DRITTO)
g('l', rect(0, 0, S, AH), S)
g('k', U(rect(0, 0, S, AH), poly((S - 4, 322), (368, XH), (606, XH), (438, 292), (630, 0), (384, 0), (S - 4, 268))), 630, (), DRITTO, DIAG)
g('v', D(poly((0, XH), (556, XH), (380, 0), (176, 0)), poly((226, XH + 10), (330, XH + 10), (278, 196))), 556, (), DIAG, DIAG)
g('w', poly((0, XH), (206, XH), (270, 236), (330, XH), (520, XH), (580, 236), (644, XH), (850, XH), (704, 0), (492, 0), (425, 296), (358, 0), (146, 0)), 850, (), DIAG, DIAG)
g('x', poly((0, XH), (236, XH), (298, 430), (360, XH), (596, XH), (428, 290), (606, 0), (364, 0), (298, 142), (232, 0), (-10, 0), (168, 290)), 596, (), DIAG, DIAG)
g('y', U(D(poly((0, XH), (556, XH), (380, 0), (176, 0)), poly((226, XH + 10), (330, XH + 10), (278, 196))), poly((176, 0), (380, 0), (318, DH), (74, DH), (74, -44), (160, -44))), 556, (), DIAG, DIAG)
g('z', poly((0, XH), (474, XH), (474, 392), (264, 164), (474, 164), (474, 0), (0, 0), (0, 172), (210, 400), (0, 400)), 474, (), 22, 22)

# maiuscole
C = 210
R = (CH + 16) / 2
CC = CH / 2
g('A', D(poly((0, 0), (236, CH), (484, CH), (720, 0)), poly((262, -10), (458, -10), (412, 148), (308, 148))), 720, [(360, 338, 80)], 0, 0)
g('B', U(rect(0, 0, C, CH), rect(0, 350, 516, CH, tr=185, br=170), rect(0, 0, 556, 410, tr=190, br=205)), 556, [(272, 552, 64), (286, 200, 78)], 40, 18)
g('C', D(I(circle(R, CC, R), rect(0, -20, 668, 800)), circle(R, CC, 146), rect(R, CC - 62, 800, CC + 62)), 668, (), TONDO, 24)
g('D', U(rect(0, 0, 256, CH), I(circle(250, CC, CC), rect(250, -20, 900, 900))), 250 + CC, [(292, CC, 130)], 40, TONDO)
g('E', D(rect(0, 0, 490, CH), fess(C, 470, 800, 470 + F), fess(C, 220, 800, 220 + F)), 490, (), 40, 18)
g('F', D(rect(0, 0, 488, CH), fess(C, 470, 800, 470 + F), rect(C, -20, 800, 236)), 488, (), 40, 6)
g('G', D(circle(R, CC, R), circle(R, CC, 146), rect(R, CC + 14, 800, CC + 104), poly((R + 100, CC + 90), (800, CC + 90), (800, CC + 330))), 2 * R, (), TONDO, 20)
G['G'] = (U(G['G'][0], rect(R - 6, CC - 118, 2 * R - 24, CC + 14)),) + G['G'][1:]
hw = 2 * 262 + F
g('H', D(rect(0, 0, hw, CH), fess(262, 470, 262 + F, 1200), fess(262, -400, 262 + F, 274)), hw, (), 40, 40)
g('I', rect(0, 0, C + 6, CH), C + 6, (), 40, 40)
g('J', U(rect(196, 150, 410, CH), rect(0, -8, 410, 270, bl=190, br=215)), 410, (), 10, 38)
g('K', U(rect(0, 0, C, CH), poly((C - 4, 420), (420, CH), (690, CH), (486, 384), (716, 0), (440, 0), (C - 4, 352))), 716, (), 40, 0)
g('L', U(rect(0, 0, C, CH), rect(0, 0, 462, 206)), 462, (), 40, 8)
g('M', U(rect(0, 0, 206, CH), rect(620, 0, 826, CH), poly((0, CH), (258, CH), (413, 420), (568, CH), (826, CH), (520, 90), (306, 90))), 826, (), 40, 40)
g('N', U(rect(0, 0, 204, CH), rect(434, 0, 638, CH), poly((0, CH), (232, CH), (638, 0), (406, 0))), 638, (), 40, 40)
g('O', circle(R, CC, R), 2 * R, [(R, CC, 172)], TONDO, TONDO)
pr = 252
_p = U(rect(0, 0, C, CH), rect(0, CH - 2 * pr, 310, CH), circle(310, CH - pr, pr))
g('P', _p, 310 + pr, [(300, CH - pr, 92)], 40, 10)
g('Q', U(circle(R, CC, R), poly((430, 250), (590, 250), (790, -60), (560, -60))), 2 * R + 10, [(R, CC, 172)], TONDO, 4)
g('R', U(_p, poly((C - 4, 300), (430, 330), (628, 0), (372, 0), (C - 4, 262))), 628, [(300, CH - pr, 92)], 40, 4)
Sw = 566
g('S', D(rect(0, -8, Sw, CH + 8, 250, 170, 250, 170), fess(222, 474, 900, 474 + F + 6), fess(-300, 210, Sw - 222, 210 + F + 6)), Sw, (), 18, 18)
g('T', U(rect(0, CH - 190, 566, CH), rect(178, 0, 388, CH)), 566, (), 8, 8)
g('U', D(rect(0, -8, 590, CH, bl=270, br=270), fess(268, 232, 268 + F, 1200)), 590, (), 38, 38)
g('V', D(poly((0, CH), (684, CH), (452, 0), (232, 0)), poly((248, CH + 10), (436, CH + 10), (342, 270))), 684, (), 0, 0)
g('W', poly((0, CH), (226, CH), (304, 300), (376, CH), (598, CH), (670, 300), (748, CH), (974, CH), (796, 0), (560, 0), (487, 390), (414, 0), (178, 0)), 974, (), 0, 0)
g('X', poly((0, CH), (260, CH), (342, 560), (424, CH), (684, CH), (480, 380), (696, 0), (432, 0), (342, 192), (252, 0), (-12, 0), (204, 380)), 684, (), 0, 0)
g('Y', U(rect(232, 0, 442, 330), D(poly((0, CH), (674, CH), (442, 250), (232, 250)), poly((250, CH + 10), (424, CH + 10), (337, 470)))), 674, (), 0, 0)
g('Z', poly((0, CH), (570, CH), (570, 540), (300, 204), (570, 204), (570, 0), (0, 0), (0, 204), (270, 540), (0, 540)), 570, (), 20, 20)

# cifre: lo zero è una moneta intera
g('zero', circle(R, CC, R), 2 * R, [(R, CC, 178)], TONDO, TONDO)
g('one', U(rect(140, 0, 352, CH), poly((0, 520), (0, 604), (196, CH), (352, CH), (352, 520))), 352, (), 12, 36)
g('two', D(rect(0, 0, 540, CH + 8, 215, 265, 0, 0), fess(-300, 470, 296, 470 + F), poly((-20, 500), (-20, 206), (0, 206), (150, 474), (150, 500)), poly((262, 200), (560, 200), (560, 452), (538, 452))), 540, (), 18, 18)
g('three', D(U(circle(262, 540, 212), circle(272, 236, 244), rect(30, 540, 262, CH + 8, tl=120), rect(20, -8, 272, 236, bl=120)), fess(-300, 514, 268, 514 + F), fess(-300, 206, 272, 206 + F), rect(-40, 230, 112, 540)), 516, (), 14, 14)
g('four', poly((0, 142), (0, 306), (290, CH), (542, CH), (542, 306), (630, 306), (630, 142), (542, 142), (542, 0), (330, 0), (330, 142)), 630, [(300, 366, 72)], 10, 8)
g('five', D(U(rect(18, 230, 236, CH), rect(18, 556, 498, CH), circle(268, 242, 250), rect(18, -8, 268, 240, bl=130)), fess(-300, 206, 270, 206 + F), rect(236, 502, 600, 556)), 518, (), 18, 14)
x6, y6 = 268, CH
tx, ty = tangente(x6, y6, B, CY, B, +1)
vx, vy = x6 - tx, y6 - ty
g('six', U(bowl, poly((x6, y6), (x6 + 244, y6), (x6 + 244 - vx * 0.75, y6 - vy * 0.75), (tx, ty))), W, [(B, CY, M)], 14, 14)
g('nine', rot(U(bowl, poly((x6, y6), (x6 + 244, y6), (x6 + 244 - vx * 0.75, y6 - vy * 0.75), (tx, ty))), W, CH), W, [(W - B, CH - CY, M)], 14, 14)
g('seven', poly((0, CH), (524, CH), (524, 570), (318, 0), (80, 0), (274, 540), (0, 540)), 524, (), 12, 2)
g('eight', U(circle(276, 540, 212), circle(276, 238, 246)), 552, [(276, 546, 66), (276, 228, 84)], 14, 14)

# segni
er = R
ex = 70 + er
g('euro', D(U(D(I(circle(ex, CC, er), rect(0, -20, 716, 800)), circle(ex + 20, CC, 150), rect(ex + 20, CC - 74, 900, CC + 74)), rect(0, CC + 27, ex - 40, CC + 137), rect(0, CC - 137, ex - 40, CC - 27), rect(ex - 230, CC - 40, ex - 40, CC + 40)), fess(-300, CC - 27, 214, CC + 27)), 716, (), 10, 8)
g('percent', U(circle(178, CH - 170, 178), circle(622, 170, 178), poly((512, CH), (690, CH), (288, 0), (110, 0))), 800, [(178, CH - 170, 70), (622, 170, 70)], 14, 14)
g('period', circle(104, 96, 104), 208, (), 16, 16)
g('comma', U(circle(104, 96, 104), poly((50, 20), (206, 70), (120, -150), (4, -150))), 208, (), 14, 16)
g('colon', U(circle(104, 96, 104), circle(104, 440, 104)), 208, (), 20, 20)
g('semicolon', U(circle(104, 96, 104), poly((50, 20), (206, 70), (120, -150), (4, -150)), circle(104, 440, 104)), 208, (), 20, 20)
g('exclam', U(poly((0, CH), (216, CH), (186, 250), (30, 250)), circle(108, 96, 104)), 216, (), 26, 26)
g('question', U(D(U(circle(258, 500, 252), rect(30, 500, 258, CH + 8, tl=140)), rect(-20, 236, 258 - 104, 474), fess(-300, 474, 270, 474 + F)), rect(154, 230, 362, 330), circle(258, 96, 104)), 510, (), 12, 12)
g('hyphen', rect(0, 200, 290, 364), 290, (), 24, 24)
g('endash', rect(0, 200, 460, 364), 460, (), 20, 20)
g('emdash', rect(0, 200, 760, 364), 760, (), 20, 20)
g('plus', U(rect(0, 200, 480, 364), rect(158, 42, 322, 522)), 480, (), 22, 22)
g('multiply', T(U(rect(-240, -78, 240, 78), rect(-78, -240, 78, 240)), .7071, .7071, -.7071, .7071, 230, 282), 460, (), 20, 20)
g('equal', U(rect(0, 312, 460, 452), rect(0, 112, 460, 252)), 460, (), 24, 24)
g('slash', poly((250, CH + 40), (440, CH + 40), (190, -80), (0, -80)), 440, (), 0, 0)
g('parenleft', D(circle(400, 330, 400, 520), circle(560, 330, 350, 470), rect(300, -300, 1200, 1000)), 300, (), 24, 0)
g('parenright', T(D(circle(400, 330, 400, 520), circle(560, 330, 350, 470), rect(300, -300, 1200, 1000)), xx=-1, dx=300), 300, (), 0, 24)
g('quoteright', move(U(circle(104, 96, 104), poly((50, 20), (206, 70), (120, -150), (4, -150))), 0, 606), 208, (), 8, 8)
g('quoteleft', move(rot(U(circle(104, 96, 104), poly((50, 20), (206, 70), (120, -150), (4, -150))), 208, 0), 0, 650), 208, (), 8, 8)
_q = G['quoteright'][0]; _ql = G['quoteleft'][0]
g('quotedblright', U(_q, move(_q, 236)), 444, (), 8, 8)
g('quotedblleft', U(_ql, move(_ql, 236)), 444, (), 8, 8)
g('quotesingle', poly((0, CH + 20), (190, CH + 20), (150, 460), (40, 460)), 190, (), 14, 14)
g('quotedbl', U(poly((0, CH + 20), (190, CH + 20), (150, 460), (40, 460)), poly((230, CH + 20), (420, CH + 20), (380, 460), (270, 460))), 420, (), 14, 14)
_gl = poly((0, 282), (150, 500), (320, 500), (190, 282), (320, 64), (150, 64))
g('guillemotleft', U(_gl, move(_gl, 250)), 570, (), 14, 14)
g('guillemotright', T(U(_gl, move(_gl, 250)), xx=-1, dx=570), 570, (), 14, 14)
g('ellipsis', U(circle(104, 96, 104), circle(364, 96, 104), circle(624, 96, 104)), 728, (), 20, 20)
g('periodcentered', circle(96, 300, 96), 192, (), 20, 20)
g('degree', circle(150, CH - 140, 150), 300, [(150, CH - 140, 62)], 10, 10)
g('ampersand', D(U(circle(284, 548, 204), circle(286, 236, 244), poly((286, 236), (420, 420), (640, 420), (560, 150), (690, 0), (420, 0)))), 690, [(284, 556, 62), (276, 226, 82)], 12, 0)
g('asterisk', U(*[T(rect(-46, -10, 46, 190), math.cos(a), math.sin(a), -math.sin(a), math.cos(a), 190, 560) for a in [i * 2 * math.pi / 5 for i in range(5)]]), 380, (), 10, 10)

# accenti
ACC = {
    'grave': poly((-170, 824), (52, 824), (124, 632), (-32, 632)),
    'acute': poly((170, 824), (-52, 824), (-124, 632), (32, 632)),
    'circumflex': poly((-190, 632), (-70, 824), (70, 824), (190, 632), (54, 632), (0, 706), (-54, 632)),
    'dieresis': U(circle(-116, 722, 88), circle(116, 722, 88)),
    'tilde': poly((-190, 660), (-120, 800), (-10, 780), (60, 740), (100, 800), (200, 800), (130, 656), (30, 672), (-50, 716), (-90, 660)),
    'caron': poly((-190, 824), (-70, 632), (70, 632), (190, 824), (54, 824), (0, 750), (-54, 824)),
    'cedilla': poly((-40, 10), (60, 10), (30, -50), (120, -80), (90, -216), (-110, -216), (-100, -130), (-10, -130), (-20, -80), (-80, -60)),
}


def acc(nome, base, a, dx=0):
    f, w, m, l, r = G[base]
    cx = w / 2 + dx
    dy = (CH - XH + 18) if (base[0].isupper() and a != 'cedilla') else 0
    g(nome, U(f, move(ACC[a], cx, dy)), w, m, l, r)


UNI = {}
for c in 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ':
    UNI[ord(c)] = c
for n, c in dict(zero='0', one='1', two='2', three='3', four='4', five='5', six='6', seven='7', eight='8', nine='9',
                 euro='€', percent='%', period='.', comma=',', colon=':', semicolon=';', exclam='!', question='?', hyphen='-', endash='–',
                 emdash='—', plus='+', multiply='×', equal='=', slash='/', parenleft='(', parenright=')', quoteright='’', quoteleft='‘',
                 quotedblright='”', quotedblleft='“', quotesingle="'", quotedbl='"', guillemotleft='«', guillemotright='»', ellipsis='…',
                 periodcentered='·', degree='°', ampersand='&', asterisk='*').items():
    UNI[ord(c)] = n
NOMI = {'à': ('a', 'grave'), 'á': ('a', 'acute'), 'â': ('a', 'circumflex'), 'ä': ('a', 'dieresis'), 'è': ('e', 'grave'), 'é': ('e', 'acute'),
        'ê': ('e', 'circumflex'), 'ë': ('e', 'dieresis'), 'ì': ('dotlessi', 'grave'), 'í': ('dotlessi', 'acute'), 'î': ('dotlessi', 'circumflex'),
        'ï': ('dotlessi', 'dieresis'), 'ò': ('o', 'grave'), 'ó': ('o', 'acute'), 'ô': ('o', 'circumflex'), 'ö': ('o', 'dieresis'), 'ù': ('u', 'grave'),
        'ú': ('u', 'acute'), 'û': ('u', 'circumflex'), 'ü': ('u', 'dieresis'), 'ç': ('c', 'cedilla'), 'ñ': ('n', 'tilde'), 'č': ('c', 'caron'),
        'š': ('s', 'caron'), 'ž': ('z', 'caron'),
        'À': ('A', 'grave'), 'Á': ('A', 'acute'), 'È': ('E', 'grave'), 'É': ('E', 'acute'), 'Ì': ('I', 'grave'), 'Ò': ('O', 'grave'),
        'Ó': ('O', 'acute'), 'Ù': ('U', 'grave'), 'Ú': ('U', 'acute'), 'Ä': ('A', 'dieresis'), 'Ö': ('O', 'dieresis'), 'Ü': ('U', 'dieresis'), 'Ç': ('C', 'cedilla')}
for ch, (b, a) in NOMI.items():
    nome = 'uni%04X' % ord(ch)
    acc(nome, b, a)
    UNI[ord(ch)] = nome

# ---------- avvicinamenti tra coppie ----------
tonde = 'o c e d q g a uni00F2 uni00F3 uni00E8 uni00E9 uni00E0'
KERN = f'''
@tonde=[{tonde}]; @punto=[period comma ellipsis]; @apice=[quoteright quotesingle quotedblright];
@diag=[v w y]; @tondeSx=[o b p e uni00F2 uni00E8 uni00E9];
feature kern {{
  pos T @tonde -46; pos T [s z] -30; pos T [v w y] -10; pos T @punto -110; pos T hyphen -80;
  pos [V W Y] @tonde -56; pos [V W Y] [r u n m] -34; pos [V W Y A] @punto -60; pos [P F] @tonde -26; pos [P F] @punto -120; pos F [a o e] -40;
  pos [A L] [T V W Y] -70; pos [T V W Y] A -70; pos A [v y w] -36; pos L [v y] -46; pos L @apice -120; pos A @apice -60;
  pos r @tonde 12; pos r @punto -90; pos r hyphen -40; pos r [t f v w y z] 22;
  pos f @tonde 4; pos f @punto -60; pos f @apice 40; pos f i 34; pos f [l h k b] 24; pos f [dotlessi uni00EC] 40;
  pos @diag @tonde -20; pos @tondeSx @diag -20; pos @diag @punto -90; pos @tondeSx x -14; pos x @tonde -14; pos k @tonde -20; pos c [k h l] 0;
  pos [t c] @tonde -8; pos @tondeSx [t f] -4; pos a [t f v w y] -12;
  pos @apice @tonde -60; pos @apice s -50; pos [l d] @apice -10; pos n @apice -50; pos [a o e u] @apice -44;
  pos one one -20; pos one [period comma] -34; pos [period comma] [zero six nine four one] -30; pos [zero six nine eight five three two] [period comma] -30;
  pos seven [period comma] -130; pos seven four -50; pos [zero six eight nine] seven -26; pos four [one seven] -30; pos zero zero -6; pos four zero -14; pos seven zero -20; pos two four -16;
  pos space T -30; pos T space -30; pos slash slash -90;
}} kern;
'''


# ---------- costruzione dei file ----------
def tt(p):
    q = TTGlyphPen(None)
    p2 = P(); p.draw(p2.getPen(glyphSet=None))
    p2.simplify(fix_winding=True, keep_starting_points=False, clockwise=True)
    p2.draw(Cu2QuPen(q, 0.6, reverse_direction=False))
    return q.glyph()


def costruisci(uscita, piena):
    nomi = ['.notdef', 'space', 'uni00A0', 'uni202F'] + list(G)
    glifi, metriche, strati = {}, {}, {}
    vuoto = TTGlyphPen(None).glyph()
    glifi['.notdef'] = tt(D(rect(0, 0, 400, CH), rect(60, 60, 340, CH - 60))); metriche['.notdef'] = (460, 0)
    for n, w in (('space', 226), ('uni00A0', 226), ('uni202F', 120)):
        glifi[n] = vuoto; metriche[n] = (w, 0)
    extra = []
    for n, (forma, w, monete, l, r) in G.items():
        corpo = move(D(forma, *[circle(*m) for m in monete]), l)
        glifi[n] = tt(corpo); metriche[n] = (round(w + l + r), None)
        if piena and monete:
            # la stessa moneta del logo: bordo scuro in basso a sinistra, faccia oro, anello chiaro
            bordo, faccia, anello = P(), P(), P()
            for (x, y, rr) in monete:
                x += l
                o = rr * 0.12
                buco = circle(x, y, rr + 1.5)
                bordo = U(bordo, buco)
                f = I(circle(x + o, y + o, rr + 1.5), buco)
                faccia = U(faccia, f)
                if rr > 75:
                    anello = U(anello, D(circle(x + o * .8, y + o * .8, rr * .72), circle(x + o * .8, y + o * .8, rr * .60)))
            L = [(n, 0xFFFF)]
            for suff, forma2, col in (('.bordo', bordo, 0), ('.faccia', faccia, 1), ('.anello', anello, 2)):
                if any(True for _ in forma2.segments):
                    glifi[n + suff] = tt(forma2); metriche[n + suff] = (round(w + l + r), None); extra.append(n + suff); L.append((n + suff, col))
            strati[n] = L
    ordine = nomi + extra
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(ordine)
    cmap = {32: 'space', 0xA0: 'uni00A0', 0x202F: 'uni202F', 0x131: 'dotlessi'}; cmap.update(UNI)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glifi)
    tab = fb.font['glyf']
    met = {}
    for n in ordine:
        a = metriche[n][0]; gl = tab[n]
        met[n] = (a, getattr(gl, 'xMin', 0) or 0)
    fb.setupHorizontalMetrics(met)
    fb.setupHorizontalHeader(ascent=960, descent=-240)
    nome = 'Spicciola' if piena else 'Spicciola Vuota'
    fb.setupNameTable({'familyName': nome, 'styleName': 'Regular', 'uniqueFontIdentifier': nome + ' 1.0', 'fullName': nome,
                       'psName': nome.replace(' ', ''), 'version': 'Version 1.000', 'copyright': 'Carattere disegnato per Spicci (spiccibonus.it), 2026. Tutti i diritti riservati.'})
    fb.setupOS2(sTypoAscender=960, sTypoDescender=-240, sTypoLineGap=0, usWinAscent=1010, usWinDescent=260, sxHeight=XH, sCapHeight=CH, usWeightClass=900, fsSelection=0x40)
    fb.setupPost()
    addOpenTypeFeaturesFromString(fb.font, KERN)
    if piena:
        fb.font['COLR'] = buildCOLR(strati, version=0, glyphMap=fb.font.getReverseGlyphMap())
        fb.font['CPAL'] = buildCPAL([[(0xE5 / 255, 0x98 / 255, 0x24 / 255, 1), (1, 0xCB / 255, 0x4B / 255, 1), (1, 0xE8 / 255, 0x9E / 255, 1)]])
    fb.font.flavor = 'woff2'
    fb.save(uscita)
    return os.path.getsize(uscita)


if __name__ == '__main__':
    dove = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
    for f, piena in (('spicciola.woff2', True), ('spicciola-vuota.woff2', False)):
        print(f, costruisci(os.path.join(dove, f), piena), 'byte')
