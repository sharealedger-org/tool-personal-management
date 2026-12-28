#!/usr/bin/env python3
"""Read only a bounded direct conversation from a Mac Messages SQLite store.
No network, background collection, or journal writes. Exports only matching rows.
"""
import argparse
import datetime as dt
import json
import os
import pathlib
import re
import sqlite3
import sys

UTC = dt.timezone.utc
EPOCH = dt.datetime(2001, 1, 1, tzinfo=UTC)
LIMIT = 100

def normalize(value):
    value = value.strip().lower()
    if '@' in value:
        return value
    digits = re.sub(r'[^0-9]', '', value)
    if not digits:
        return ''
    if len(digits) == 11 and digits.startswith('1'):
        digits = digits[1:]
    return digits

def connect(path):
    c = sqlite3.connect(pathlib.Path(path).expanduser().resolve(strict=True).as_uri()+'?mode=ro', uri=True, timeout=5)
    c.row_factory = sqlite3.Row
    c.execute('PRAGMA query_only=ON')
    return c

def get_direct_chats(c):
    # One-participant chats only. Never include group conversation messages.
    return c.execute("""
      SELECT c.ROWID AS chat_id, c.guid, c.chat_identifier,
             COALESCE(c.display_name,'') AS display_name, h.id AS handle
      FROM chat c
      JOIN chat_handle_join j ON j.chat_id=c.ROWID
      JOIN handle h ON h.ROWID=j.handle_id
      WHERE (SELECT count(DISTINCT x.handle_id) FROM chat_handle_join x WHERE x.chat_id=c.ROWID)=1
    """).fetchall()

def select_chats(c,name,recipient=None):
    chats = get_direct_chats(c)
    if recipient:
        target = normalize(recipient)
        if not target:
            raise ValueError('Enter the exact phone number or iMessage email.')
        return [r for r in chats if normalize(r['handle']) == target]
    key = name.casefold().strip()
    hits = [r for r in chats if r['display_name'].casefold().strip()==key]
    handles = {normalize(r['handle']) for r in hits}
    return hits if len(handles)==1 else []

def query(c,chats,start,end):
    if not chats:
        return []
    if not (start.tzinfo and end.tzinfo and start < end and end-start <= dt.timedelta(days=2)):
        raise ValueError('Use a timezone-qualified range of up to 48 hours.')
    cols={r['name'] for r in c.execute('PRAGMA table_info(message)')}
    if not {'guid','date','text','is_from_me'}.issubset(cols):
        raise ValueError('Unsupported Messages schema.')
    extended='m.attributedBody IS NOT NULL' if 'attributedBody' in cols else '0'
    reaction='AND COALESCE(m.associated_message_type,0)=0' if 'associated_message_type' in cols else ''
    ids=list({r['chat_id'] for r in chats})
    placeholders=','.join('?' for _ in ids)
    date="CASE WHEN abs(m.date)>1000000000000 THEN m.date/1000000000.0 ELSE m.date END"
    sql=f"""
      SELECT DISTINCT m.guid AS source_id,m.text AS text,m.date AS date,({extended}) AS rich
      FROM chat_message_join j JOIN message m ON j.message_id=m.ROWID
      WHERE j.chat_id IN ({placeholders}) AND m.is_from_me=1 {reaction}
      AND ({date})>=? AND ({date})<?
      ORDER BY ({date}),m.guid LIMIT ?
    """
    rows=c.execute(sql,(*ids,(start-EPOCH).total_seconds(),(end-EPOCH).total_seconds(),LIMIT+1)).fetchall()
    if len(rows)>LIMIT:
        raise ValueError('More than 100 messages in scope. Narrow the range; no partial export.')
    out=[]
    for r in rows:
        value=r['date']
        when=(EPOCH+dt.timedelta(seconds=value/1e9 if abs(value)>1e12 else value)).astimezone(start.tzinfo)
        text=r['text']
        status='exact-plain-text' if isinstance(text,str) and text.strip() else 'rich-text-unavailable' if r['rich'] else 'no-plain-text'
        out.append({'source_id':r['source_id'],'original_time':when.isoformat(),'text':text if status=='exact-plain-text' else None,'status':status})
    return out

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--db',default='~/Library/Messages/chat.db')
    p.add_argument('--name',required=True)
    p.add_argument('--recipient',help='Exact contact phone number or iMessage email; entered privately if not supplied')
    p.add_argument('--start',required=True)
    p.add_argument('--end',required=True)
    p.add_argument('--out',required=True)
    a=p.parse_args()
    with connect(a.db) as c:
        chats=select_chats(c,a.name,a.recipient)
        if not chats and a.recipient is None:
            recipient=input(f"Enter {a.name}'s exact phone number or iMessage email (stays local): ")
            chats=select_chats(c,a.name,recipient)
        if not chats:
            raise ValueError('No matching direct conversation. Check exact contact identifier.')
        start,end=dt.datetime.fromisoformat(a.start),dt.datetime.fromisoformat(a.end)
        rows=query(c,chats,start,end)
    out={'format':'journal-studio-selected-messages-v1','recipient_label':a.name,'direction':'outgoing','start':a.start,'end':a.end,'messages':rows}
    # Only explicitly scoped results; private file permissions; no source changes.
    fd=os.open(a.out,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w',encoding='utf-8') as f:
        json.dump(out,f,ensure_ascii=False,indent=2)
    print(f"Exported {len(rows)} matching outgoing records ({sum(r['status']=='exact-plain-text' for r in rows)} with readable text).")

if __name__=='__main__':
    try: main()
    except (OSError,sqlite3.Error,ValueError) as e:
        print('Messages retrieval:',e,file=sys.stderr)
        sys.exit(1)
