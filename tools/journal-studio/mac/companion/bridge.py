#!/usr/bin/env python3
"""Session-only, owner-approved Messages candidate retrieval. No network or journal writes."""
import datetime as dt
import json
import os
import pathlib
import re
import stat
import sqlite3
import subprocess
import time
from find_messages import connect, select_chats, query

ROOT=pathlib.Path(__file__).resolve().parent
INBOX=ROOT/'request.json'
MAX_IDLE=15*60
ID=re.compile(r'^[a-f0-9]{32}$')
FIELDS={'id','name','start','end','direction'}

def validate_request(obj):
    if not isinstance(obj,dict) or set(obj)!=FIELDS or not isinstance(obj['id'],str) or not ID.fullmatch(obj['id']):
        raise ValueError('Invalid request envelope.')
    name=obj['name']
    if not isinstance(name,str) or not name.strip() or len(name)>100 or any(ord(ch)<32 for ch in name):
        raise ValueError('Invalid contact name.')
    if obj['direction']!='outgoing':
        raise ValueError('This pilot only retrieves outgoing messages.')
    start,end=map(dt.datetime.fromisoformat,(obj['start'],obj['end']))
    if not (start.tzinfo and end.tzinfo and start<end and end-start<=dt.timedelta(days=2)):
        raise ValueError('Explicit timezone-qualified range of at most 48 hours required.')
    return start,end

def read_request(path):
    if path.is_symlink():
        raise ValueError('Request symlinks are not accepted.')
    flags=os.O_RDONLY
    if hasattr(os,'O_NOFOLLOW'): flags|=os.O_NOFOLLOW
    fd=os.open(path,flags)
    with os.fdopen(fd,'rb') as f:
        st=os.fstat(f.fileno())
        if not stat.S_ISREG(st.st_mode) or st.st_uid!=os.getuid() or st.st_mode&0o077 or st.st_size>4096:
            raise ValueError('Request must be a small owner-private regular file.')
        return json.load(f)

def write_reply(root,qid,reply):
    if not ID.fullmatch(qid):
        raise ValueError('Invalid reply identity.')
    target=root/('reply-'+qid+'.json')
    fd=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w',encoding='utf-8') as f:json.dump(reply,f,ensure_ascii=False,indent=2)

def retrieve(obj,contacts,decoder,db='~/Library/Messages/chat.db'):
    start,end=validate_request(obj)
    name=obj['name']
    with connect(db) as c:
        chats=select_chats(c,name,contacts.get(name.casefold()))
        if not chats:
            recipient=input(f"{name}'s exact phone number or iMessage email (held only for this session): ").strip()
            chats=select_chats(c,name,recipient)
            if not chats:raise ValueError('No matching direct conversation.')
            contacts[name.casefold()]=recipient
        rows=query(c,chats,start,end)
        for item in rows:
            if item['status']!='rich-text-unavailable':continue
            matches=c.execute('SELECT attributedBody FROM message WHERE guid=? AND is_from_me=1 LIMIT 2',(item['source_id'],)).fetchall()
            if len(matches)!=1:item['status']='source-no-longer-unique';continue
            blob=matches[0]['attributedBody']
            if not isinstance(blob,bytes) or not 0<len(blob)<=1024*1024:
                item['status']='unsupported-attributed-body';continue
            try:
                r=subprocess.run([str(decoder)],input=blob,capture_output=True,timeout=10)
                body=r.stdout.decode('utf-8',errors='strict') if r.returncode==0 else ''
                if body.strip():
                    item['text']=body;item['status']='exact-attributed-text'
                else:item['status']='unsupported-attributed-body'
            except (subprocess.SubprocessError,UnicodeError):item['status']='decode-failed'
    return {'status':'ok','request':obj,'messages':rows}

def main():
    if ROOT.stat().st_mode&0o077:
        raise ValueError('Use an owner-private directory (chmod 700).')
    decoder=ROOT/'decode'
    if not decoder.is_file():raise ValueError('Local Foundation decoder is not built.')
    contacts={}
    print('Journal Messages companion ready. No automatic background collection. Ctrl-C to stop; closes after 15 idle minutes.',flush=True)
    last=time.monotonic()
    while time.monotonic()-last<MAX_IDLE:
        if not INBOX.exists():
            time.sleep(0.5);continue
        try:obj=read_request(INBOX)
        except (OSError,ValueError,json.JSONDecodeError) as e:
            print('Rejected request:',e,flush=True)
            INBOX.unlink(missing_ok=True);continue
        INBOX.unlink(missing_ok=True)
        try:
            validate_request(obj)
            print(f"\nRequest: outgoing texts to {obj['name']} from {obj['start']} through {obj['end']}.")
            granted=input('Approve this exact scope for AI candidate review? [y/N] ').strip().lower()=='y'
            reply=retrieve(obj,contacts,decoder) if granted else {'status':'declined','request':obj}
        except (OSError,ValueError,sqlite3.Error,subprocess.SubprocessError) as e:
            print('Retrieval failed:',e,flush=True)
            reply={'status':'error','request':obj,'message':str(e)}
        if isinstance(obj,dict) and isinstance(obj.get('id'),str) and ID.fullmatch(obj['id']):
            try:write_reply(ROOT,obj['id'],reply)
            except FileExistsError:print('Duplicate request ID; existing result preserved.',flush=True)
        if reply['status']=='ok':print(f"Prepared {len(reply['messages'])} candidate records.")
        last=time.monotonic()
    print('Companion closed after inactivity.')
if __name__=='__main__':
    try:main()
    except KeyboardInterrupt: print('\nCompanion closed.')
    except (OSError,ValueError) as e:print('Companion:',e)
