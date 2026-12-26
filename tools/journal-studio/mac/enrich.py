#!/usr/bin/env python3
"""Read-only prototype: attribute a selected plain-text exchange against Mac Messages.

No network, no source writes, no Dropbox writes. Matches exact wording while
ignoring white space and Apple's inline attachment placeholder only.
"""
import argparse
import datetime as dt
import json
import hashlib
import pathlib
import re
import sqlite3
import subprocess
import sys
import unicodedata

APPLE_EPOCH = dt.datetime(2001, 1, 1, tzinfo=dt.timezone.utc)
MAX_ROWS = 10000
MAX_SELECTION = 50000
MARKER = re.compile(r"(?m)^<!-- journal-studio:capture ([A-Za-z0-9_-]{24}) (begin|end) -->[ \t]*\r?$")

class CaptureError(Exception):
    pass

def norm(text):
    return ''.join(c for c in unicodedata.normalize('NFC', text)
                   if not c.isspace() and c != '\ufffc')

def connect(path):
    p = pathlib.Path(path).expanduser().resolve(strict=True)
    conn = sqlite3.connect(p.as_uri() + '?mode=ro', uri=True, timeout=3)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA query_only=ON')
    return conn

def columns(conn, table):
    return {r['name'] for r in conn.execute(f'PRAGMA table_info({table})')}

def cutoff(days):
    return int((dt.datetime.now(dt.timezone.utc) - APPLE_EPOCH).total_seconds()) - days * 86400

def list_chats(conn, days):
    c = cutoff(days)
    # Apple has used seconds in older stores and nanoseconds in newer ones.
    return conn.execute("""
        SELECT c.guid, c.chat_identifier, COALESCE(c.display_name,'') AS display_name
        FROM chat c WHERE EXISTS (
          SELECT 1 FROM chat_message_join j JOIN message m ON m.ROWID=j.message_id
          WHERE j.chat_id=c.ROWID AND
            (CASE WHEN abs(m.date)>1000000000000 THEN m.date/1000000000 ELSE m.date END)>=?
        ) ORDER BY c.chat_identifier LIMIT 200
    """, (c,)).fetchall()

def read_messages(conn, chat_guid, days):
    cs = columns(conn, 'message')
    required = {'text','date','is_from_me','handle_id'}
    if not required.issubset(cs):
        raise CaptureError('Unsupported local Messages schema; no transcript produced.')
    chat = conn.execute('SELECT ROWID FROM chat WHERE guid=?', (chat_guid,)).fetchall()
    if len(chat) != 1:
        raise CaptureError('Choose the exact conversation GUID from --list-chats.')
    # Explicitly retain unknown text as a barrier. A modern attributedBody may
    # contain wording not present in text, and must never be silently skipped.
    has_extended_body = 'attributedBody' in cs
    extended = 'm.attributedBody IS NOT NULL' if has_extended_body else '0'
    is_reaction = 'COALESCE(m.associated_message_type,0)' if 'associated_message_type' in cs else '0'
    attachment_table = conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='message_attachment_join'").fetchone()
    has_attachment = 'EXISTS (SELECT 1 FROM message_attachment_join a WHERE a.message_id=m.ROWID)' if attachment_table else '0'
    q = f"""
      SELECT m.ROWID AS rowid, m.text AS text, m.is_from_me AS is_from_me,
        h.id AS handle, m.date AS date, ({extended}) AS has_extended_body,
        ({is_reaction}) AS associated_message_type, ({has_attachment}) AS has_attachment
      FROM chat_message_join j JOIN message m ON m.ROWID=j.message_id
      LEFT JOIN handle h ON h.ROWID=m.handle_id
      WHERE j.chat_id=? AND
        (CASE WHEN abs(m.date)>1000000000000 THEN m.date/1000000000 ELSE m.date END)>=?
      ORDER BY (CASE WHEN abs(m.date)>1000000000000 THEN m.date/1000000000.0 ELSE m.date END),m.ROWID
      LIMIT ?
    """
    rows = conn.execute(q, (chat[0]['ROWID'], cutoff(days), MAX_ROWS+1)).fetchall()
    if len(rows)>MAX_ROWS:
        raise CaptureError('Too many messages in scope. Reduce --days; no partial transcript produced.')
    return [dict(r) for r in rows]

def attachment_only(row):
    raw=row.get('text')
    return (bool(row.get('has_attachment')) and not row.get('has_extended_body')
            and not row.get('associated_message_type') and (raw is None or isinstance(raw,str) and not norm(raw)))

def match(rows, selection, skip_attachments=False):
    if not selection or len(selection)>MAX_SELECTION or not norm(selection):
        raise CaptureError('Provide nonempty selected text, at most 50,000 characters.')
    target = norm(selection)
    hits = []
    # No inferred alignment, no skipping intervening ordinary text.
    # Attachments/reactions/unknown text are barriers in this initial prototype.
    for start, first in enumerate(rows):
        if not isinstance(first['text'],str) or not norm(first['text']) or first.get('associated_message_type'):
            continue
        acc = ''
        selected = []
        omitted = 0
        for stop in range(start,len(rows)):
            r=rows[stop]
            raw=r['text']
            if skip_attachments and attachment_only(r):
                omitted += 1
                continue
            if not isinstance(raw,str) or not norm(raw) or r.get('associated_message_type'):
                break
            selected.append(r)
            acc += norm(raw)
            if acc == target:
                hits.append((selected.copy(),omitted))
                break
            if len(acc)>=len(target) or not target.startswith(acc):
                break
        if len(hits)>1:
            raise CaptureError('More than one exact matching exchange. Narrow the conversation/date scope or select more text.')
    if len(hits)!=1:
        raise CaptureError('No exact complete exchange found. The original may contain an attachment, reaction, unexported attributed text, omitted messages, or different wording. No authors assigned.')
    return hits[0] if skip_attachments else hits[0][0]

def proposal(journal_bytes,cid,records,omitted=0):
    # The original annual file is never modified. A later consumer must verify
    # both this full-file hash and the unique source marker before editing.
    original=marked_text(journal_bytes.decode('utf-8'),cid)
    if norm(original)!=norm(''.join(r['text'] for r in records)):
        raise CaptureError('Proposal wording does not exactly match the selected source.')
    lines=[]
    for r in records:
        # Keep user-supplied/recorded labels and message text inside the quote.
        label=r['author'].replace('\r',' ').replace('\n',' ')
        message=(r.get('time','')+' ' if 'time' in r else '')+label+': '+r['text']
        lines.append('\n'.join('> '+line for line in message.replace('\r\n','\n').replace('\r','\n').split('\n')))
    return {'format':'journal-studio-attribution-proposal-v1','capture_id':cid,
            'journal_sha256':hashlib.sha256(journal_bytes).hexdigest(),
            'original_text_sha256':hashlib.sha256(original.encode('utf-8')).hexdigest(),
            'original_text':original,'messages':records,'omitted_attachment_count':omitted,
            'replacement_quote':'\n>\n'.join(lines),'review_required':True}

def list_markers(journal):
    """Report complete, nonnested marked spans. No auto-edit or writes."""
    markers=[]
    current=None
    for m in MARKER.finditer(journal):
        cid, edge=m.groups()
        if edge=='begin':
            if current: raise CaptureError('Nested or unmatched capture markers; inspect source manually.')
            current=(cid,m.end())
        else:
            if not current or current[0]!=cid: raise CaptureError('Mismatched capture markers; inspect source manually.')
            raw=journal[current[1]:m.start()].strip('\r\n')
            lines=raw.splitlines()
            # Journal Studio places the author's introduction outside the block.
            if lines and all(x.startswith('>') for x in lines):
                raw='\n'.join(x[2:] if x.startswith('> ') else x[1:] for x in lines)
            markers.append({'capture_id':cid,'text':raw})
            current=None
    if current: raise CaptureError('Unclosed capture marker; inspect source manually.')
    return markers

def marked_text(journal,cid):
    hits=[m['text'] for m in list_markers(journal) if m['capture_id']==cid]
    if len(hits)!=1:raise CaptureError('Select a unique marked source; duplicate or missing marker.')
    return hits[0]

def author_name(row, me, labels):
    if row.get('is_from_me')==1:
        return me
    if row.get('is_from_me')!=0:
        return 'Unknown sender'
    handle=row.get('handle')
    return labels.get(handle,handle) if handle else 'Unknown sender'

def render(rows, me, labels, times=False):
    result=[]
    for row in rows:
        raw=row['text']
        author=author_name(row,me,labels)
        record={'author':author,'text':raw}
        if times:
            seconds = row['date']/1e9 if abs(row['date'])>1e12 else row['date']
            record['time']=(APPLE_EPOCH+dt.timedelta(seconds=seconds)).isoformat()
        result.append(record)
    return result

def plain(records):
    # Text, not reconstructed Markdown formatting; message wording is retained.
    return '\n\n'.join((r.get('time','')+' ' if 'time' in r else '')+r['author']+': '+r['text'] for r in records)

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--db',default='~/Library/Messages/chat.db')
    p.add_argument('--days',type=int,default=30,help='Local recent history scope (1–365 days)')
    p.add_argument('--list-chats',action='store_true')
    p.add_argument('--list-markers',type=pathlib.Path,help='List marked captures in a local Markdown journal (no Messages access)')
    p.add_argument('--journal-file',type=pathlib.Path,help='Read selected marker from a local Markdown journal')
    p.add_argument('--marker',help='Exact capture ID in --journal-file')
    p.add_argument('--chat',help='Exact conversation GUID from --list-chats')
    src=p.add_mutually_exclusive_group()
    src.add_argument('--capture-file',type=pathlib.Path,help='UTF-8 text of chosen exchange')
    src.add_argument('--clipboard',action='store_true',help='Read selected text from macOS clipboard')
    p.add_argument('--me',default='Me',help='Label for messages sent by you')
    p.add_argument('--label',action='append',default=[],metavar='HANDLE=NAME',help='Explicit contact labels (optional)')
    p.add_argument('--skip-attachments',action='store_true',help='Allow only verified attachment-only rows between exact matched text; report omissions')
    p.add_argument('--proposal',action='store_true',help='Print reviewable hash-bound proposal JSON; requires --journal-file and --marker')
    p.add_argument('--times',action='store_true',help='Include original timestamps; omitted by default')
    p.add_argument('--json',action='store_true',help='Emit structured messages, not plain text')
    a=p.parse_args(argv)
    if not 1<=a.days<=365:p.error('--days must be 1–365')
    if a.list_markers:
        try:
            marks=list_markers(a.list_markers.read_text(encoding='utf-8'))
            print(json.dumps([{'capture_id':m['capture_id'],'characters':len(m['text'])} for m in marks],indent=2))
            return 0
        except (CaptureError,OSError) as exc:
            print(f'No journal modification: {exc}',file=sys.stderr);return 1
    if bool(a.journal_file)!=bool(a.marker):p.error('--journal-file and --marker are paired')
    if sum(bool(v) for v in (a.clipboard,a.capture_file,a.journal_file))>1:p.error('choose one selected text source')
    if not a.list_chats and (not a.chat or not (a.clipboard or a.capture_file or a.journal_file)):
        p.error('choose --chat and one selected text source')
    if a.proposal and not a.journal_file:p.error('--proposal requires --journal-file and --marker')
    labels={}
    for item in a.label:
        k,sep,v=item.partition('=')
        if not sep or not k or not v:p.error('--label is HANDLE=NAME')
        labels[k]=v
    try:
        with connect(a.db) as conn:
            if a.list_chats:
                print(json.dumps([dict(r) for r in list_chats(conn,a.days)],ensure_ascii=False,indent=2))
                return 0
            if a.clipboard:
                if sys.platform!='darwin':raise CaptureError('--clipboard requires macOS.')
                selected=subprocess.run(['/usr/bin/pbpaste'],capture_output=True,check=True,text=True).stdout
            elif a.journal_file:
                journal_bytes=a.journal_file.read_bytes()
                selected=marked_text(journal_bytes.decode('utf-8'),a.marker)
            else:
                selected=a.capture_file.read_text(encoding='utf-8')
            found=match(read_messages(conn,a.chat,a.days),selected,a.skip_attachments)
            rows,omitted=found if a.skip_attachments else (found,0)
            records=render(rows,a.me,labels,a.times)
            if omitted:print(f'{omitted} verified attachment-only row(s) between matched messages omitted; review original exchange.',file=sys.stderr)
            if a.proposal:print(json.dumps(proposal(journal_bytes,a.marker,records,omitted),ensure_ascii=False,indent=2))
            else:print(json.dumps(records,ensure_ascii=False,indent=2) if a.json else plain(records))
        return 0
    except (CaptureError,OSError,sqlite3.Error,subprocess.SubprocessError) as exc:
        print(f'No enrichment written: {exc}',file=sys.stderr)
        return 1

if __name__=='__main__':
    raise SystemExit(main())
