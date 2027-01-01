import datetime as dt
import pathlib
import sqlite3
import tempfile
import unittest
from enrich import *

class PilotTests(unittest.TestCase):
    def row(self,text,sent=0,handle='sender@example.test',reaction=0):
        return {'text':text,'is_from_me':sent,'handle':handle,'date':100,'associated_message_type':reaction}
    def test_collapsed_capture(self):
        rows=[self.row('A thought\nfor you'),self.row('Yes!',1),self.row('Later?')]
        found=match(rows,'A thought for youYes!')
        self.assertEqual(render(found,'Journal owner',{'sender@example.test':'Friend'}),[
            {'author':'Friend','text':'A thought\nfor you'},{'author':'Journal owner','text':'Yes!'}])
        self.assertNotIn('time',render(found,'Owner',{})[0])
    def test_unknown_not_invented(self):
        self.assertEqual(author_name(self.row('x',0,None),'Owner',{}),'Unknown sender')
    def test_same_exchange_twice(self):
        with self.assertRaisesRegex(CaptureError,'More than one'):
            match([self.row('Hello'),self.row('Hello')],'Hello')
    def test_no_skipping(self):
        for middle in [self.row('Skipped'),self.row(None),self.row('👍',reaction=2000)]:
            with self.assertRaisesRegex(CaptureError,'No exact'):
                match([self.row('One'),middle,self.row('Two')],'OneTwo')
    def test_no_fuzzy_partial(self):
        with self.assertRaises(CaptureError):match([self.row('A lengthy message')],'lengthy')
    def test_attachment_marker_and_unicode(self):
        found=match([self.row('Café\ufffc'),self.row('OK',1)],'Cafe\u0301OK')
        self.assertEqual(found[0]['text'],'Café\ufffc')
    def test_marker_reprocessing(self):
        cid='AbcdEfghIjklMnopQRSTuv12'
        block=f'<!-- journal-studio:capture {cid} begin -->\n\n> One\n> Two\n\n<!-- journal-studio:capture {cid} end -->'
        journal='# December\n\nMy intro.\n\n'+block+'\n\nMy reflection.'
        self.assertEqual(marked_text(journal,cid),'One\nTwo')
        self.assertEqual(len(match([self.row('One'),self.row('Two',1)],marked_text(journal,cid))),2)
        with self.assertRaises(CaptureError):marked_text(journal+'\n'+block,cid)
    def test_incomplete_marker_fails(self):
        with self.assertRaises(CaptureError):list_markers('<!-- journal-studio:capture AbcdEfghIjklMnopQRSTuv12 begin -->\n\n> One')
    def test_verified_attachments_only_opt_in(self):
        attachment=self.row('\ufffc');attachment['has_attachment']=True
        rows=[self.row('One'),attachment,self.row('Two',1)]
        with self.assertRaises(CaptureError):match(rows,'OneTwo')
        found,omitted=match(rows,'OneTwo',True)
        self.assertEqual(omitted,1);self.assertEqual([r['text'] for r in found],['One','Two'])
        attachment['has_extended_body']=True
        with self.assertRaises(CaptureError):match(rows,'OneTwo',True)
    def test_hash_bound_proposal_without_modification(self):
        cid='AbcdEfghIjklMnopQRSTuv12'
        raw=(f'# Journal\r\n<!-- journal-studio:capture {cid} begin -->\r\n\r\n> OneTwo\r\n\r\n<!-- journal-studio:capture {cid} end -->\r\n').encode()
        r=proposal(raw,cid,render([self.row('One'),self.row('Two',1)],'Owner',{'sender@example.test':'Friend'}),1)
        self.assertEqual(r['journal_sha256'],hashlib.sha256(raw).hexdigest())
        self.assertEqual(r['original_text'],'OneTwo')
        self.assertEqual(r['replacement_quote'],'> Friend: One\n>\n> Owner: Two')
        self.assertEqual(r['omitted_attachment_count'],1);self.assertTrue(r['review_required'])
    def test_real_sqlite_read_only_fixture(self):
        with tempfile.TemporaryDirectory() as tmp:
            f=pathlib.Path(tmp)/'chat.db'
            d=sqlite3.connect(f)
            d.executescript('''
                CREATE TABLE chat(guid,chat_identifier,display_name);
                CREATE TABLE message(text,date,is_from_me,handle_id,attributedBody,associated_message_type);
                CREATE TABLE handle(id);
                CREATE TABLE chat_message_join(chat_id,message_id);
                INSERT INTO chat VALUES ('chat-guid','contact','Conversation');
                INSERT INTO chat VALUES ('other-guid','other','Other');
                INSERT INTO handle VALUES ('contact@example.test');
            ''')
            t=int((dt.datetime.now(dt.timezone.utc)-APPLE_EPOCH).total_seconds())
            d.executemany('INSERT INTO message VALUES (?,?,?,?,?,?)',[
                ('First',t*10**9,0,1,None,0),('Second',t*10**9+1,1,0,None,0),('Secret unrelated',t,0,1,None,0)])
            d.executemany('INSERT INTO chat_message_join VALUES (?,?)',[(1,1),(1,2),(2,3)])
            d.commit();d.close()
            with connect(f) as c:
                self.assertEqual(len(list_chats(c,30)),2)
                rows=read_messages(c,'chat-guid',30)
                self.assertEqual([r['text'] for r in rows],['First','Second'])
                self.assertEqual(len(match(rows,'FirstSecond')),2)
                with self.assertRaises(sqlite3.OperationalError):c.execute('DELETE FROM message')

if __name__=='__main__':unittest.main()
