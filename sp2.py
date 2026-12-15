"""Aggiornamento facoltativo di Spicci sp1 a sp2. Richiede Python 3.11+.
Scaricare la revisione approvata prima di eseguirla. Verificare sempre SHA-256
con un secondo canale. Nessuna modifica alle porte o a Caddy.
"""
from pathlib import Path
from contextlib import closing
import fcntl
import hashlib
import http.client
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time

VECCHIO = "a3edf5c39b281662e4e259e3285172db242865bb85dd1a2321e8717e829473c0"
APP = Path("/opt/spicci/contatore.py")
BASE = Path("/var/lib/spicci/conteggi.sqlite")
SERVIZIO = "spicci.service"

def verifica(ok, titolo):
    if not ok:
        raise RuntimeError(titolo)

def salute(porta,atteso):
    c=http.client.HTTPConnection("127.0.0.1", porta, timeout=3)
    try:
        c.request("GET","/salute")
        r=c.getresponse()
        return r.status==200 and json.loads(r.read(300))=={"stato":"ok","versione":atteso}
    finally:
        c.close()

def controlla_servizio(atteso):
    for _ in range(18):
        try:
            if salute(8787,atteso) and salute(80,atteso):
                return
        except (OSError,ValueError,http.client.HTTPException):
            pass
        time.sleep(0.5)
    raise RuntimeError("Il contatore o il proxy non restituisce la versione attesa")

def riavvia(ver):
    subprocess.run(["/usr/bin/systemctl","restart",SERVIZIO],check=True,timeout=60)
    controlla_servizio(ver)

def sostituisci(path,dati):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as t:
        nome=Path(t.name)
        t.write(dati)
        t.flush()
        os.fchmod(t.fileno(),0o644)
        os.fsync(t.fileno())
    try:
        os.replace(nome,path)
    finally:
        nome.unlink(missing_ok=True)

def applica(path,path_db,copie,ricarica):
    vecchio=path.read_bytes()
    verifica(hashlib.sha256(vecchio).hexdigest()==VECCHIO,'La versione sp1 non corrisponde alla versione approvata.')
    with tempfile.TemporaryDirectory() as work:
        candidato=Path(work)/'contatore.py'
        candidato.write_text(CODICE)
        verifica(hashlib.sha256(candidato.read_bytes()).hexdigest()==NUOVO,'Sorgente sp2 incoerente')
        prova(path,candidato)
        prima,dopo=carica(path),carica(candidato)
        prima.DB=path_db
        cart=Path(tempfile.mkdtemp(prefix='spicci-prima-sp2-',dir=copie))
        (cart/'contatore.py').write_bytes(vecchio)
        copia=cart/'conteggi.sqlite'
        prima.copia(copia)
        print('SPICCI_COPIA_OK',cart,flush=True)
        prima.DB=copia
        mese=prima.oggi().isoformat()[:7]
        report=prima.esporta(mese)
        dopo.DB=Path(work)/'collaudo.sqlite'
        shutil.copyfile(copia,dopo.DB)
        dopo.prepara()
        secondo=dopo.esporta(mese)
        verifica(all(report[k]==secondo[k] for k in ('totali','giorni')),'Migrazione non coerente')
        with closing(sqlite3.connect(dopo.DB)) as db:
            verifica(db.execute('PRAGMA integrity_check').fetchone()==('ok',),'Prova migrazione non riuscita')
        print('SPICCI_PROVA_OK',flush=True)
        verifica(path.read_bytes()==vecchio,'Il programma è stato modificato durante la prova')
        try:
            sostituisci(path,candidato.read_bytes())
            ricarica('sp2')
            dopo.DB=path_db
            esito=dopo.esporta(mese)
            verifica(all(esito['totali'][k]>=v for k,v in report['totali'].items()),'Totali ridotti')
            print('SPICCI_SP2_OK',flush=True)
        except BaseException:
            # sp1 ignora la tabella aggiuntiva. Nessun ripristino distruttivo di SQLite.
            sostituisci(path,vecchio)
            ricarica('sp1')
            print('SPICCI_RIPRISTINO_SP1_OK',flush=True)
            raise

def avvio():
    if sys.argv[1:]!=['--applica'] or not sys.flags.isolated or not __debug__:
        raise SystemExit("Avvio previsto con python3 -I -B e opzione --applica")
    verifica(os.geteuid()==0,'Serve un amministratore')
    os.umask(0o077)
    os.environ.pop('SPICCI_DB',None)
    verifica(APP.is_file() and BASE.is_file() and APP.resolve()==APP and BASE.resolve()==BASE,'Percorsi non previsti')
    for p in (APP,APP.parent):
        verifica(p.stat().st_uid==0 and not p.stat().st_mode & 0o022,'Permessi non previsti')
    with open('/root/.spicci-aggiornamento.lock','a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        controlla_servizio('sp1')
        applica(APP,BASE,Path('/root'),riavvia)


# Collaudo dei due protocolli su dati fittizi.
from pathlib import Path
from contextlib import closing
import datetime as dt, json, sqlite3, io, importlib.util, tempfile, os
def carica(path):
    spec=importlib.util.spec_from_file_location('contatore',path)
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod
def prova(vecchio,nuovo):
    if not __debug__: raise RuntimeError('Usare Python senza -O')
    with tempfile.TemporaryDirectory() as work:
        work=Path(work)
        a,b=map(carica,(vecchio,nuovo))
        giorno=dt.date(2026,12,15)
        a.oggi=b.oggi=lambda:giorno
        mese='2026-12'
        a.DB=b.DB=work/'vuota.sqlite'
        def manda(app,x,stato=204,**kw):
            body=json.dumps(x).encode() if not isinstance(x,bytes) else x
            record=[]
            env=dict(PATH_INFO='/v1/evento',REQUEST_METHOD='POST',HTTP_ORIGIN=a.ORIGINE,CONTENT_TYPE='text/plain',CONTENT_LENGTH=str(len(body)))
            env['wsgi.input']=io.BytesIO(body)
            env.update(kw)
            out=b''.join(app.application(env,lambda s,h:record.append(int(s.split()[0]))))
            assert record==[stato], (stato,record)
            return out
        g=dict(v='sp1',e='page_view',fonte='diretto',**{k:k in ('visita','browser') for k in a.FLAG})
        h=dict(g,v='sp2',voce='home')
        i=dict(h,e='sp_apri_ente',voce='inps',browser=False,visita=False,primo_ente=True,fonte='nessuna')
        a.prepara()
        manda(a,g)
        manda(a,h,400)
        primo=a.esporta(mese)
        a.copia(work/'iniziale.db')
        b.prepara()
        assert b.esporta(mese)['totali']==primo['totali']
        assert b.esporta(mese)['versione']=='sp1'
        assert json.loads(manda(b,b'',200,PATH_INFO='/salute',REQUEST_METHOD='GET'))=={'versione':'sp2','stato':'ok'}
        manda(b,g)
        manda(b,h)
        manda(b,i)
        for err in [dict(h,voce='inps'),dict(i,voce='home'),dict(h,voce='salute'),dict(h,voce='https://spiccibonus.it/'),dict(h,voce=['home']),dict(h,voce=0),dict(h,isee=10),dict(i,q='test'),dict(g,voce='home'),dict(g,v='sp2'),dict(h,e='sp_ricerca_completata'),dict(h,e='sp_contatto_pro'),dict(i,voce='__proto__'),dict(h,e={}),dict(h,voce='../home'),dict(g,v='sp3'),json.dumps(h).replace('{','{"voce":"home",').encode()]:
            manda(b,err,400)
        for k in ['HTTP_REFERER','HTTP_COOKIE','HTTP_ORIGIN']:
            manda(b,h,403,**{k:'prova'})
        manda(b,h,404,QUERY_STRING='x')
        manda(b,h,404,PATH_INFO='/export')
        manda(b,b'x'*513,413)
        manda(b,h,HTTP_USER_AGENT='bot')
        with closing(sqlite3.connect(b.DB)) as db,db:
            db.execute("INSERT INTO voci VALUES ('2023-12','pagine','home',11)")
            db.execute("INSERT INTO voci VALUES ('2024-01','pagine','home',12)")
            db.execute("CREATE TRIGGER stop BEFORE INSERT ON voci BEGIN SELECT RAISE(ABORT,'errore di prova'); END;")
        manda(b,h,503)
        b.prepara()
        with closing(sqlite3.connect(b.DB)) as db,db:
            db.execute("DROP TRIGGER stop")
            assert db.execute('SELECT DISTINCT mese FROM voci ORDER BY mese').fetchall()==[('2024-01',),('2026-12',)]
        r=b.esporta(mese)
        assert (r['totali']['pagine'],r['totali']['enti'])==(3,1)
        assert r['classifiche']==dict(pagine={'home':1},enti={'inps':1})
        assert a.esporta(mese)['totali']==r['totali']
        for k,base in [('pagine',h),('enti',i)]:
            for codice in b.VOCI[k]:
                manda(b,dict(base,voce=codice))
        r=b.esporta(mese)
        b.copia(work/'copia.db')
        b.DB=work/'copia.db'
        rip=b.esporta(mese)
        assert all(rip[k]==r[k] for k in ('totali','giorni','classifiche'))
        assert r['versione']=='sp2'
        assert not any('http' in k for t in r['classifiche'].values() for k in t)
        print('SPICCI_TEST_ISOLATO_OK')

NUOVO="661bdd3c33f3514c0db3a3c0dd97a24ec5a9e1801b3bdf72047c18e63f93d501"
CODICE = r'''"""Spicci sp2. Compatibile con sp1. Riceve solo incrementi predefiniti. Esportazione locale da console."""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import threading
import time
from contextlib import closing
from zoneinfo import ZoneInfo

DB = Path(os.environ.get("SPICCI_DB","/var/lib/spicci/conteggi.sqlite"))
ZONA = ZoneInfo("Europe/Rome")
ORIGINE = "https://spiccibonus.it"
EVENTI = {"page_view":"pagine","sp_ricerca_completata":"ricerche","sp_apri_ente":"enti","sp_contatto_pro":"pro"}
FLAG = ("browser","visita","ritorno","prima_ricerca","primo_ente","percorso")
FONTI = ("diretto","ricerca","social","altro")
CAMPI = (*EVENTI.values(),*FLAG,*FONTI)
SCHEMA = frozenset(("v","e","fonte",*FLAG))
VOCI = {'pagine': ('home', 'temi', 'tema', 'novita', 'indice', 'scadenze', 'regioni', 'reg', 'com', 'altre_schede', 'fonti', 'aiuto', 'chi', 'contatti', 'pro', 'sponsor', 'altro', 'colonnine', 'auto', 'mobili', 'sabatini', 'moto', 'retrofit', 'eco', 'casa', 'solare'), 'enti': ('inps', 'entrate', 'mimit', 'invitalia', 'mit', 'altri', 'colonnine', 'auto', 'mobili', 'sabatini', 'moto', 'retrofit', 'eco', 'casa')}
BOTS = re.compile(r"bot\b|spider|crawler|headless|preview|slurp",re.I)
guardia = threading.Lock()
finestra = -1
limiti = {}
sale = secrets.token_bytes(32)

def ammetti(peer):
    global finestra, sale
    m = int(time.monotonic() // 60)
    with guardia:
        if m != finestra:
            limiti.clear()
            finestra, sale = m, secrets.token_bytes(32)
        k = hashlib.blake2b(peer.encode(),key=sale,digest_size=16).digest()
        if len(limiti) >= 30000 and k not in limiti:
            return False
        limiti[k] = limiti.get(k,0)+1
        return limiti[k] <= 120

def oggetto(pairs):
    x = dict(pairs)
    if len(x) != len(pairs):
        raise ValueError("chiave duplicata")
    return x

def decodifica(raw):
    x = json.loads(raw.decode("utf-8"), object_pairs_hook=oggetto)
    if not isinstance(x,dict):
        raise ValueError("schema")
    dettaglio = None
    if x.get("v")=="sp2":
        if x.keys()!=SCHEMA|{"voce"} or type(x["e"]) is not str:
            raise ValueError("schema")
        tipo = EVENTI.get(x["e"])
        if type(x["voce"]) is not str or x["voce"] not in VOCI.get(tipo,()):
            raise ValueError("voce non ammessa")
        dettaglio = (tipo,x["voce"])
    elif x.keys()!=SCHEMA or x["v"]!="sp1":
        raise ValueError("schema")
    if type(x["e"]) is not str or x["e"] not in EVENTI or any(type(x[f]) is not bool for f in FLAG):
        raise ValueError("valori")
    if x["fonte"] not in (FONTI if x["visita"] else ("nessuna",)):
        raise ValueError("fonte")
    if (x["browser"] or x["ritorno"]) and not x["visita"]:
        raise ValueError("visita")
    e = EVENTI[x["e"]]
    if (x["prima_ricerca"] and e!="ricerche") or ((x["primo_ente"] or x["percorso"]) and e!="enti"):
        raise ValueError("sequenza")
    if x["visita"] and (x["percorso"] or (e=="enti" and not x["primo_ente"]) or (e=="ricerche" and not x["prima_ricerca"])):
        raise ValueError("inizio")
    return [int(c==e or c==x["fonte"] or x.get(c) is True) for c in CAMPI], dettaglio

def oggi():
    return dt.datetime.now(ZONA).date()

def soglia(d):
    anno,mese=divmod(d.year*12+d.month-1-35,12)
    return dt.date(anno,mese+1,1).isoformat()

def prepara():
    with closing(sqlite3.connect(DB,timeout=5)) as db, db:
        db.execute("CREATE TABLE IF NOT EXISTS giorni (giorno TEXT PRIMARY KEY, "+
                   ", ".join(c+" INTEGER NOT NULL" for c in CAMPI)+") WITHOUT ROWID")
        db.execute("CREATE TABLE IF NOT EXISTS voci (mese TEXT NOT NULL, tipo TEXT NOT NULL, "
                   "codice TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(mese,tipo,codice)) WITHOUT ROWID")
        inizio = soglia(oggi())
        db.execute("DELETE FROM giorni WHERE giorno < ?",(inizio,))
        db.execute("DELETE FROM voci WHERE mese < ?",(inizio[:7],))

INCREMENTA = ("INSERT INTO giorni (giorno,"+",".join(CAMPI)+") VALUES ("+
              ",".join(["?"]*(1+len(CAMPI)))+") ON CONFLICT(giorno) DO UPDATE SET "+
              ",".join(c+"="+c+"+excluded."+c for c in CAMPI))

def scrivi(inc, dettaglio=None):
    with closing(sqlite3.connect(DB,timeout=5)) as db, db:
        data = oggi().isoformat()
        db.execute(INCREMENTA,[data,*inc])
        if dettaglio is not None:
            db.execute("INSERT INTO voci (mese,tipo,codice,n) VALUES (?,?,?,1) "
                       "ON CONFLICT(mese,tipo,codice) DO UPDATE SET n=n+1",(data[:7],*dettaglio))

def esporta(mese):
    if not re.fullmatch(r"[0-9]{4}-(0[1-9]|1[0-2])",mese):
        raise ValueError("mese atteso AAAA-MM")
    if not soglia(oggi())[:7] <= mese <= oggi().isoformat()[:7]:
        raise ValueError("mese fuori intervallo")
    with closing(sqlite3.connect(DB.resolve().as_uri()+"?mode=ro",uri=True)) as db:
        # Le due letture devono fotografare la stessa transazione.
        db.row_factory=sqlite3.Row
        db.execute("BEGIN")
        dati = {k:{} for k in VOCI}
        for tipo,codice,n in db.execute("SELECT tipo,codice,n FROM voci WHERE mese=? ORDER BY tipo,codice",(mese,)):
            if codice not in VOCI.get(tipo,()) or type(n) is not int or n<=0:
                raise ValueError("conteggio non valido")
            dati[tipo][codice] = n
        rows=[dict(r) for r in db.execute("SELECT * FROM giorni WHERE giorno LIKE ? ORDER BY giorno",(mese+"-%",))]
    rapporto = dict(versione="sp1",mese=mese,fuso="Europe/Rome",estratto=dt.datetime.now(ZONA).isoformat(timespec="seconds"),
                giorni=rows,totali={k:sum(r[k] for r in rows) for k in CAMPI})

    if any(dati.values()):
        if any(sum(v.values())>rapporto["totali"][k] for k,v in dati.items()):
            raise ValueError("totali incoerenti")
        rapporto.update(versione="sp2",classifiche=dati)
    return rapporto

def copia(path):
    with open(path,"xb"):
        pass
    with closing(sqlite3.connect(DB.resolve().as_uri()+"?mode=ro",uri=True)) as src, closing(sqlite3.connect(path)) as dst:
        src.backup(dst)
        if dst.execute("PRAGMA integrity_check").fetchone()[0]!="ok":
            raise RuntimeError("Copia non valida")

def application(env, start_response):
    def rispondi(stato,corpo=b""):
        start_response(stato,[("Content-Type","application/json"),("Content-Length",str(len(corpo))),
            ("Access-Control-Allow-Origin",ORIGINE),("Vary","Origin"),("Cache-Control","no-store"),
            ("X-Content-Type-Options","nosniff")])
        return [corpo]
    path,method = env["PATH_INFO"],env["REQUEST_METHOD"]
    if env.get("QUERY_STRING") or path not in ("/salute","/v1/evento"):
        return rispondi("404 Not Found")
    if path=="/salute":
        if method!="GET":
            return rispondi("405 Method Not Allowed")
        try:
            with closing(sqlite3.connect(DB.resolve().as_uri()+"?mode=ro",uri=True)) as db:
                db.execute("SELECT giorno FROM giorni LIMIT 1").fetchone()
                db.execute("SELECT mese,tipo,codice,n FROM voci LIMIT 1").fetchone()
            return rispondi("200 OK",b'{"stato":"ok","versione":"sp2"}')
        except sqlite3.Error:
            return rispondi("503 Service Unavailable")
    if method!="POST":
        return rispondi("405 Method Not Allowed")
    if env.get("HTTP_ORIGIN")!=ORIGINE or env.get("HTTP_REFERER") or env.get("HTTP_COOKIE"):
        return rispondi("403 Forbidden")
    if not ammetti(env.get("HTTP_X_SPICCI_PEER",env.get("REMOTE_ADDR",""))):
        return rispondi("429 Too Many Requests")
    if BOTS.search(env.get("HTTP_USER_AGENT","")):
        return rispondi("204 No Content")
    if env.get("CONTENT_TYPE","").split(";")[0].strip().lower()!="text/plain":
        return rispondi("415 Unsupported Media Type")
    try:
        n=int(env.get("CONTENT_LENGTH") or "0")
        if not 1<=n<=512:
            return rispondi("413 Payload Too Large")
        raw=env["wsgi.input"].read(n)
        if len(raw)!=n:
            raise ValueError()
        inc,dettaglio=decodifica(raw)
    except (ValueError,TypeError,RecursionError):
        return rispondi("400 Bad Request")
    try:
        scrivi(inc,dettaglio)
    except sqlite3.Error:
        return rispondi("503 Service Unavailable")
    return rispondi("204 No Content")

if __name__=="__main__":
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    parser.add_argument("comando",choices=["prepara","export","backup"])
    parser.add_argument("argomento",nargs="?")
    a=parser.parse_args()
    if a.comando=="prepara":
        prepara()
    elif not a.argomento:
        parser.error("Indicare il mese per export o il file di destinazione per backup")
    elif a.comando=="export":
        print(json.dumps(esporta(a.argomento),separators=(",",":")))
    else:
        copia(a.argomento)
'''

if __name__=='__main__':
    avvio()
